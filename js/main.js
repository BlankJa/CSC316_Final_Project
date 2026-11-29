// Page wiring: loads each chart, runs the opening scene, the door guess, the bookmark,
// the progress nav and the return to the door.

import { renderError } from './utils/placeholder.js';
import { getGuess, setGuess, resetStory, announce } from './story.js';

// To connect a chart's data, set its dataPath. CSV and JSON are detected from the extension.
const CHARTS = [
  { selector: '#hook-chart', module: './charts/hook.js', exportName: 'renderHook', dataPath: 'data/hook_summary.json' },
  { selector: '#treemap-chart', module: './charts/treemap.js', exportName: 'renderTreemap', dataPath: 'data/operating_budget_2025.csv' },
  { selector: '#grossnet-chart', module: './charts/grossNet.js', exportName: 'renderGrossNet', dataPath: 'data/operating_budget_2025.csv' },
  { selector: '#library-chart', module: './charts/libraryRates.js', exportName: 'renderLibraryRates', dataPath: 'data/library_rates.csv' },
  { selector: '#lens-chart', module: './charts/lens.js', exportName: 'renderLens', dataPath: null },
];

const HOME = 'Harbourfront–CityPlace';
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function loadData(path) {
  if (!path) return Promise.resolve(null);
  return path.endsWith('.csv') ? d3.csv(path, d3.autoType) : d3.json(path);
}

// Each chart loads on its own, so a bug in one file cannot break the others.
async function loadChart({ selector, module, exportName, dataPath, options = {} }) {
  try {
    const [chart, data] = await Promise.all([import(module), loadData(dataPath)]);
    await chart[exportName](selector, data, options);
  } catch (error) {
    console.error(`Could not render ${selector}:`, error);
    renderError(selector, window.d3 ? dataPath : null);
  }
}

/* Opening: the title rises out of the lake, then a lit window opens onto the branch. */
function setUpOpening() {
  const { gsap, ScrollTrigger } = window;
  if (!gsap || !ScrollTrigger || reduceMotion) return;
  gsap.registerPlugin(ScrollTrigger);
  document.documentElement.classList.add('has-motion');

  const scene = document.querySelector('.scene--opening');
  const branch = scene.querySelector('.scene__photo--branch');
  // The title starts below the waterline, out of sight, and rises as the reader scrolls.
  gsap.set('.opening__title h1', { yPercent: 40, autoAlpha: 0 });
  gsap.set('.opening__byline', { autoAlpha: 0 });
  gsap.set(branch, { filter: 'brightness(0.35)' });

  const timeline = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: scene, start: 'top top', end: () => `+=${window.innerHeight * 1.7}`, scrub: 0.6, invalidateOnRefresh: true },
  });
  timeline
    .to('.opening__title h1', { yPercent: 0, autoAlpha: 1, duration: 0.24, ease: 'power2.out' }, 0)
    .to('.opening__byline', { autoAlpha: 1, duration: 0.08 }, 0.18)
    .to('.scroll-cue', { autoAlpha: 0, duration: 0.08 }, 0.05)
    .to(['.opening__question', '.opening__title', '.scene__credit--skyline'], { autoAlpha: 0, duration: 0.1 }, 0.3)
    .to(branch, { opacity: 1, duration: 0.05 }, 0.38)
    .to(branch, { clipPath: 'inset(0% 0% 0% 0%)', filter: 'brightness(1)', duration: 0.42, ease: 'power2.inOut' }, 0.42)
    .to('.scene__photo--skyline', { scale: 1.35, transformOrigin: '52% 58%', duration: 0.42, ease: 'power2.in' }, 0.42)
    .to(scene.querySelector('.scene__media'), { '--veil': 0, duration: 0.3 }, 0.54)
    .to({}, { duration: 0.16 });

  // The door section overlaps the opening's last frame, so the pinned photo stays put
  // while the door panel rises over it. Sizes follow the door's real height.
  const door = document.getElementById('act-door');
  const fitDoor = () => {
    const height = door.offsetHeight;
    door.style.marginTop = `-${height}px`;
    scene.style.height = `calc(200vh + ${height}px)`;
    ScrollTrigger.refresh();
  };
  fitDoor();
  new ResizeObserver(fitDoor).observe(door);

  gsap.from('.door-panel', {
    y: 48,
    autoAlpha: 0,
    duration: 0.9,
    ease: 'expo.out',
    scrollTrigger: { trigger: '#act-door', start: 'top 40%' },
  });
}

/* The door: the reader's first guess goes onto the bookmark. */
function setUpDoor() {
  const options = [...document.querySelectorAll('.choice__option')];
  const after = document.getElementById('door-after');
  options.forEach((button) => {
    button.addEventListener('click', () => {
      options.forEach((o) => o.setAttribute('aria-pressed', String(o === button)));
      setGuess(button.value);
      after.textContent = 'We’ll come back to this door.';
    });
  });
  document.addEventListener('story:reset', () => {
    options.forEach((o) => o.setAttribute('aria-pressed', 'false'));
    after.textContent = '';
  });
}

/* The bookmark collects the guess and each answer. A new note flashes the tab and updates
   its count; the list opens only when the reader asks, so it never covers a chart. */
