// The return reel contains the same pictures in reverse order. Both decoders
// play forwards, including when a reader turns back mid-shot.
const frameTime = 1 / 48;
const acceleration = 2; // Film seconds per second squared.
const braking = 1.5;
const minimumRate = .25;
const clamp = (x,min,max) => Math.min(max,Math.max(min,x));
const frameNumber = (time,fps) => Math.floor(time*fps+.0001);

export class ReelPlayer {
  constructor(stage,forward,reverse,present) {
    this.stage = stage;
    this.reels = [forward,reverse];
    this.present = present;
    this.duration = 0;
    this.visible = 0;
    this.enabled = false;
    this.target = 0;
    this.pace = 1;
    this.rate = 0;
    this.heading = 1;
    this.direct = true;
    this.snapTarget = null;
    this.raf = 0;
    this.watch = 0;
    this.lastTick = null;
    this.lastRateAt = 0;
    this.lastPresentation = -1;
    this.arrived = false;
    this.blocked = false;
    this.spareAligned = false;
    this.requested = new Set();
    this.frameRequests = [null,null];
    this.reels.forEach((video,index) => {
      video.muted = video.playsInline = true;
      for (const name of ['loadedmetadata','loadeddata','seeked','canplay','playing','ended'])
        video.addEventListener(name,() => this.wake());
      video.addEventListener('error',() => {
        if (!index && this.backup && video.getAttribute('src') !== this.backup) {
          if (this.visible === 0) {
            this.direct = true;
            this.snapTarget = this.lastPresentation >= 0 ? this.lastPresentation : this.target;
            delete this.stage.dataset.ready;
          }
          video.src = this.backup;
        }
        this.wake();
      });
    });
    document.addEventListener('visibilitychange',() => {
      if (document.hidden) {
        if (this.stage.hasAttribute('data-ready')) this.snapTarget = this.time();
        this.direct = true;
        this.pause();
      } else this.wake();
    });
    window.addEventListener('pointerdown',() => {
      if (this.blocked) { this.blocked = false; this.wake(); }
    },{passive:true});
  }

  load(forward,reverse,backup,duration,mobile) {
    if (this.forwardSource === forward) return;
    this.forwardSource = forward;
    this.pause();
    this.backup = backup;
    this.duration = duration;
    this.visible = 0;
    this.direct = true;
    this.snapTarget = null;
    this.blocked = false;
    this.arrived = false;
    this.lastPresentation = -1;
    this.spareAligned = false;
    delete this.stage.dataset.ready;
    this.reels.forEach((v,i) => {
      v.dataset.opticX = mobile ? '.499' : '.536';
      v.dataset.opticY = '.410';
      v.toggleAttribute('data-visible-film',i===0);
      v.preload = i ? 'metadata' : 'auto';
      v.src = i ? reverse : forward;
    });
  }

  time(index = this.visible) {
    const media = this.reels[index].currentTime;
    return index ? Math.max(0,this.duration-frameTime-media) : media;
  }

  mediaTime(index,seconds) {
    // Map an in-between target to the same original exposure on both reels.
    const sample = frameNumber(seconds,48)/48;
    return clamp(index ? this.duration-frameTime-sample : seconds,0,this.duration-frameTime);
  }

  available() {
    const v = this.reels[this.visible];
    return this.enabled && !document.hidden && !this.blocked && !v.error
      && v.readyState >= 2 && this.stage.hasAttribute('data-ready');
  }

  setTarget(seconds,direct=false,pace=1) {
    if (seconds !== this.target || direct || !this.enabled) {
      this.arrived = false;
      this.spareAligned = false;
      this.heading = Math.sign(seconds-this.time()) || this.heading;
    }
    this.target = seconds;
    this.pace = Number.isFinite(pace) && pace>0 ? pace : 1;
    this.enabled = true;
    if (direct) this.direct = true;
    if (direct || (this.direct && this.snapTarget === null)) this.snapTarget = seconds;
    this.wake();
  }

