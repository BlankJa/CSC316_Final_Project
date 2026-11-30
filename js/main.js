import { initScrollLanding, nextReadingStop } from './scroll-landing.js';
import { brakeFilm, canPlayJourney, initFilm, positionFilm, travelSeconds } from './film.js';
import { initOpeningOptic } from './opening-optic.js';
import { initPrediction } from './prediction.js';
import { initFinalReveal } from './charts/lens.js';
import { initBranchHours } from './charts/branchHours.js';
import { initAudio } from './audio.js';
import { initFieldNotes } from './field-notes.js';
import { closeStoryDialogs, initDialogs } from './dialogs.js';
import { initLabs } from './labs.js';
import { paintWorld } from './motion.js';

const beats = [...document.querySelectorAll('[data-beat]')];
const anchors = [...document.querySelectorAll('#scrollway > div')];
const menuLinks = [...document.querySelectorAll('.stops a')];
const ids = beats.map(section => section.dataset.beat);
const titles = menuLinks.map(link => link.textContent.trim());
const last = beats.length - 1;
const clamp = (value, low = 0, high = 1) => Math.max(low, Math.min(high, value));
const smooth = value => value * value * (3 - 2 * value);
const fade = (a, b, position) => smooth(clamp((position - a) / (b - a)));
// The text first makes room for the subject to move. The next voice enters
// after the important gesture in the film has become legible.
const cueWindows = [
  [.14,.40,.59,.90], [.17,.39,.63,.92], [.17,.42,.60,.91],
  [.15,.39,.60,.89], [.07,.28,.76,.96],
  [.17,.40,.89,.985], [.14,.39,.63,.92], [.16,.38,.76,.97],
];
// Approximate film time for the still-image fallback before the edit has loaded.
const crossingDurations = [4300,4100,4000,5200,9750,15800,4700,4700];
// Brief location titles belong to the journey between distant addresses.
const crossingLocations = new Map([
  ['tracks', { label: 'Nathan Phillips Square · Toronto City Hall', enter: [.32,.44], exit: [.67,.77] }],
  ['ledger', { label: '789 Yonge Street · Toronto Reference Library', enter: [.48,.58], exit: [.70,.79] }],
  ['residents', { label: 'Back to 190 Fort York Boulevard', enter: [.32,.44], exit: [.67,.77] }],
]);
const locationTitle = document.getElementById('crossing-location');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const screen = document.getElementById('screen');
const rail = document.querySelector('.rail');
const shuttle = document.getElementById('shuttle');
const previous = document.getElementById('prev');
const next = document.getElementById('next');
const positionName = document.getElementById('position-name');
const positionNumber = document.getElementById('position-number');

let offsets = [];
let selected = -1;
let painted = -1;
let cancelLanding = () => {};
let lastShown = -1;
let lastReading = '';
let journey = null;
let activeSections = new Set();
let scrubbing = false;
let gestureStop = null;
const fastPace = 2.25;
let lastCommandedY = Number.NaN;

function movePage(y) {
  window.scrollTo(0,y);
  lastCommandedY = window.scrollY;
}

function scrollPosition() {
  const y = window.scrollY;
  let i = 0;
  while (i < last && y >= offsets[i + 1] - .1) i++;
  if (i === last) return last;
  return i + clamp((y - offsets[i]) / Math.max(1, offsets[i + 1] - offsets[i]));
}

function offsetFor(p) {
  const i = Math.floor(clamp(p, 0, last));
  return i === last ? offsets[last] : offsets[i] + (offsets[i + 1] - offsets[i]) * (p - i);
}

function selectScene(i) {
  if (selected === i) return;
  if (selected >= 0) {
    const old = beats[selected];
    // A reader who tabs into an exhibit can scroll out using the wheel. Put
    // focus on the transport before making that previous exhibit inert.
    if (old.contains(document.activeElement)) shuttle.focus({ preventScroll: true });
    old.inert = true;
    old.setAttribute('aria-hidden', 'true');
    delete old.dataset.active;
    menuLinks[selected].removeAttribute('aria-current');
  }
  selected = i;
  const current = beats[i];
  current.inert = false;
  current.removeAttribute('aria-hidden');
  current.dataset.active = '';
  screen.dataset.scene = ids[i];
  menuLinks[i].setAttribute('aria-current', 'step');
  positionNumber.textContent = String(i + 1).padStart(2, '0') + ' / ' + beats.length;
  positionName.textContent = titles[i];
  shuttle.setAttribute('aria-valuetext', (i + 1) + ' of ' + beats.length + ', ' + titles[i]);
  previous.disabled = i === 0;
  next.disabled = i === last;
  document.dispatchEvent(new CustomEvent('city:scene', { detail: { id: ids[i] } }));
}

