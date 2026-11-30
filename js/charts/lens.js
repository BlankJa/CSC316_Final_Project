import { getPrediction } from '../prediction.js';

// The verified October 2026 snapshot also prints when the bundled CSV is
// unavailable. With data loaded, both charts read the same inventory and hours.
const snapshot = [
  { name: 'Lower', branches: 35, population: 1017630, count: 20 },
  { name: 'Middle', branches: 31, population: 927875, count: 8 },
  { name: 'Higher', branches: 34, population: 815785, count: 9 },
];

function clock(value) {
  const [hours, minutes] = value.split(':').map(Number);
  return (hours % 12 || 12) + (minutes ? ':' + String(minutes).padStart(2, '0') : '') + (hours < 12 ? ' a.m.' : ' p.m.');
}

function closingNotes(model) {
  const { actual, total } = getPrediction();
  const friday = model ? model.at('Fri', 18 * 60).groups : snapshot;
  const [lower, middle, higher] = ['Lower', 'Middle', 'Higher'].map(name => friday.find(row => row.name === name));
  const physical = friday.reduce((sum, group) => sum + group.branches, 0);
  const rate = (measure, group) => (10000 * group[measure] / group.population).toFixed(3);
  const lowerStock = rate('branches', lower), higherStock = rate('branches', higher);
  const otherWeeknights = ['Mon', 'Tue', 'Wed', 'Thu'];
  const higherLeads = !model || otherWeeknights.every(day => {
    const groups = model.at(day, 18 * 60).groups;
    const top = groups.find(row => row.name === 'Higher');
    return groups.every(row => row === top || top.rate > row.rate);
  });
  const workweek = higherLeads ? 'Higher-income areas have the highest rate at 6 p.m. Monday through Thursday.' : '';
  const fortYork = model ? model.closing('Fort York', 'Fri') : '17:00';
  const reference = model ? model.closing('Toronto Reference Library', 'Fri') : '20:30';
  const fridayDoors = fortYork && reference
    ? 'On Fridays, Fort York closes at <strong>' + clock(fortYork) + '</strong> and Toronto Reference Library stays open until <strong>' + clock(reference) + '</strong>'
    : 'Which library door can you walk through at <strong>6 p.m. on Friday</strong>?';
  const fridayComparison = 'At 6 p.m. Friday, lower-income areas have <strong>' + lower.count
    + '</strong> branches scheduled open (<strong>' + rate('count', lower) + '</strong> per 10,000 residents). '
    + 'Middle-income areas have <strong>' + middle.count + ' (' + rate('count', middle)
    + ')</strong> and higher-income areas have <strong>' + higher.count + ' (' + rate('count', higher) + ')</strong>.';
  const groupRates = [lower, middle, higher].map(group => rate('count', group)).join(' / ');
  const groupCounts = [lower, middle, higher].map(group => group.count).join(' / ');
  const fridaySummary = 'Friday at 6 p.m., <strong>' + groupCounts + '</strong> branches are scheduled open in lower-, middle- and higher-income areas '
    + '(<strong>' + groupRates + '</strong> per 10,000).'
    + (higherLeads ? ' Higher-income areas lead at 6 Monday–Thursday.' : '')
    + (fortYork && reference ? ' Fort York closes at ' + clock(fortYork) + ' and the Reference Library at ' + clock(reference) : '');

  return [
    {
      id: 'boundary', label: 'Boundaries',
      headline: 'Toronto has <strong>' + physical + ' library branches</strong>.',
      evidence: 'Toronto counts Fort York in <strong>Harbourfront-CityPlace</strong>. Across the city, <strong>' + actual + ' of ' + total + '</strong> neighbourhoods have no branch inside their boundary. Readers can cross those lines.',
      short: '<strong>' + actual + ' of ' + total + '</strong> neighbourhoods have no branch inside their boundary.',
    },
    {
      id: 'population', label: 'Per resident',
      headline: 'Lower-income areas have <strong>' + lower.branches + '</strong> branches. Higher-income areas have <strong>' + higher.branches + '</strong>.',
      evidence: 'Per 10,000 residents, lower-income areas have <strong>' + lowerStock + '</strong> branches and higher-income areas have <strong>' + higherStock + '</strong>.',
      short: 'Lower-income areas have <strong>' + lower.branches + '</strong> branches, higher-income areas <strong>' + higher.branches + '</strong>. Per 10,000 residents, that’s <strong>' + lowerStock + '</strong> and <strong>' + higherStock + '</strong>.',
    },
    {
      id: 'hours', label: 'Opening hours',
      headline: fridayDoors,
      evidence: fridayComparison + ' ' + workweek,
      short: fridaySummary,
    },
  ];
}