  brake() {
    const current = this.time();
    const direction = this.visible ? -1 : 1;
    const ahead = Math.max(0,(this.target-current)*direction);
    const rate = this.reels[this.visible].paused ? 0 : this.reels[this.visible].playbackRate;
    const stop = current + direction*Math.min(ahead,rate*rate/(2*braking));
    this.arrived = false;
    this.setTarget(stop);
    return stop;
  }

  sleep() {
    this.enabled = false;
    this.pause();
    this.direct = true;
    this.snapTarget = null;
    this.lastPresentation = -1;
  }

  pause() {
    this.reels.forEach(v => { if (!v.paused) v.pause(); });
    this.reels.forEach((v,i) => {
      if (this.frameRequests[i] !== null) v.cancelVideoFrameCallback(this.frameRequests[i]);
      this.frameRequests[i] = null;
    });
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.rate = 0;
    this.lastTick = null;
    clearTimeout(this.watch);
    this.watch = 0;
  }

  wake() {
    if (!this.raf && this.enabled && !document.hidden)
      this.raf = requestAnimationFrame(now => { this.raf = 0; this.tick(now); });
  }

  // Waiting for a reverse seek or an unresponsive decoder must not lock the
  // transport. A healthy decoder keeps its watchdog alive by presenting time.
  watchProgress() {
    if (this.watch || this.arrived) return;
    const index = this.visible;
    const media = this.time();
    this.watch = setTimeout(() => {
      this.watch = 0;
      if (!this.enabled || this.arrived || document.hidden) return;
      if (index === this.visible && Math.abs(this.time()-media)<frameTime*.5) this.fallback();
      else this.watchProgress();
    },3200);
  }

  fallback() {
    const position = this.lastPresentation<0 ? this.target : this.lastPresentation;
    this.sleep();
    delete this.stage.dataset.ready;
    this.present(position,true,true);
  }

  sameFrame(index,seconds) {
    const v = this.reels[index];
    const fps = this.fps(index);
    return frameNumber(v.currentTime,fps)===frameNumber(this.mediaTime(index,seconds),fps);
  }

  fps(index) {
    return !index && this.reels[0].getAttribute('src')===this.backup ? 24 : 48;
  }

  seek(index,seconds) {
    const v = this.reels[index];
    if (v.readyState < 1 || v.seeking) return false;
    if (!this.sameFrame(index,seconds)) {
      // Browser seek results may be rounded to the preceding microsecond.
      // Seek inside the same picture so that rounding cannot request it again.
      const fps = this.fps(index);
      v.currentTime = (frameNumber(this.mediaTime(index,seconds),fps)+.125)/fps;
      return false;
    }
    return v.readyState >= 2;
  }

  expose(index) {
    if (index !== this.visible || !this.stage.hasAttribute('data-ready')) {
      this.reels.forEach((v,i) => v.toggleAttribute('data-visible-film',i===index));
      this.visible = index;
      this.stage.dataset.reel = index ? 'reverse' : 'forward';
      this.stage.dataset.ready = '';
    }
  }

  show(seconds,arrived=false) {
    if (Math.abs(seconds-this.lastPresentation)<.001 && this.arrived===arrived) return;
    this.lastPresentation = seconds;
    this.arrived = arrived;
    this.present(seconds,false,arrived);
  }

