import { initScrollLanding } from './scroll-landing.js';
import { initFilm, positionFilm, travelSeconds } from './film.js';
import { initOpeningOptic } from './opening-optic.js';
import { initPrediction } from './prediction.js';
import { initFinalReveal } from './charts/lens.js';
import { initAudio } from './audio.js';
import { initFieldNotes } from './field-notes.js';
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
  [.15,.39,.60,.89], [.15,.43,.62,.92], [.14,.36,.60,.88],
  [.17,.40,.89,.985], [.14,.39,.63,.92], [.16,.38,.76,.97],
];
const crossingDurations = [4300,4100,4000,5200,4300,7900,15800,4700,4700];
// Brief location titles belong to the journey between distant addresses.
const crossingLocations = new Map([
  [3, 'Nathan Phillips Square · Toronto City Hall'],
  [5, '789 Yonge Street · Toronto Reference Library'],
  [7, 'Back to 190 Fort York Boulevard'],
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
let scheduled = 0;
let journey = null;
let activeSections = new Set();
let scrubbing = false;
let wheelUntil = 0;
let lastTick = 0;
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
  if (!['net','residents','coverage'].includes(ids[i])) return pagePosition;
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
  if (!['net','residents','coverage'].includes(ids[i])) return camera;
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
  const id = ids[scene] === 'net' || ids[scene] === 'residents' ? ids[scene] : null;
  // Trackpads can coast a few pixels backward after a stop. Give a turned
  // sheet a small return distance before reversing the printed measure.
  const threshold = lastReading === id + '1' ? .173 : .20;
  const phase = id && pagePosition - scene >= threshold ? 1 : 0;
  const key = String(id) + phase;
  if (key === lastReading) return;
  lastReading = key;
  document.dispatchEvent(new CustomEvent('city:read', { detail: { id, phase } }));
}

function paint(force = false, nativeWheel = false, mode = 'play') {
  if (!offsets.length) return;
  const target = scrollPosition();
  const now = performance.now();
  const dt = Math.min(40, Math.max(5, now - lastTick));
  lastTick = now;
  let pagePosition = target;
  // Standard mouse wheels move the document in discrete notches. Dampen
  // only the camera. The native scroll bar, touch, keyboard and direct
  // transport remain under immediate reader control.
  if (nativeWheel && now < wheelUntil && !motion.matches && !journey && !scrubbing
      && painted >= 0 && Math.abs(target-painted) < .8 && Math.abs(target-painted) > .0005) {
    pagePosition = painted + (target-painted) * (1-Math.exp(-dt/60));
    queuePaint();
  }
  if (!force && painted === pagePosition) return;
  painted = pagePosition;
  if (!positionFilm(cameraPosition(pagePosition), motion.matches, mode)) renderStory(pagePosition, force);
}

function renderStory(pagePosition, force = false) {
  if (!force && lastShown === pagePosition) return;
  lastShown = pagePosition;
  const p = cameraPosition(pagePosition);
  const k = Math.floor(p);
  const phase = p - k;
  const reduced = motion.matches;
  if (locationTitle) {
    const place = crossingLocations.get(k);
    const ink = !reduced && place ? fade(.32,.44,phase)*(1-fade(.67,.77,phase)) : 0;
    if (ink>.001 && locationTitle.textContent!==place) locationTitle.textContent=place;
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
      const onLedger = ids[i] === 'ledger';
      marks = i === k
        ? 1 - fade(.15, onLedger ? .33 : .46, phase)
        : fade(onLedger ? .69 : .93, onLedger ? .95 : .995, phase);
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

function queuePaint() {
  if (!scheduled) scheduled = requestAnimationFrame(() => {
    scheduled = 0;
    paint(false, true);
  });
}

function measure(keepPlace = false) {
  const previous = painted;
  const y = window.scrollY;
  const bottom = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  offsets = anchors.map(anchor => Math.min(bottom, y + anchor.getBoundingClientRect().top));
  if (keepPlace && !journey && !scrubbing && previous>=0 && Math.abs(offsetFor(previous)-window.scrollY)>2) {
    movePage(offsetFor(previous));
    paint(true,false,'jump');
  } else paint(true);
}

function stopJourney() {
  if (journey) cancelAnimationFrame(journey.frame);
  journey = null;
}

// Short acceleration/deceleration at the ends, followed by steady walking
// speed through the picture. A wheel release already has an initial velocity.
function tripProgress(t,rolling) {
  const ramp = .13;
  const integrated = u => u*u*u*(1-u/2);
  const scale = rolling ? 1-ramp/2 : 1-ramp;
  if (t>1-ramp) return 1-ramp*integrated((1-t)/ramp)/scale;
  if (!rolling && t<ramp) return ramp*integrated(t/ramp)/scale;
  return (t-(rolling ? 0 : ramp/2))/scale;
}

function travel(p, animate = true, landing = false) {
  stopJourney();
  const destination = clamp(p, 0, last);
  const origin = scrollPosition();
  const distance = destination - origin;
  const start = window.scrollY;
  const end = offsetFor(destination);
  if (!animate || motion.matches || Math.abs(distance) > 1.65 || Math.abs(start - end) < 4) {
    movePage(end);
    paint(true, false, scrubbing ? 'scrub' : 'jump');
    return;
  }
  // Drive optical time across the shot. Driving page distance here would
  // crawl through a reading hold, then rush the doorway at double speed.
  const crossing = clamp(Math.floor(Math.min(destination, origin)), 0, last - 1);
  const cameraFrom = cameraPosition(origin);
  const cameraTo = cameraPosition(destination);
  const duration = Math.max(520,
    crossingDurations[crossing] * Math.abs(cameraTo-cameraFrom),
    travelSeconds(cameraFrom,cameraTo)*970);
  const trip = { frame: 0, started: null };
  journey = trip;
  function tick(now) {
    if (journey !== trip) return;
    if (trip.started === null) trip.started = now;
    const t = clamp((now - trip.started) / duration);
    const eased = tripProgress(t,landing);
    const page = readingPosition(cameraFrom+(cameraTo-cameraFrom)*eased);
    movePage(t===1 ? end : offsetFor(page));
    paint();
    if (t < 1) trip.frame = requestAnimationFrame(tick);
    else journey = null;
  }
  trip.frame = requestAnimationFrame(tick);
}

function go(i, record = true, animate = true) {
  cancelLanding();
  const destination = Math.round(clamp(i, 0, last));
  const hash = '#' + anchors[destination].id;
  if (record && location.hash !== hash) {
    try { history.pushState(null, '', hash); } catch { /* Native file viewers may restrict history. */ }
  }
  travel(destination, animate);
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
    else queuePaint();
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
    '#top':'#s-water', '#hook':'#s-coverage', '#rising-1':'#s-ledger', '#rising-2':'#s-net',
    '#rising-3':'#s-residents', '#main-message':'#s-ending', '#solution':'#s-ending',
  };
  const restore = () => {
    const hash = originalLinks[location.hash] || location.hash;
    const i = anchors.findIndex(anchor => '#' + anchor.id === hash);
    if (i >= 0) go(i, false, false);
    else if (!location.hash) go(0, false, false);
    if (location.hash === '#solution') document.querySelector('[data-open="neighbourhood"]')?.click();
  };
  window.addEventListener('popstate', restore);
  window.addEventListener('hashchange', restore);
  document.addEventListener('pointerdown', event => {
    if (event.target.closest('button, a, input, select, dialog, [data-graspable]')) stopJourney();
  }, { passive: true, capture: true });
  window.addEventListener('wheel', event => {
    if (event.ctrlKey || event.target.closest?.('dialog')) return;
    stopJourney();
    wheelUntil = performance.now() + 420;
  }, { passive: true });
  window.addEventListener('touchstart', stopJourney, { passive: true });
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || document.querySelector('dialog[open]')) return;
    stopJourney();
    const target = event.target;
    if (target !== shuttle && target.closest('input,select,textarea,button,a,summary,[contenteditable="true"]')) return;
    const routes = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: last };
    if (target === shuttle) Object.assign(routes, { ArrowUp: selected + 1, ArrowDown: selected - 1 });
    if (!(event.key in routes)) return;
    event.preventDefault();
    go(routes[event.key]);
  });
  window.addEventListener('scroll', queuePaint, { passive: true });
  cancelLanding = initScrollLanding({
    position: scrollPosition,
    moveTo: stop => travel(stop, true, true),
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
  motion.addEventListener('change', () => { cancelLanding(); stopJourney(); lastShown = -1; paint(true); });
  measure();
  document.fonts?.ready.then(() => measure());
  if (location.hash) restore();
}

function initDialogs() {
  let lastTrigger = null;
  document.addEventListener('click', event => {
    const close = event.target.closest('[data-close]');
    if (close) { close.closest('dialog')?.close(); return; }
    const trigger = event.target.closest('[data-open]');
    if (!trigger) return;
    const dialog = document.getElementById(trigger.dataset.open);
    if (!dialog || dialog.open) return;
    stopJourney();
    // Keep the outside opener when following an optional note from a drawer.
    const current = trigger.closest('dialog[open]');
    if (current) current.close();
    else lastTrigger = trigger;
    dialog.showModal();
    trigger.setAttribute('aria-expanded', 'true');
    dialog.querySelector('[data-close]')?.focus({ preventScroll: true });
  });
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      document.querySelectorAll('[data-open="' + dialog.id + '"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
      if (dialog.classList.contains('chart-lab') || document.querySelector('dialog[open]')) return;
      if (lastTrigger && !lastTrigger.closest('[inert]')) lastTrigger.focus({ preventScroll: true });
      lastTrigger = null;
    });
  });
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
  initDialogs();
  initAudio();
  initFieldNotes();
  initPrediction();
  initFinalReveal();
  initFilm(camera => renderStory(readingPosition(camera)));
  initOpeningOptic();
  initChecklist();
  initLabs();
  initTransport();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
