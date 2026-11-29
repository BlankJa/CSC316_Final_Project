// All 158 neighbourhoods are retained in the October 2026 physical branch
// inventory, including areas with zero recorded branches inside their boundary.
let total = 158;
let actual = 69;
let guess = null;
let revealed = false;
let initialized = false;

export function getPrediction() {
  return { guess, revealed, actual, total };
}

function announce() {
  document.dispatchEvent(new CustomEvent('city:prediction', { detail: getPrediction() }));
}

export function initPrediction() {
  const host = document.getElementById('boundary-prediction');
  if (!host || initialized) return;
  initialized = true;
  host.innerHTML = `
    <form class="prediction-form">
      <div class="prediction-entry">
        <label for="boundary-number">Your estimate</label>
        <div class="prediction-measure"><input id="boundary-number" name="estimate" type="number" inputmode="numeric" min="0" step="1" placeholder="—" required aria-describedby="prediction-error"><span aria-hidden="true"> / <span data-total></span></span></div>
      </div>
      <input class="prediction-range" type="range" min="0" step="1" aria-label="Estimate the number of neighbourhoods with no branch inside their boundary">
      <p id="prediction-error" class="prediction-error" hidden></p>
      <div class="prediction-actions"><button type="submit" class="prediction-commit" disabled>Check my estimate <span aria-hidden="true">↗</span></button><button type="button" class="prediction-link" data-skip>Just reveal</button></div>
    </form>
    <div class="prediction-result" hidden>
      <p class="prediction-outcome" role="heading" aria-level="3" aria-describedby="prediction-compare" tabindex="-1"></p>
      <p class="prediction-compare" id="prediction-compare"></p>
      <div class="prediction-actions"><button type="button" class="prediction-link" data-again>Estimate again</button><button type="button" class="prediction-link" data-replay>Replay reveal</button></div>
    </div>
    <figure class="prediction-figure">
      <div class="prediction-units" role="img"></div>
      <figcaption class="prediction-legend"><span data-filled></span><span data-hollow hidden></span></figcaption>
    </figure>`;

  const form = host.querySelector('form');
  const number = form.elements.estimate;
  const range = form.querySelector('[type="range"]');
  const submit = form.querySelector('[type="submit"]');
  const error = form.querySelector('.prediction-error');
  const result = host.querySelector('.prediction-result');
  const outcome = host.querySelector('.prediction-outcome');
  const comparison = host.querySelector('.prediction-compare');
  const units = host.querySelector('.prediction-units');
  const filled = host.querySelector('[data-filled]');
  const hollow = host.querySelector('[data-hollow]');
  const again = host.querySelector('[data-again]');
  const replay = host.querySelector('[data-replay]');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let draft = null;
  let frame = 0;

  function markHollows(count, destination) {
    const first = total - destination;
    for (let i = 0; i < units.children.length; i++) {
      const open = i >= first && i < first + count;
      if (units.children[i].classList.contains('outside') !== open) {
        units.children[i].classList.toggle('outside', open);
      }
    }
  }

  function cancelWave() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function showDraft() {
    const value = number.valueAsNumber;
    const valid = Number.isInteger(value) && value >= 0 && value <= total;
    draft = valid ? value : null;
    submit.disabled = !valid;
    const invalid = !valid && (number.value !== '' || number.validity.badInput);
    number.setAttribute('aria-invalid', String(invalid));
    error.hidden = !invalid;
    error.textContent = invalid ? `Enter a whole number from 0 to ${total}.` : '';
    range.value = valid ? String(value) : String(Math.round(total / 2));
    range.setAttribute('aria-valuetext', valid
      ? `${value} of ${total} neighbourhoods`
      : 'Estimate not set. Use the arrow keys to choose a number.');
    range.style.setProperty('--estimate-progress', valid ? (100 * value / total) + '%' : '0%');
    if (!revealed) {
      markHollows(valid ? value : 0, valid ? value : 0);
      filled.textContent = valid ? 'Branch inside' : 'One neighbourhood';
      hollow.textContent = 'Your estimate without';
      hollow.hidden = !valid;
      units.setAttribute('aria-label', valid
        ? `Your estimate is ${value} hollow marks out of ${total}. The grid is schematic.`
        : `${total} filled marks, one per neighbourhood. The grid is schematic.`);
    }
  }

  function drawResult(animate = false) {
    cancelWave();
    const percent = (100 * actual / total).toFixed(1);
    const description = `${actual} of ${total} neighbourhoods (${percent}%) have no physical branch inside their boundaries.`;
    const headline = document.createElement('strong'), caption = document.createElement('span');
    const counter = document.createElement('span');
    headline.append(counter, ` of ${total}`);
    headline.setAttribute('aria-hidden', 'true');
    caption.setAttribute('aria-hidden', 'true');
    caption.textContent = ` neighbourhoods (${percent}%) have no physical branch inside their boundaries.`;
    outcome.setAttribute('aria-label', description);
    outcome.replaceChildren(headline, caption);
    const difference = guess === null ? 0 : Math.abs(guess - actual);
    comparison.textContent = guess === null ? 'A nearby branch may sit across the line.'
      : difference === 0 ? `You estimated ${guess}, exactly the recorded count.`
      : `You estimated ${guess}, which is ${difference} ${difference === 1 ? 'neighbourhood' : 'neighbourhoods'} ${guess < actual ? 'below' : 'above'} the recorded count.`;
    filled.textContent = `${total - actual} with a branch`;
    hollow.textContent = `${actual} without`;
    hollow.hidden = false;
    replay.hidden = motion.matches;
    units.setAttribute('aria-label', `One mark per neighbourhood. ${total - actual} filled with a branch inside, ${actual} hollow without one. Positions are schematic.`);
    if (!animate || motion.matches || actual === 0) {
      counter.textContent = String(actual);
      markHollows(actual, actual);
      return;
    }
    const start = performance.now();
    let lastCount = 0;
    counter.textContent = '0';
    markHollows(0, actual);
    function wave(now) {
      const t = Math.max(0, Math.min(1, (now - start - 480) / 1750));
      const count = Math.round(actual * t);
      if (lastCount !== count) {
        counter.textContent = String(count);
        markHollows(count, actual);
        lastCount = count;
      }
      frame = t < 1 ? requestAnimationFrame(wave) : 0;
    }
    frame = requestAnimationFrame(wave);
  }

  function showAnswer(submitted) {
    if (revealed) return;
    guess = submitted;
    revealed = true;
    drawResult(true);
    form.hidden = true;
    result.hidden = false;
    outcome.focus({ preventScroll: true });
    announce();
    document.dispatchEvent(new CustomEvent('city:cue', { detail: { name: 'reveal' } }));
  }

  function retry() {
    cancelWave();
    guess = null;
    revealed = false;
    number.value = '';
    showDraft();
    outcome.replaceChildren();
    comparison.replaceChildren();
    outcome.removeAttribute('aria-label');
    result.hidden = true;
    form.hidden = false;
    range.focus({ preventScroll: true });
    announce();
  }

  function limits() {
    number.max = range.max = String(total);
    form.querySelector('[data-total]').textContent = String(total);
    if (units.children.length !== total) {
      const dots = document.createDocumentFragment();
      for (let i = 0; i < total; i++) dots.append(document.createElement('i'));
      units.replaceChildren(dots);
    }
    showDraft();
  }

  number.addEventListener('input', showDraft);
  const fromRange = () => {
    number.value = range.value;
    showDraft();
  };
  range.addEventListener('input', fromRange);
  range.addEventListener('change', fromRange);
  // Re-selecting the untouched middle position is an intentional estimate too.
  range.addEventListener('click', fromRange);
  form.addEventListener('submit', event => {
    event.preventDefault();
    showDraft();
    if (draft !== null) showAnswer(draft);
  });
  form.querySelector('[data-skip]').addEventListener('click', () => showAnswer(null));
  again.addEventListener('click', retry);
  replay.addEventListener('click', () => {
    if (!revealed) return;
    drawResult(true);
    document.dispatchEvent(new CustomEvent('city:cue', { detail: { name: 'reveal' } }));
  });
  motion.addEventListener('change', () => {
    if (revealed) drawResult();
  });
  limits();

  async function loadCounts() {
    try {
      const url = new URL('../data/hook_summary.json', import.meta.url);
      const response = await fetch(url);
      if (!response.ok) return;
      const counts = await response.json();
      const all = counts.neighbourhoods, empty = counts.without_branch;
      if (!Number.isSafeInteger(all) || all <= 0 || !Number.isSafeInteger(empty) ||
          empty < 0 || empty > all || (all === total && empty === actual)) return;
      total = all;
      actual = empty;
      limits();
      if (revealed) {
        if (guess !== null && guess > total) {
          // An updated geography invalidates an estimate outside the new range.
          guess = null;
        }
        drawResult();
      }
      announce();
    } catch { /* The known project snapshot remains available offline. */ }
  }
  loadCounts();
}
