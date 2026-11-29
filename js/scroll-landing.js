// The two shorter stops let a reader turn the budget over and compare the
// second population measure without having to leave either room.
const readingStops = [0, 1, 2, 3, 4, 5, 5.28, 6, 7, 7.28, 8, 9];
const directionThreshold = 10;
const localControls = 'dialog, input, select, textarea, [contenteditable]:not([contenteditable="false"])';
const actions = localControls + ', button, a, summary, [data-graspable]';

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

export function initScrollLanding({ position, moveTo, blocked, reduced, programmatic }) {
  let gesture = null;
  let timer = 0;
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

  function cancel() {
    window.clearTimeout(timer);
    timer = 0;
    gesture = null;
    remember();
  }

  function unavailable() {
    return document.hidden || blocked() || reduced();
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
    if (event.deltaY && Math.abs(event.deltaY) >= Math.abs(event.deltaX)) begin('wheel', event.target, false);
  }, { passive: true });

  window.addEventListener('touchstart', event => {
    if (!event.isTrusted) return;
    if (event.touches.length !== 1 || event.defaultPrevented) { cancelControl(); return; }
    begin('touch', event.target, true);
  }, { passive: true });
  function releaseTouch(event) {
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
    if (!scrollKeys.includes(event.key) || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey
        || event.target?.closest?.(actions)) { cancelControl(); return; }
    begin('key', event.target, true);
  });
  window.addEventListener('keyup', event => {
    if (event.isTrusted && gesture?.kind === 'key' && scrollKeys.includes(event.key)) {
      gesture.held = false;
      schedule();
    }
  });

  window.addEventListener('scroll', event => {
    if (!event.isTrusted || window.scrollY === observedY) return;
    if (unavailable() || programmatic?.()) { cancel(); return; }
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