export function renderLens(selector = '#closing-reveal') {
  const mount = document.querySelector(selector);
  if (!mount || mount.querySelector('.xray-note')) return;
  const id = mount.id || 'closing-reveal';
  let model = null;
  let subjects = closingNotes(model);
  mount.innerHTML = `
    <div class="xray-note">
      <fieldset class="xray-note__topics">
        <legend class="sr-only">Choose a headline to inspect</legend>
        ${subjects.map((item, i) => `<label><input type="radio" name="${id}-topic" value="${item.id}" ${i === 0 ? 'checked' : ''}><span>${item.label}</span></label>`).join('')}
      </fieldset>
      <div class="xray-note__stage">
        <div class="xray-note__face xray-note__headline">
          <p class="xray-note__label">The headline</p><p class="xray-note__copy"></p>
        </div>
        <div class="xray-note__face xray-note__under" aria-hidden="true" id="${id}-evidence">
          <p class="xray-note__label">Beneath the headline</p><p class="xray-note__copy"></p>
          <p class="xray-note__estimate" hidden></p>
        </div>
        <span class="xray-note__rim" aria-hidden="true"></span>
      </div>
      <div class="xray-note__all" id="${id}-all" hidden>
        <dl>${subjects.map(item => `<div><dt>${item.label}</dt><dd>${item.short}${item.id === 'boundary' ? ' <span class="xray-note__estimate" hidden></span>' : ''}</dd></div>`).join('')}</dl>
      </div>
      <div class="xray-note__actions">
        <button type="button" class="xray-note__single" aria-controls="${id}-evidence" aria-expanded="false">Show evidence</button>
        <button type="button" class="xray-note__showall" aria-controls="${id}-all" aria-expanded="false">Show all three</button>
      </div>
      <span class="sr-only xray-note__status" role="status" aria-live="polite" aria-atomic="true"></span>
    </div>`;

  const note = mount.querySelector('.xray-note');
  const topics = note.querySelector('fieldset');
  const stage = note.querySelector('.xray-note__stage');
  const headline = note.querySelector('.xray-note__headline');
  const under = note.querySelector('.xray-note__under');
  const all = note.querySelector('.xray-note__all');
  const single = note.querySelector('.xray-note__single');
  const showAll = note.querySelector('.xray-note__showall');
  const status = note.querySelector('.xray-note__status');
  const canInspect = matchMedia('(any-hover: hover) and (any-pointer: fine) and (prefers-reduced-motion: no-preference)');
  let subject = subjects[0];
  let openView = 'headline';
  let frame = 0;
  let point = null;

  function setEstimate() {
    const { guess, total } = getPrediction();
    const committed = Number.isInteger(guess) && guess >= 0 && guess <= total;
    for (const el of note.querySelectorAll('.xray-note__estimate')) {
      const show = committed && (all.contains(el) || subject.id === 'boundary');
      el.hidden = !show;
      el.textContent = show ? 'Your estimate was ' + guess + '.' : '';
    }
  }

  function stopInspecting() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    point = null;
    delete note.dataset.inspecting;
  }

  function display(view) {
    stopInspecting();
    openView = view;
    const allOpen = view === 'all';
    const singleOpen = view === 'single';
    note.dataset.view = view;
    topics.hidden = stage.hidden = single.hidden = allOpen;
    all.hidden = !allOpen;
    headline.setAttribute('aria-hidden', String(singleOpen));
    under.setAttribute('aria-hidden', String(!singleOpen));
    single.setAttribute('aria-expanded', String(singleOpen));
    single.textContent = singleOpen ? 'Hide evidence' : 'Show evidence';
    showAll.setAttribute('aria-expanded', String(allOpen));
    showAll.textContent = allOpen ? 'Reset to headlines' : 'Show all three';
  }

  function writeSubject(reset = true) {
    headline.querySelector('.xray-note__copy').innerHTML = subject.headline;
    under.querySelector('.xray-note__copy').innerHTML = subject.evidence;
    setEstimate();
    if (reset) display('headline');
  }

  function refreshNotes(nextModel = model) {
    const selectedId = subject.id;
    subjects = closingNotes(nextModel);
    model = nextModel;
    subject = subjects.find(item => item.id === selectedId);
    const entries = all.querySelectorAll('dd');
    subjects.forEach((item, i) => {
      const estimate = entries[i].querySelector('.xray-note__estimate');
      entries[i].innerHTML = item.short;
      if (estimate) entries[i].append(' ', estimate);
    });
    writeSubject(false);
  }

  function reveal(view) {
    display(view);
    if (view === 'headline') {
      status.textContent = headline.innerText;
    } else {
      status.textContent = (view === 'all' ? all : under).innerText;
      document.dispatchEvent(new CustomEvent('city:cue', { detail: { name: 'reveal' } }));
    }
  }

  topics.addEventListener('change', event => {
    const choice = subjects.find(item => item.id === event.target.value);
    if (!choice) return;
    subject = choice;
    writeSubject();
    status.textContent = headline.innerText;
  });
  single.addEventListener('click', () => reveal(openView === 'single' ? 'headline' : 'single'));
  showAll.addEventListener('click', () => reveal(openView === 'all' ? 'headline' : 'all'));

  // Keep the underprint completely covered until a deliberate mouse or pen move.
  // The keyboard/touch controls expose the same note, including at reduced motion.
  stage.addEventListener('pointermove', event => {
    if (!canInspect.matches || openView !== 'headline' || event.pointerType === 'touch') return;
    point = { x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!point) return;
      const bounds = stage.getBoundingClientRect();
      const x = point.x - bounds.left;
      const y = point.y - bounds.top;
      if (!bounds.width || x < 0 || x > bounds.width || y < 0 || y > bounds.height) return stopInspecting();
      stage.style.setProperty('--glass-x', x + 'px');
      stage.style.setProperty('--glass-y', y + 'px');
      note.dataset.inspecting = '';
    });
  });
  stage.addEventListener('pointerleave', stopInspecting);
  stage.addEventListener('pointercancel', stopInspecting);
  canInspect.addEventListener('change', stopInspecting);
  document.addEventListener('city:scene', stopInspecting);
  document.addEventListener('city:prediction', () => refreshNotes());
  writeSubject();
  import('./branchHours.js').then(({ loadBranchHours }) => loadBranchHours()).then(refreshNotes)
    .catch(() => { /* The printed notes already contain the verified snapshot. */ });
}

export { renderLens as initFinalReveal };