function cameraPosition(pagePosition) {
  const i = Math.floor(pagePosition);
  if (!['door','residents','coverage'].includes(ids[i])) return pagePosition;
  // Give the change of measure real reading distance in the same room. The
  // camera drifts throughout the hold and accelerates smoothly into the exit.
  const t = pagePosition - i;
  const hold = .46;
  const slope = .20;
  if (t <= hold) return i + t * slope;
  const u = (t - hold) / (1 - hold);
  const remainder = 1 - hold * slope;
  // Cubic Hermite preserves velocity both at the hold and at the next stop.
  const curved = (-2*u*u*u + 3*u*u) * remainder
    + (u*u*u - 2*u*u + u) * (1 - hold) * slope
    + (u*u*u - u*u) * (1 - hold);
  return i + hold * slope + curved;
}

// Read the timeline in the opposite direction when a decoded frame arrives.
// A reading stop can spend extra scroll distance in the same short film shot.
function readingPosition(camera) {
  const i = Math.floor(camera);
  if (!['door','residents','coverage'].includes(ids[i])) return camera;
  if (camera-i <= .092) return i+(camera-i)/.20;
  let low = i+.46, high = i+1;
  for (let pass=0; pass<16; pass++) {
    const middle = (low+high)/2;
    if (cameraPosition(middle)<camera) low=middle;
    else high=middle;
  }
  return (low+high)/2;
}

function readingState(scene, pagePosition) {
  const id = ids[scene] === 'door' || ids[scene] === 'residents' ? ids[scene] : null;
  // Trackpads can coast a few pixels backward after a stop. Give a turned
  // sheet a small return distance before reversing the printed measure.
  const threshold = lastReading === id + '1' ? .173 : .20;
  const phase = id && pagePosition - scene >= threshold ? 1 : 0;
  const key = String(id) + phase;
  if (key === lastReading) return;
  lastReading = key;
  document.dispatchEvent(new CustomEvent('city:read', { detail: { id, phase } }));
}

function paint(force = false, mode = 'play') {
  if (!offsets.length || journey) return;
  const page = scrollPosition();
  if (!force && painted === page) return;
  painted = page;
  if (!positionFilm(cameraPosition(page), motion.matches, mode)) renderStory(page, force);
}