function setUpBookmark() {
  const bookmark = document.getElementById('bookmark');
  const tab = bookmark.querySelector('.bookmark__tab');
  const notes = document.getElementById('bookmark-notes');
  const countLabel = document.getElementById('bookmark-count');
  const guessSlot = notes.querySelector('[data-slot="guess"]');

  const setOpen = (open) => {
    notes.hidden = !open;
    tab.setAttribute('aria-expanded', String(open));
  };
  const refreshCount = () => {
    const shown = notes.querySelectorAll('li:not([hidden])').length;
    countLabel.textContent = `${shown} ${shown === 1 ? 'note' : 'notes'}`;
  };
  const peek = (item) => {
    for (const el of [item, tab]) {
      el.classList.remove('is-new');
      void el.offsetWidth;
      el.classList.add('is-new');
    }
  };

  tab.addEventListener('click', () => setOpen(notes.hidden));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !notes.hidden) { setOpen(false); tab.focus(); }
  });

  document.addEventListener('story:guess', (event) => {
    guessSlot.textContent = event.detail.value;
    peek(guessSlot.closest('li'));
  });
  document.addEventListener('story:note', (event) => {
    const item = notes.querySelector(`[data-note="${event.detail.note}"]`);
    if (!item) return;
    item.hidden = false;
    refreshCount();
    peek(item);
  });
  document.addEventListener('story:reset', () => {
    guessSlot.textContent = 'Not chosen';
    notes.querySelectorAll('li[data-note]:not([data-note="guess"])').forEach((li) => { li.hidden = true; });
    setOpen(false);
    refreshCount();
    bookmark.hidden = true;
  });

  // The bookmark appears once the reader has left the door, and steps aside for the footer.
  const firstChart = document.getElementById('act-count');
  const footer = document.querySelector('.site-footer');
  let footerVisible = false;
  const showWhenReading = () => {
    bookmark.hidden = footerVisible || firstChart.getBoundingClientRect().top >= window.innerHeight;
    if (bookmark.hidden) setOpen(false);
  };
  new IntersectionObserver(([entry]) => {
    footerVisible = entry.isIntersecting;
    showWhenReading();
  }).observe(footer);
  new IntersectionObserver(showWhenReading).observe(firstChart);

  // Reading the receipt act is enough to note the library's share.
  new IntersectionObserver(([entry], observer) => {
    if (!entry.isIntersecting) return;
    announce('receipt');
    observer.disconnect();
  }, { threshold: 0.35 }).observe(document.getElementById('treemap-chart'));
}

/* Back at the door: the bookmark turns over to show the city's record. */
function setUpReturn() {
  const button = document.querySelector('.flip-button');
  const record = document.getElementById('record');
  const guessLine = document.getElementById('record-guess');

  button.addEventListener('click', () => {
    const guess = getGuess();
    if (!guess) guessLine.textContent = 'You kept reading without a guess at the start.';
    else if (guess === HOME) guessLine.textContent = `You guessed ${guess}. It matches the city’s record.`;
    else guessLine.textContent = `You guessed ${guess}, the name on the door. The record counts it one boundary over.`;
    record.hidden = false;
    record.classList.add('is-turning');
    button.setAttribute('aria-expanded', 'true');
    record.setAttribute('tabindex', '-1');
    record.focus({ preventScroll: true });
    announce('return');
  });
  document.addEventListener('story:reset', () => {
    record.hidden = true;
    record.classList.remove('is-turning');
    button.setAttribute('aria-expanded', 'false');
    guessLine.textContent = '';
  });
}

function setUpProgressNav() {
  const links = [...document.querySelectorAll('.progress__list a')];
  const currentLabel = document.querySelector('.progress__current');
  const sections = [...document.querySelectorAll('[data-stage]')];
  const opening = document.querySelector('[data-stage-none]');
  const root = document.documentElement;

  function setCurrent(sectionId, stageName) {
    const currentIndex = links.findIndex((link) => link.dataset.target === sectionId);
    links.forEach((link, index) => {
      link.classList.toggle('is-past', currentIndex > -1 && index < currentIndex);
      if (index === currentIndex) link.setAttribute('aria-current', 'step');
      else link.removeAttribute('aria-current');
    });
    currentLabel.textContent = stageName;
  }

  // A thin band at mid-screen decides which section is current.
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      if (entry.target === opening) setCurrent(null, '');
      else setCurrent(entry.target.id, entry.target.dataset.stage);
    });
  }, { rootMargin: '-45% 0px -54% 0px' });
  [opening, ...sections].forEach((el) => observer.observe(el));

  let frame = null;
  function onScroll() {
    frame = null;
    const max = root.scrollHeight - window.innerHeight;
    root.style.setProperty('--read', max > 0 ? (window.scrollY / max).toFixed(4) : 0);
    root.classList.toggle('is-past-cover', opening.getBoundingClientRect().bottom < window.innerHeight * 0.5);
  }
  window.addEventListener('scroll', () => { if (frame === null) frame = requestAnimationFrame(onScroll); }, { passive: true });
  onScroll();
}

function setUpRestart() {
  document.getElementById('restart').addEventListener('click', () => {
    resetStory();
    document.querySelectorAll('.check input').forEach((input) => { input.checked = false; });
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    document.querySelector('.progress__mark').focus({ preventScroll: true });
  });
}

setUpOpening();
setUpDoor();
setUpBookmark();
setUpReturn();
setUpProgressNav();
setUpRestart();
CHARTS.forEach(loadChart);
