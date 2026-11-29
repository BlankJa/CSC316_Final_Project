import { initLocalStory } from './local-story.js';

// Rounded on screen. These snapshot values also keep the receipt usable while
// the shared, exported eight-service ledger is loading or unavailable.
const INITIAL_BUDGETS = {
  gross: [1672.47357743, 268.90301182],
  net: [94.77830327, 247.13465082],
};

let initialized = false;

function millions(value) {
  if (value >= 1000) return '$' + (value / 1000).toFixed(2) + ' billion';
  return '$' + Math.round(value) + ' million';
}

function attachReceiptGesture(prop, getRestAngle, flip, onGesture) {
  if (!prop) return;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let gesture;
  let previousMix;
  let heardPageTurn = false;
  prop.dataset.receiptGesture = '';
  prop.title = 'Tap or drag the receipt to turn it';
  const image = prop.querySelector('img');
  if (image) image.draggable = false;

  function stop() {
    if (!gesture) return;
    const { id } = gesture;
    gesture = null;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', release);
    window.removeEventListener('pointercancel', cancel);
    if (prop.hasPointerCapture?.(id)) prop.releasePointerCapture(id);
    delete prop.dataset.pulling;
    prop.style.removeProperty('--receipt-pull');
    prop.style.removeProperty('--receipt-sheen');
    onGesture('end');
  }

  function updateStation({ from, to, t }) {
    if (!Number.isFinite(t)) return;
    // The photographed slip is stationary outside the camera's .14–.84 cut.
    const ready = reduced.matches
      ? (t < .5 ? from : to) === 'net'
      : (from === 'net' && t <= .14) || (to === 'net' && t >= .84);
    if (ready !== prop.hasAttribute('data-graspable')) {
      prop.toggleAttribute('data-graspable', ready);
      if (!ready) stop();
    }
    // One page sound follows the folio's physical fold on a forward traverse.
    // An index jump, backwards scrub or a stationary frame stays silent.
    if (!heardPageTurn && !reduced.matches && from === 'ledger' && to === 'net' &&
        previousMix?.from === 'ledger' && previousMix.t < .51 &&
        t >= .51 && t - previousMix.t < .13) {
      heardPageTurn = true;
      document.dispatchEvent(new CustomEvent('city:cue', { detail: { name: 'paper' } }));
    }
    previousMix = { from, to, t };
  }

  function displayedAngle() {
    const turn = prop.querySelector('.receipt-turn');
    const rest = getRestAngle();
    if (!turn || !window.DOMMatrixReadOnly) return rest;
    const transform = getComputedStyle(turn).transform;
    if (!transform || transform === 'none') return rest;
    const matrix = new DOMMatrixReadOnly(transform);
    const raw = Math.atan2(-matrix.m13, matrix.m11) * 180 / Math.PI;
    // A reader may catch the paper while the preceding turn is still settling.
    return raw + 360 * Math.round((rest - raw) / 360);
  }

  function move(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.pulling) {
      if (Math.abs(dy) > Math.max(8, Math.abs(dx) * 1.12)) {
        stop();
        return;
      }
      if (Math.abs(dx) < 7 || Math.abs(dx) < Math.abs(dy) * 1.12) return;
      gesture.pulling = true;
      onGesture('pull');
      // A vertical gesture can take the document's native scroll path. Capture
      // only after the direction is clear. The release also works off the slip.
      if (prop.setPointerCapture) {
        try { prop.setPointerCapture(gesture.id); } catch { /* Window handlers remain active. */ }
      }
    }
    if (reduced.matches) return;
    const travel = Math.min(1, Math.abs(dx) / Math.max(85, gesture.width * .78));
    const angle = gesture.angle + Math.sign(dx) * (165 * travel);
    prop.style.setProperty('--receipt-pull', angle.toFixed(2) + 'deg');
    prop.style.setProperty('--receipt-sheen', (Math.sin(travel * Math.PI) * .26).toFixed(3));
    prop.dataset.pulling = '';
  }

  function release(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    move(event);
    if (!gesture) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    const tap = !gesture.pulling && Math.hypot(dx, dy) <= 8;
    const committed = gesture.pulling && Math.abs(dx) >= Math.max(32, Math.min(90, gesture.width * .26));
    if (tap || committed) flip(committed ? Math.sign(dx) : undefined);
    stop();
  }

  function cancel(event) {
    if (gesture && event.pointerId === gesture.id) stop();
  }

  prop.addEventListener('pointerdown', event => {
    if (!prop.hasAttribute('data-graspable') || event.button !== 0) return;
    if (event.isPrimary === false) { stop(); return; }
    if (gesture) return;
    gesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
      width: prop.getBoundingClientRect().width, angle: displayedAngle(), pulling: false };
    onGesture('start');
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', release, { passive: true });
    window.addEventListener('pointercancel', cancel, { passive: true });
  });
  prop.addEventListener('lostpointercapture', cancel);
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  document.addEventListener('city:mix', event => updateStation(event.detail || {}));
  reduced.addEventListener('change', () => {
    stop();
    if (previousMix) updateStation(previousMix);
  });
  return stop;
}