  tick(now) {
    this.watchProgress();
    const dt = this.lastTick === null ? 1/60 : clamp((now-this.lastTick)/1000,0,.05);
    this.lastTick = now;
    let index = this.visible;
    let video = this.reels[index];
    if (video.error) {
      if (!video.paused) video.pause();
      if (!this.direct || !index || this.reels[0].error) { this.fallback(); return; }
      if (!this.seek(0,this.target)) return;
      this.expose(0);
      this.direct = true;
      this.snapTarget = this.target;
      this.wake();
      return;
    }
    if (this.blocked && !this.direct && !this.arrived) { this.fallback(); return; }
    if (video.readyState<1) return;
    const snap = this.direct;
    const point = this.snapTarget ?? this.target;
    let current = this.time();
    let distance = this.target-current;
    const direction = index ? -1 : 1;
    const passed = direction*this.heading>0 && direction*distance<0;
    const atTarget = this.sameFrame(index,this.target)
      && (video.paused || Math.abs(distance)<=Math.max(.004,this.rate*dt));
    if (snap || atTarget || passed) {
      if (!video.paused) video.pause();
      this.rate = 0;
      const goal = snap ? point : this.target;
      if (!this.seek(index,goal)) return;
      this.direct = false;
      this.snapTarget = null;
      this.expose(index);
      const arrived = this.sameFrame(index,this.target);
      this.show(arrived ? this.target : goal,arrived);
      if (arrived) {
        clearTimeout(this.watch);
        this.watch = 0;
        this.lastTick = null;
        this.alignSpare();
      } else {
        this.heading = Math.sign(this.target-this.time()) || this.heading;
        this.wake();
      }
      return;
    }

    const wanted = distance < 0 ? 1 : 0;
    if (wanted !== index) {
      // Shed momentum on the outgoing film before handing off the same
      // photograph to the opposite decoder. A repeated reversal can cancel it.
      if (!video.paused && this.rate>minimumRate+.015) {
        this.run(video,current,Math.max(minimumRate,this.rate-braking*dt),now);
        return;
      }
      if (!video.paused) video.pause();
      this.rate = 0;
      if (this.reels[wanted].error) {
        this.fallback();
        return;
      }
      if (!this.seek(wanted,current)) return;
      this.expose(wanted);
      index = wanted;
      video = this.reels[index];
      current = this.time();
      distance = this.target-current;
    }

    // v² = 2ad. A fixed destination cruises at the requested pace until the
    // remaining film can absorb its momentum, regardless of how far away it is.
    const room = Math.max(0,Math.abs(distance)-this.rate*dt*.7);
    const desired = Math.min(this.pace,Math.sqrt(2*braking*room));
    const rate = Math.max(minimumRate,this.rate+clamp(desired-this.rate,-braking*dt,acceleration*dt));
    this.run(video,current,rate,now);
  }

  run(video,current,rate,now) {
    this.rate = rate;
    const difference = Math.abs(video.playbackRate-rate);
    const boundary = rate===this.pace || rate===minimumRate;
    if (video.paused || (now-this.lastRateAt>=24 && (difference>.025 || (boundary && difference>.0001)))) {
      video.playbackRate = rate;
      this.lastRateAt = now;
    }
    this.expose(this.visible);
    if (video.requestVideoFrameCallback) this.observeFrame(this.visible);
    else this.show(current);
    if (video.paused && !this.requested.has(video)) {
      this.requested.add(video);
      video.play().catch(err => {
        if (err.name !== 'AbortError' && video===this.reels[this.visible] && this.enabled && !this.direct) {
          this.blocked = true;
          this.fallback();
        }
      }).finally(() => this.requested.delete(video));
    }
    this.wake();
  }

  observeFrame(index) {
    if (this.frameRequests[index] !== null) return;
    const v = this.reels[index];
    this.frameRequests[index] = v.requestVideoFrameCallback((_,frame) => {
      this.frameRequests[index] = null;
      if (index!==this.visible || !this.enabled || this.direct || this.arrived || v.seeking || v.paused) return;
      this.show(index ? this.duration-frameTime-frame.mediaTime : frame.mediaTime);
      this.observeFrame(index);
    });
  }

  alignSpare() {
    if (this.spareAligned) return;
    const other = 1-this.visible;
    const v = this.reels[other];
    if (v.error || v.readyState<1 || v.seeking) return;
    this.spareAligned = this.seek(other,this.time());
  }
}