function renderStory(pagePosition, force = false) {
  if (!force && lastShown === pagePosition) return;
  lastShown = pagePosition;
  const p = cameraPosition(pagePosition);
  const k = Math.floor(p);
  const phase = p - k;
  const reduced = motion.matches;
  if (locationTitle) {
    const place = crossingLocations.get(ids[k]);
    const ink = !reduced && place ? fade(...place.enter,phase)*(1-fade(...place.exit,phase)) : 0;
    if (ink>.001 && locationTitle.textContent!==place.label) locationTitle.textContent=place.label;
    if (ink>.001 || !locationTitle.hidden) {
      locationTitle.hidden = ink<=.001;
      locationTitle.style.opacity = ink.toFixed(3);
    }
  }
  paintWorld(p, reduced);
  selectScene(Math.round(p));
  readingState(selected, pagePosition);
  const visible = new Set();
  const candidates = k === last ? [k] : [k, k + 1];
  const [exitStart, exitEnd, enterStart, enterEnd] = cueWindows[Math.min(k, last - 1)];
  for (const i of candidates) {
    const relative = p - i;
    const el = beats[i];
    const hasChart = el.classList.contains('with-chart');
    const caption = reduced ? Number(i === selected) : i === k
      ? 1 - fade(exitStart, exitEnd, phase) : fade(enterStart, enterEnd, phase);
    let marks = caption;
    if (hasChart && !reduced) {
      // Keep the comparisons legible through the end of each spoken idea.
      // Their marks arrive after the location can be recognised.
      const chart = ids[i];
      if (i === k) marks = 1 - fade(.15, chart === 'ledger' ? .33 : .46, phase);
      else if (chart === 'ledger') marks = fade(.69, .95, phase);
      else if (chart === 'door') marks = fade(.72, .95, phase);
      else marks = fade(.93, .995, phase);
    }
    const opacity = Math.max(caption, marks);
    if (opacity <= .001) continue;
    visible.add(i);
    el.style.setProperty('--caption-ink', (caption / opacity).toFixed(3));
    el.style.setProperty('--marks-ink', (marks / opacity).toFixed(3));
    el.style.visibility = 'visible';
    el.style.opacity = opacity.toFixed(3);
    const drift = reduced ? 0 : (relative >= 0 ? -1 : 1) * (1 - caption) * 20;
    el.style.setProperty('--drift', drift.toFixed(2) + 'px');
    if (hasChart) {
      if (ids[i] === 'ledger') {
        const enter = i === k ? 1 : fade(.69,.96,phase);
        const exit = i === k ? 1-fade(.15,.37,phase) : 1;
        el.style.setProperty('--ledger-appear',reduced ? '1' : (enter*exit).toFixed(3));
      }
      el.style.setProperty('--prop-enter', reduced ? '1' : fade(-.52, -.10, relative).toFixed(3));
      el.style.setProperty('--prop-exit', reduced ? '0' : fade(.10, .50, relative).toFixed(3));
    }
  }
  for (const i of activeSections) {
    if (visible.has(i)) continue;
    beats[i].style.visibility = 'hidden';
    beats[i].style.opacity = '0';
  }
  activeSections = visible;
  rail.style.setProperty('--read', (pagePosition / last).toFixed(5));
  if (!scrubbing) shuttle.value = pagePosition.toFixed(3);
  document.dispatchEvent(new CustomEvent('city:mix', {
    detail: { from: ids[k], to: ids[Math.min(last, k + 1)], t: phase }
  }));
}

function takeNativeScroll() {
  if (!offsets.length || Math.abs(window.scrollY - lastCommandedY) < 1) return false;
  // Scrollbar drags, browser find, and assistive commands own their absolute
  // position. Read it before the next decoded frame can write to the page.
  lastCommandedY = window.scrollY;
  discardJourney();
  paint(true, 'scrub');
  renderStory(painted);
  return true;
}

function measure(keepPlace = false) {
  const y = window.scrollY;
  const bottom = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  offsets = anchors.map(anchor => Math.min(bottom, y + anchor.getBoundingClientRect().top));
  if (journey) {
    if (lastShown >= 0) movePage(offsetFor(lastShown));
    return;
  }
  if (keepPlace && !scrubbing && painted >= 0 && Math.abs(offsetFor(painted) - y) > 2) {
    movePage(offsetFor(painted));
    paint(true, 'jump');
  } else paint(true);
}

function discardJourney() {
  if (journey?.frame) cancelAnimationFrame(journey.frame);
  journey = null;
}

function stopJourney() {
  if (!journey || journey.braking) return;
  if (journey.native) {
    journey.braking = true;
    if (brakeFilm()) return;
  }
  discardJourney();
  if (lastShown >= 0) {
    movePage(offsetFor(lastShown));
    paint(true, 'scrub');
  }
}

// A decoded frame is the clock for the page, the captions and the audio.
// App-driven scrolling must never feed its new position back as a film target.
function followFrame(page) {
  painted = page;
  movePage(offsetFor(page));
  renderStory(page);
}

function onFilmFrame(camera, { arrived = false, failed = false } = {}) {
  if (!offsets.length || (journey && takeNativeScroll())) return;
  const page = readingPosition(camera);
  if (!journey) {
    renderStory(page);
    return;
  }
  const trip = journey;
  if (!trip.native) return;
  if (failed) {
    if (trip.braking) { discardJourney(); return; }
    startFallback(trip, true);
    return;
  }
  const atDestination = arrived && Math.abs(camera - cameraPosition(trip.to)) < .00005;
  followFrame(atDestination ? trip.to : page);
  if (arrived && (trip.braking || atDestination)) discardJourney();
}

