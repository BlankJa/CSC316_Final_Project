// Pause within the population comparison and Friday schedule so a reader can
// see the second measure before the camera leaves each scene.
const readingStops = [...document.querySelectorAll('[data-beat]')].flatMap((beat, i) => {
  if (beat.dataset.beat === 'residents') return [i, i + .28];
  if (beat.dataset.beat === 'door') return [i, i + .36];
  return [i];
});
const directionThreshold = 10;
const localControls = 'dialog, input, select, textarea, [contenteditable]:not([contenteditable="false"])';
const actions = localControls + ', button, a, summary, [data-graspable]';
const gestureControls = localControls + ', [data-graspable], [role="slider"]';

function hasLocalGesture(target) {
  if (target?.closest?.(gestureControls)) return true;
  // The same inset fits the screen on desktop but can scroll on a short
  // phone. A plain tap target or chart mark has no vertical gesture of its own.
  for (let pane = target; pane && pane !== document.body && pane !== document.documentElement; pane = pane.parentElement) {
    if (pane.clientHeight > 0 && pane.scrollHeight > pane.clientHeight + 1
      && /^(auto|scroll|overlay)$/.test(getComputedStyle(pane).overflowY)) return true;
  }
  return false;
}

export function nextReadingStop(position, direction) {
  if (!Number.isFinite(position)) return readingStops[0];
  if (direction > 0) return readingStops.find(stop => stop > position + .002) ?? readingStops.at(-1);
  if (direction < 0) return readingStops.findLast(stop => stop < position - .002) ?? readingStops[0];
  return nearestStop(position);
}

function nearestStop(p) {
  return readingStops.reduce((nearest, stop) => Math.abs(stop - p) < Math.abs(nearest - p) ? stop : nearest);
}

function destination(p, gesture) {
  const change = window.scrollY - gesture.startY;
  // A browser may stop a fraction of a pixel away from a mark, or coast
  // just past a mark after a longer gesture. Land on that mark in both cases.
  const scale = Math.abs(change) > 1 ? Math.abs((p - gesture.startP) / change) : 0;
  const near = Math.min(.035, Math.max(.0015, scale * 22));
  const startStop = nearestStop(gesture.startP);
  const closest = nearestStop(p);
  const startedAtStop = Math.abs(gesture.startP - startStop) <= near;
  if (startedAtStop && Math.abs(change) < directionThreshold) return startStop;
  if (Math.abs(closest - p) <= near && (!startedAtStop || closest !== startStop)) return closest;

  if (gesture.direction > 0) return readingStops.find(stop => stop > p) ?? readingStops.at(-1);
  return readingStops.findLast(stop => stop < p) ?? readingStops[0];
}

// WheelEvent does not reliably identify a trackpad's inertial phase. Require
// sustained or renewed effort at the end of the sample before offering speed.
// Touch samples represent finger travel only; native momentum never enters here.
function strongInput(samples, source) {
  if (samples.length < 4) return false;
  const first = samples[0], last = samples.at(-1);
  const duration = last.time - first.time;
  if (duration < 155) return false;
  const height = window.innerHeight || 800;
  const required = source === 'touch' ? Math.max(195, Math.min(360, height * .45))
    : Math.max(400, Math.min(540, height * .61));
  let total = 0, beginning = 0, ending = 0;
  const interval = duration * .38;
  for (const sample of samples) {
    total += sample.amount;
    if (sample.time <= first.time + interval) beginning += sample.amount;
    if (sample.time >= last.time - interval) ending += sample.amount;
  }
  if (total < required || total / duration < (source === 'touch' ? 1.05 : 1.3)) return false;
  if (source === 'touch') return true;
  if (ending < beginning * .83) return false;
  // A single flick can clear the distance threshold just as it crests.
  // Wait for two further substantial packets. Looking only at the newest
  // changes prevents the earlier ramp-up from authorizing a decaying tail.
  if (samples.length < 6) return false;
  const previous = samples.at(-2).amount;
  const before = samples.at(-3).amount;
  return total - last.amount - previous >= required
    && previous >= before * .95 && last.amount >= previous * .95;
}

