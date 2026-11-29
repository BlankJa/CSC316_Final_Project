import { getPrediction } from '../prediction.js';

// The three closing notes use the same figures as the budget, branch-rate and
// neighbourhood exports. Each printed headline and its underprint share a face.
const subjects = [
  {
    id: 'boundary', label: 'Boundaries',
    headline: 'Toronto has <strong>100 library branches</strong>.',
    evidence: '<strong>69 of 158</strong> neighbourhoods have no branch inside their boundary. Residents can cross that line.',
    short: '<strong>69 of 158</strong> neighbourhoods have no branch inside.'
  },
  {
    id: 'budget', label: 'Gross / net',
    headline: 'In 2025, Children’s Services had a gross budget of <strong>$1,672.5M</strong>. Toronto Public Library had <strong>$268.9M</strong>.',
    evidence: 'After expected revenue, the order reverses. Children’s Services needs <strong>$94.8M</strong> net and Toronto Public Library <strong>$247.1M</strong>.',
    short: 'After revenue, Toronto Public Library (<strong>$247.1M</strong>) exceeds Children’s Services (<strong>$94.8M</strong>).'
  },
  {
    id: 'population', label: 'Per resident',
    headline: 'There are <strong>35</strong> branches in lower-income areas, <strong>31</strong> in middle-income areas and <strong>34</strong> in higher-income areas.',
    evidence: 'Per 10,000 residents, lower-income areas have <strong>0.344</strong> branches, middle areas <strong>0.334</strong> and higher areas <strong>0.417</strong>. The higher rate is 21% above the lower.',
    short: 'Per 10,000 residents, branch rates are <strong>0.344</strong> (lower income), <strong>0.334</strong> (middle), <strong>0.417</strong> (higher).'
  }
];

export function renderLens(selector = '#closing-reveal') {
  const mount = document.querySelector(selector);
  if (!mount || mount.querySelector('.xray-note')) return;
  const id = mount.id || 'closing-reveal';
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
        <button type="button" class="xray-note__showall" aria-controls="${id}-all" aria-expanded="false">Reveal all three</button>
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
    showAll.textContent = allOpen ? 'Return to headlines' : 'Reveal all three';
  }

  function writeSubject() {
    headline.querySelector('.xray-note__copy').innerHTML = subject.headline;
    under.querySelector('.xray-note__copy').innerHTML = subject.evidence;
    setEstimate();
    display('headline');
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
  document.addEventListener('city:prediction', setEstimate);
  writeSubject();
}

export { renderLens as initFinalReveal };