function elapsedFilmSeconds(from, to) {
  const measured = travelSeconds(from, to);
  if (measured > 0 || from === to) return measured;
  let seconds = 0;
  const start = Math.min(from, to), end = Math.max(from, to);
  for (let i = Math.floor(start); i < Math.ceil(end); i++) {
    seconds += crossingDurations[i] / 1000 * (Math.min(i + 1, end) - Math.max(i, start));
  }
  return seconds;
}

function startFallback(trip, stills = false) {
  trip.native = false;
  const from = cameraPosition(lastShown >= 0 ? lastShown : scrollPosition());
  const to = cameraPosition(trip.to);
  const direction = Math.sign(to - from);
  let camera = from, speed = 0, then = performance.now();
  function tick(now) {
    if (journey !== trip) return;
    if (!stills && canPlayJourney()) {
      trip.native = true;
      positionFilm(to, false, 'play', trip.pace);
      return;
    }
    const dt = Math.min(.05, (now - then) / 1000);
    then = now;
    const remaining = elapsedFilmSeconds(camera, to);
    // With only stills available, ease between the same story cues on a clock
    // measured in film seconds. Each segment of the edit has a different length.
    const limit = Math.min(trip.pace, Math.sqrt(2 * 1.5 * remaining));
    speed += clamp(limit - speed, -1.5 * dt, 2 * dt);
    let step = Math.max(0, speed * dt);
    if (step >= remaining || remaining < .004) camera = to;
    else while (step > 0 && camera !== to) {
      const boundary = direction > 0 ? Math.min(Math.floor(camera) + 1, to) : Math.max(Math.ceil(camera) - 1, to);
      const interval = elapsedFilmSeconds(camera, boundary);
      if (step >= interval) { camera = boundary; step -= interval; }
      else { camera += (boundary - camera) * step / interval; step = 0; }
    }
    followFrame(camera === to ? trip.to : readingPosition(camera));
    positionFilm(camera, stills, 'play', trip.pace);
    if (camera !== to) trip.frame = requestAnimationFrame(tick);
    else {
      discardJourney();
      positionFilm(to, motion.matches, 'jump');
    }
  }
  trip.frame = requestAnimationFrame(tick);
}

function travel(p, animate = true, pace = 1) {
  const to = clamp(p, 0, last);
  if (animate && journey && !journey.braking && journey.to === to && journey.pace === pace) return;
  discardJourney();
  if (!animate || motion.matches) {
    movePage(offsetFor(to));
    paint(true, scrubbing ? 'scrub' : 'jump');
    return;
  }
  const trip = { to, pace, frame: 0, native: canPlayJourney(), braking: false };
  journey = trip;
  // Record the origin before any queued native scroll report can arrive.
  lastCommandedY = window.scrollY;
  if (trip.native) positionFilm(cameraPosition(to), false, 'play', pace);
  else startFallback(trip);
}

function onGesture({ direction, fast }) {
  const from = lastShown >= 0 ? lastShown : scrollPosition();
  if (!fast || gestureStop === null) gestureStop = nextReadingStop(from, direction);
  const destination = fast ? nextReadingStop(gestureStop, direction) : gestureStop;
  travel(destination, true, fast ? fastPace : 1);
}

function go(i, record = true, animate = true) {
  cancelLanding();
  const destination = Math.round(clamp(i, 0, last));
  const hash = '#' + anchors[destination].id;
  if (record && location.hash !== hash) {
    try { history.pushState(null, '', hash); } catch { /* Native file viewers may restrict history. */ }
  }
  travel(destination, animate && Math.abs(destination - scrollPosition()) <= 1.65);
}

