// Both directions run through the browser's video playback pipeline. The return
// reel contains the same frames in reverse order, so it also decodes forwards.
const clamp = (x,min,max) => Math.min(max,Math.max(min,x));
const framesPerSecond = 48;
const frameTime = 1 / framesPerSecond;

export class ReelPlayer {
  constructor(stage, forward, reverse, present) {
    this.stage = stage;
    this.reels = [forward,reverse];
    this.present = present;
    this.duration = 0;
    this.visible = 0;
    this.enabled = false;
    this.target = 0;
    this.speed = 0;
    this.sampleTime = 0;
    this.direction = 1;
    this.direct = true;
    this.snapTarget = null;
    this.switchTo = null;
    this.raf = 0;
    this.lastPresentation = -1;
    this.lastRateAt = 0;
    this.blocked = false;
    this.spareAligned = false;
    this.requested = new Set();
    this.reels.forEach((video,index) => {
      video.muted = video.playsInline = true;
      for (const event of ['loadedmetadata','loadeddata','seeked','canplay','playing','ended']) {
        video.addEventListener(event,() => this.wake());
      }
      video.addEventListener('error',() => {
        if (!index && this.backup && video.getAttribute('src') !== this.backup) {
          video.src = this.backup;
          this.direct = true;
        }
        this.wake();
      });
    });
    document.addEventListener('visibilitychange',() => {
      this.pause();
      if (!document.hidden) { this.direct = true; this.wake(); }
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
    this.switchTo = null;
    this.direct = true;
    this.snapTarget = null;
    this.blocked = false;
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
    return clamp(index ? this.duration-frameTime-seconds : seconds,0,this.duration-frameTime);
  }

  setTarget(seconds, direct = false) {
    const now = performance.now();
    const delta = seconds-this.target;
    if (Math.abs(delta) > .0001) {
      const gap = now-this.sampleTime;
      const instant = clamp(delta/Math.max(.012,gap/1000),-6,6);
      const changedDirection = Math.sign(delta) !== this.direction;
      this.speed = gap>200 || changedDirection ? instant : this.speed+(instant-this.speed)*(1-Math.exp(-gap/55));
      this.direction = Math.sign(delta);
      this.sampleTime = now;
      this.spareAligned = false;
    }
    this.enabled = true;
    this.target = seconds;
    if (direct) { this.direct = true; this.switchTo = null; this.speed = 0; }
    if (direct || (this.direct && this.snapTarget === null)) this.snapTarget = seconds;
    this.wake();
  }

  sleep() {
    this.enabled = false;
    this.pause();
    this.switchTo = null;
    this.direct = true;
    this.snapTarget = null;
    this.lastPresentation = -1;
  }

  pause() {
    this.reels.forEach(v => { if (!v.paused) v.pause(); });
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  wake() {
    if (!this.raf && this.enabled && !document.hidden)
      this.raf = requestAnimationFrame(now => { this.raf = 0; this.tick(now); });
  }

  seek(index, seconds) {
    const v = this.reels[index];
    if (v.readyState < 1 || v.seeking) return false;
    const time = this.mediaTime(index,seconds);
    if (Math.abs(v.currentTime-time) > frameTime*.55) {
      v.currentTime = time;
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

  show(seconds) {
    if (Math.abs(seconds-this.lastPresentation) < .001) return;
    this.lastPresentation = seconds;
    this.present(seconds);
  }

  tick(now) {
    let index = this.visible;
    let video = this.reels[index];
    if (video.error) {
      if (index) { this.expose(0); this.direct = true; this.wake(); }
      else {
        delete this.stage.dataset.ready;
        this.present(this.target,true);
      }
      return;
    }
    if (video.readyState < 1) return;

    if (this.direct || this.blocked) {
      if (!video.paused) video.pause();
      const snap = this.blocked ? this.target : this.snapTarget ?? this.target;
      if (!this.seek(index,snap)) return;
      this.expose(index);
      this.show(snap);
      this.direct = false;
      this.snapTarget = null;
      if (Math.abs(this.target-snap)>frameTime) this.wake();
      else this.alignSpare();
      return;
    }

    let current = this.time();
    let error = this.target-current;
    const age = now-this.sampleTime;
    // Ignore fractional display-clock overshoot. A real reversal changes
    // input direction; it does not bounce between the decoders at a rest.
    const atRest = Math.abs(error) < frameTime*.8 ||
      (Math.sign(error)!==this.direction && Math.abs(error)<.085);
    if (atRest) {
      if (!video.paused) video.pause();
      this.switchTo = null;
      this.expose(index);
      this.show(this.target);
      if (age>95) this.alignSpare();
      else this.wake();
      return;
    }

    const wanted = error < 0 ? 1 : 0;
    if (wanted !== index) {
      if (!video.paused) video.pause();
      const other = this.reels[wanted];
      if (other.error) { this.direct = true; this.wake(); return; }
      if (this.switchTo !== wanted) {
        this.switchTo = wanted;
        this.switchTime = current;
      }
      if (!this.seek(wanted,this.switchTime)) return;
      this.expose(wanted);
      index = wanted;
      video = other;
      this.switchTo = null;
      current = this.time(index);
      error = this.target-current;
    } else this.switchTo = null;

    const velocity = (index ? -1 : 1)*this.speed;
    const feed = Math.max(0,velocity) * Math.exp(-Math.max(0,age-38)/68);
    const desiredRate = clamp(feed + 5.5*Math.abs(error), .42, 5);
    // A rate change every compositor tick needlessly reconfigures some
    // hardware decoders. Reuse a rate until the difference matters.
    if (video.paused || (now-this.lastRateAt > 48 && Math.abs(video.playbackRate-desiredRate)>.08)) {
      video.playbackRate = desiredRate;
      this.lastRateAt = now;
    }
    this.expose(index);
    this.show(current);
    if (video.paused && !this.requested.has(video)) {
      this.requested.add(video);
      video.play().catch(err => {
        if (err.name !== 'AbortError') { this.blocked = true; this.wake(); }
      }).finally(() => this.requested.delete(video));
    }
    this.wake();
  }

  alignSpare() {
    if (this.spareAligned) return;
    const other = 1-this.visible;
    const v = this.reels[other];
    if (v.error || v.readyState<1 || v.seeking) return;
    this.spareAligned = true;
    this.seek(other,this.time());
  }
}