function initReceipt() {
  const button = document.getElementById('turn-receipt');
  const reading = document.getElementById('net-reading');
  if (!button || !reading) return;

  const label = button.querySelector('[data-turn-label]');
  const section = button.closest('section');
  const world = document.getElementById('world');
  const prop = world?.querySelector('.stage-prop[data-prop="receipt"]');
  let budgets = INITIAL_BUDGETS;
  let net = false;
  let restAngle = 0;
  let readingPhase = null;
  let manual = false;
  let pointerHeld = false;

  function render() {
    const side = net ? 'net' : 'gross';
    const [children, library] = budgets[side];
    const childAmount = document.createElement('strong');
    const libraryAmount = document.createElement('strong');
    childAmount.textContent = millions(children);
    libraryAmount.textContent = millions(library);
    if (net) {
      reading.replaceChildren('After budgeted revenue is deducted, Children’s Services is ',
        childAmount, ' net. Toronto Public Library now ranks higher at ', libraryAmount, '.');
    } else {
      reading.replaceChildren('Before budgeted revenue is deducted, gross expenditure is ',
        childAmount, ' for Children’s Services and ', libraryAmount, ' for Toronto Public Library.');
    }
    button.setAttribute('aria-pressed', String(net));
    if (label) label.textContent = net ? 'Restore gross budget' : 'Deduct revenue';
    if (section) section.dataset.receipt = side;
    if (world) world.dataset.receiptSide = side;
  }

  button.setAttribute('aria-controls', reading.id);
  reading.setAttribute('aria-live', 'polite');
  reading.setAttribute('aria-atomic', 'true');
  function setSide(next, direction = next ? -1 : 1) {
    if (net === next) return;
    restAngle += direction * 180;
    prop?.style.setProperty('--receipt-rest', restAngle + 'deg');
    net = next;
    render();
  }
  function flip(direction) {
    manual = true;
    setSide(!net, direction);
    document.dispatchEvent(new CustomEvent('city:cue', { detail: { name: 'paper' } }));
  }
  function applyReading() {
    if (readingPhase !== null && !manual && !pointerHeld) setSide(readingPhase === 1);
  }
  button.addEventListener('click', () => flip());
  button.addEventListener('keydown', event => {
    if (event.key === ' ' || event.key === 'Enter') manual = true;
  });
  const cancelGesture = attachReceiptGesture(prop, () => restAngle, flip, state => {
    pointerHeld = state !== 'end';
    if (state === 'pull') manual = true;
    if (!pointerHeld) applyReading();
  });
  document.addEventListener('city:read', event => {
    const { id, phase } = event.detail || {};
    if (id !== 'net') {
      readingPhase = null;
      manual = false;
      cancelGesture?.();
      return;
    }
    if (phase !== 0 && phase !== 1) return;
    readingPhase = phase;
    applyReading();
  });
  render();

  async function syncBudgets() {
    if (!window.d3?.csvParse) return;
    try {
      const url = new URL('../data/operating_budget_2025.csv', import.meta.url);
      const response = await fetch(url);
      if (!response.ok) return;
      const services = window.d3.csvParse(await response.text());
      const rows = ["Children's Services", 'Toronto Public Library'].map(name =>
        services.find(row => row.service === name));
      if (!rows.every(row => row?.gross_millions && row?.net_millions)) return;
      const gross = rows.map(row => Number(row.gross_millions));
      const netValues = rows.map(row => Number(row.net_millions));
      if (![...gross, ...netValues].every(Number.isFinite)) return;
      budgets = {gross, net: netValues};
      // Keep focus and the live region quiet when the displayed figures match.
      const expected = budgets[net ? 'net' : 'gross'].map(millions);
      const shown = Array.from(reading.querySelectorAll('strong'), node => node.textContent);
      if (expected.some((value, i) => value !== shown[i])) render();
    } catch { /* The verified local snapshot is already displayed. */ }
  }
  syncBudgets();
}

function creditLink(title, url) {
  let target;
  try { target = new URL(url); } catch { /* Render the attribution as text. */ }
  if (!target || !['https:', 'http:'].includes(target.protocol)) {
    return document.createTextNode(title);
  }
  const link = document.createElement('a');
  link.href = target.href;
  link.textContent = title;
  return link;
}

async function loadCredits(id, files) {
  const mount = document.getElementById(id);
  if (!mount) return;
  const groups = await Promise.all(files.map(async file => {
    try {
      const response = await fetch(new URL(file, import.meta.url));
      return response.ok ? await response.json() : [];
    } catch { return []; }
  }));
  const fragment = document.createDocumentFragment();
  const sources = new Map(groups.flat().map(credit => [credit.source || credit.title,credit]));
  for (const credit of sources.values()) {
    if (id === 'photo-credits' && !credit.files?.some(name =>
      name === 'fort-york.webp' || name === 'fort-york-dusk.webp')) continue;
    const line = document.createElement('p');
    const year = String(credit.date || '').slice(0, 4);
    line.append(creditLink(credit.title, credit.source), ' · ', credit.photographer,
      year ? ' (' + year + ') · ' : ' · ', creditLink(credit.license, credit.licenseUrl));
    if (credit.changes) line.append('. ', credit.changes);
    fragment.append(line);
  }
  if (!fragment.childNodes.length) fragment.append('The source credits could not load.');
  mount.replaceChildren(fragment);
}

export function initFieldNotes() {
  if (initialized) return;
  initialized = true;
  initLocalStory();
  initReceipt();
  loadCredits('photo-credits', ['../assets/photos/credits.json']);
  loadCredits('film-credits', ['../assets/film/outdoor-sources.json',
    '../assets/film/interior-sources.json',
    '../assets/film/library-approach-sources.json']);
}