function initTransport() {
  if ('scrollRestoration' in history) history.scrollRestoration='manual';
  // Native history restoration may start at a later scene on the very first
  // frame. Clear the static opening poster before painting that position.
  beats.forEach(beat => {
    beat.inert = true;
    beat.setAttribute('aria-hidden', 'true');
    beat.style.visibility = 'hidden';
    beat.style.opacity = '0';
  });
  for (let i = 0; i <= last; i++) {
    const mark = document.createElement('i');
    mark.style.left = i / last * 100 + '%';
    rail.append(mark);
  }
  previous.addEventListener('click', () => go(selected - 1));
  next.addEventListener('click', () => go(selected + 1));
  shuttle.addEventListener('pointerdown', () => { cancelLanding(); stopJourney(); scrubbing = true; });
  shuttle.addEventListener('input', () => {
    cancelLanding();
    travel(Number(shuttle.value), false);
  });
  const release = () => {
    if (!scrubbing) return;
    scrubbing = false;
    const value = Number(shuttle.value);
    const nearest = Math.round(value);
    if (Math.abs(value - nearest) < .13) go(nearest);
    else paint();
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  document.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#s-"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const i = anchors.findIndex(anchor => '#' + anchor.id === link.hash);
    if (i < 0) return;
    event.preventDefault();
    link.closest('dialog[open]')?.close();
    go(i);
  });
  const originalLinks = {
    '#top':'#s-water', '#hook':'#s-coverage', '#rising-1':'#s-ledger',
    '#rising-2':'#s-atrium', '#s-net':'#s-atrium',
    '#rising-3':'#s-residents', '#main-message':'#s-ending', '#solution':'#s-ending',
  };
  let lookupFromHash = false;
  const restore = () => {
    if (lookupFromHash && location.hash !== '#solution') closeStoryDialogs();
    lookupFromHash = location.hash === '#solution';
    const hash = originalLinks[location.hash] || location.hash;
    if (location.hash === '#s-net') {
      try { history.replaceState(history.state, '', hash); } catch { /* Embedded viewers can restrict history. */ }
    }
    const i = anchors.findIndex(anchor => '#' + anchor.id === hash);
    if (i >= 0) go(i, false, false);
    else if (!location.hash) go(0, false, false);
    if (location.hash === '#solution') document.querySelector('[data-open="neighbourhood"]')?.click();
  };
  window.addEventListener('popstate', restore);
  window.addEventListener('hashchange', restore);
  document.addEventListener('pointerdown', event => {
    if (event.target.closest('button, a, input, select, dialog, [role="slider"], [data-graspable]')) stopJourney();
  }, { passive: true, capture: true });
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector('dialog[open]')) return;
    const target = event.target;
    if (target !== shuttle && target.closest('input,select,textarea,button,a,summary,[contenteditable="true"]')) return;
    const routes = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: last };
    if (target === shuttle) Object.assign(routes, { ArrowUp: selected + 1, ArrowDown: selected - 1 });
    if (target !== shuttle && !motion.matches) {
      const directions = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 };
      if (event.key in directions) {
        event.preventDefault();
        if (!event.repeat) onGesture({ direction: directions[event.key], fast: false });
        return;
      }
    }
    if (!(event.key in routes)) return;
    event.preventDefault();
    go(routes[event.key]);
  });
  window.addEventListener('scroll', takeNativeScroll, { passive: true });
  cancelLanding = initScrollLanding({
    position: scrollPosition,
    moveTo: stop => travel(stop),
    onIntent: onGesture,
    reduced: () => motion.matches,
    programmatic: () => journey !== null || scrubbing || Math.abs(window.scrollY - lastCommandedY) < 1,
    blocked: () => scrubbing || Boolean(document.querySelector('dialog[open]')),
  });
  let resizing = 0;
  const resize = () => {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => measure(true));
  };
  window.addEventListener('resize', resize, { passive: true });
  window.addEventListener('pageshow', resize);
  motion.addEventListener('change', () => { cancelLanding(); discardJourney(); lastShown = -1; paint(true, 'jump'); });
  measure();
  document.fonts?.ready.then(() => measure());
  if (location.hash) restore();
}

function initChecklist() {
  const fields = document.querySelectorAll('#field-checklist input');
  if (!fields.length || !window.IntersectionObserver) return;
  const manuallySet = new WeakSet();
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const input = entry.target.querySelector('input');
      if (!manuallySet.has(input)) input.checked = true;
      observer.unobserve(entry.target);
    });
  }, { root: document.getElementById('neighbourhood'), threshold: .8 });
  fields.forEach(input => {
    input.addEventListener('change', () => manuallySet.add(input));
    observer.observe(input.closest('label'));
  });
}

function start() {
  initDialogs(stopJourney);
  initAudio();
  initFieldNotes();
  initPrediction();
  initFinalReveal();
  initFilm(onFilmFrame);
  initOpeningOptic();
  initChecklist();
  initLabs();
  initBranchHours();
  initTransport();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