export function initScrollLanding({ position, moveTo, blocked, reduced, programmatic, onIntent }) {
  let gesture = null;
  let timer = 0;
  let burst = null;
  let finger = null;
  // Wheel scrolling can run on the compositor before the main thread receives
  // its wheel event. Preserve the last *observed* document position instead of
  // assuming that window.scrollY in the input handler is the gesture origin.
  let observedY = window.scrollY;
  let observedP = position();
  let ignoreBareScrollUntil = 0;

  function remember() {
    observedY = window.scrollY;
    observedP = position();
  }

  function clearLanding() {
    window.clearTimeout(timer);
    timer = 0;
    gesture = null;
    remember();
  }

  function cancel() {
    clearLanding();
    burst = null;
    finger = null;
  }

  function unavailable() {
    return document.hidden || blocked() || reduced() || (window.visualViewport?.scale ?? 1) > 1.015;
  }

  function cancelControl() {
    cancel();
    // Focusing a field or returning from a button can scroll the viewport
    // on the next frame. A new, explicit page gesture always clears this.
    ignoreBareScrollUntil = performance.now() + 240;
  }

  function sample() {
    const y = window.scrollY;
    if (y === gesture.lastY) return;
    gesture.moved = true;
    if (!gesture.direction) gesture.direction = Math.sign(y - gesture.lastY);
    // Ignore tiny opposite movements at the end of a trackpad/momentum tail.
    // A deliberate reversal still chooses the preceding reading stop.
    if ((y - gesture.extremeY) * gesture.direction >= 0) gesture.extremeY = y;
    else if (Math.abs(y - gesture.extremeY) >= directionThreshold) {
      gesture.direction *= -1;
      gesture.extremeY = y;
    }
    gesture.lastY = y;
  }

  function settle() {
    if (!gesture || unavailable() || programmatic?.()) { cancel(); return; }
    sample();
    const completed = gesture;
    cancel(); // The ensuing animated scroll must never arm another landing.
    if (!completed.moved) return;
    const p = position();
    const stop = destination(p, completed);
    if (Number.isFinite(p) && Math.abs(stop - p) > .0004) moveTo(stop);
  }

  function schedule() {
    window.clearTimeout(timer);
    if (!gesture.held) timer = window.setTimeout(settle, gesture.kind === 'touch' ? 210 : 170);
  }

  function armed(kind, held) {
    // The transport measures its anchors just after this module is installed.
    // On an initial jump the first finite position can arrive with the scroll.
    const startP = Number.isFinite(observedP) ? observedP : observedY === 0 ? 0 : position();
    return { kind, startP, startY: observedY, extremeY: observedY, lastY: observedY, direction: 0, moved: false, held };
  }

  function impulse(source, signedPixels, now) {
    const direction = Math.sign(signedPixels);
    if (!direction) return;
    const amount = Math.abs(signedPixels);
    if (!burst || burst.source !== source || (source === 'wheel' && now - burst.last > 260)) {
      burst = {source, direction, distance: 0, opposite: 0, sent: false, fast: false, samples: [], last: now};
    }
    burst.last = now;
    if (direction !== burst.direction) {
      burst.opposite += amount;
      if (burst.opposite < 22) return;
      // A reversal starts a new journey from the frame that is on screen.
      burst.direction = direction;
      burst.distance = burst.opposite - amount;
      burst.sent = false;
      burst.fast = false;
      burst.samples = [];
    }
    burst.opposite = 0;
    burst.distance += amount;
    if (!burst.sent && burst.distance >= directionThreshold) {
      burst.sent = true;
      onIntent({source, direction, fast: false});
    }
    if (burst.fast) return;
    burst.samples = burst.samples.filter(sample => now - sample.time <= 460);
    burst.samples.push({time: now, amount});
    if (burst.sent && strongInput(burst.samples, source)) {
      burst.fast = true;
      onIntent({source, direction, fast: true});
    }
  }

  function begin(kind, target, held) {
    if (unavailable() || target?.closest?.(localControls)) { cancelControl(); return; }
    ignoreBareScrollUntil = 0;
    // A scroll event can also precede wheel, including assistive scrolling.
    // Keep the movement already recorded instead of restarting the gesture.
    if (gesture?.kind === 'scroll') gesture.kind = kind;
    else if (gesture?.kind !== kind) gesture = armed(kind, held);
    gesture.held = held;
    sample();
    schedule();
  }

  window.addEventListener('wheel', event => {
    if (!event.isTrusted) return;
    if (event.ctrlKey || event.defaultPrevented) { cancelControl(); return; }
    if (onIntent) {
      if (unavailable() || event.metaKey || event.altKey || event.shiftKey || hasLocalGesture(event.target)) {
        cancelControl(); return;
      }
      if (!event.deltaY || Math.abs(event.deltaY) < Math.abs(event.deltaX) * 1.12) {
        // A horizontal pan may move the document a few vertical pixels too.
        // Keep that drift native rather than turning it into a chapter landing.
        cancelControl(); return;
      }
      if (!event.cancelable) { cancel(); return; }
      event.preventDefault();
      if (event.momentumPhase > 0 || event.webkitMomentumPhase > 0) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      impulse('wheel', event.deltaY * unit, performance.now());
      return;
    }
    if (event.deltaY && Math.abs(event.deltaY) >= Math.abs(event.deltaX)) begin('wheel', event.target, false);
  }, { passive: !onIntent });

  window.addEventListener('touchstart', event => {
    if (!event.isTrusted) return;
    if (event.touches.length !== 1 || event.defaultPrevented) { cancelControl(); return; }
    if (onIntent) {
      cancel();
      if (unavailable() || hasLocalGesture(event.target)) { cancelControl(); return; }
      const touch = event.touches[0];
      finger = {id: touch.identifier, x: touch.clientX, y: touch.clientY, lastY: touch.clientY, locked: false};
      return;
    }
    begin('touch', event.target, true);
  }, { passive: true });
  if (onIntent) window.addEventListener('touchmove', event => {
    if (!event.isTrusted || !finger) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== finger.id || event.defaultPrevented || unavailable()) {
      cancelControl(); return;
    }
    const dx = touch.clientX - finger.x;
    const dy = finger.y - touch.clientY;
    if (!finger.locked) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 5) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.15) { cancelControl(); return; }
      if (Math.abs(dy) < Math.abs(dx) * 1.15) return;
      if (!event.cancelable) { cancel(); return; }
      finger.locked = true;
    }
    if (!event.cancelable) return;
    event.preventDefault();
    const delta = finger.lastY - touch.clientY;
    finger.lastY = touch.clientY;
    impulse('touch', delta, performance.now());
  }, {passive: false});
  function releaseTouch(event) {
    if (event.isTrusted && !event.touches.length && finger) {
      finger = null;
      if (burst?.source === 'touch') burst = null;
      return;
    }
    if (event.isTrusted && !event.touches.length && gesture?.kind === 'touch') {
      gesture.held = false;
      schedule();
    }
  }
  window.addEventListener('touchend', releaseTouch, { passive: true });
  window.addEventListener('touchcancel', releaseTouch, { passive: true });

  const scrollKeys = ['PageDown', 'PageUp', ' ', 'ArrowUp', 'ArrowDown'];
  window.addEventListener('keydown', event => {
    if (!event.isTrusted) return;
    // The film transport handles its own navigation keys. Any other browser
    // command (including Find) owns its final viewport position.
    if (onIntent) { cancel(); return; }
    if (!scrollKeys.includes(event.key) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey
        || event.target?.closest?.(actions)) { cancelControl(); return; }
    begin('key', event.target, true);
  });
  if (!onIntent) window.addEventListener('keyup', event => {
    if (event.isTrusted && gesture?.kind === 'key' && scrollKeys.includes(event.key)) {
      gesture.held = false;
      schedule();
    }
  });

  // Only the legacy, scroll-driven transport coasts to a reading stop. In
  // intent mode, the native scrollbar and assistive commands seek exactly.
  if (!onIntent) window.addEventListener('scroll', event => {
    if (!event.isTrusted || window.scrollY === observedY) return;
    if (unavailable()) { cancel(); return; }
    if (programmatic?.()) { clearLanding(); return; }
    // With a transport-origin provider, trusted document movement itself is
    // sufficient intent. This also covers assistive page scrolling and native
    // scrollbar drags that do not produce wheel or touch events in the page.
    if (!gesture && programmatic && performance.now() >= ignoreBareScrollUntil) gesture = armed('scroll', false);
    remember();
    if (!gesture) return;
    sample();
    schedule(); // Native momentum can outlast both the finger and wheel packets.
  }, { passive: true, capture: true });

  function cancelAction(event) {
    if (event.target?.closest?.(actions)) cancelControl();
  }
  document.addEventListener('pointerdown', cancelAction, { capture: true, passive: true });
  document.addEventListener('click', cancelAction, true);
  document.addEventListener('visibilitychange', cancel);
  window.addEventListener('blur', cancel);
  window.addEventListener('pagehide', cancel);
  window.addEventListener('popstate', cancel);
  window.addEventListener('hashchange', cancel);
  return Object.assign(cancel, { cancel });
}
