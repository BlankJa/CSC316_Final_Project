// The marks represent counts. Their positions do not identify individual neighbourhoods.
const hookObservers = new WeakMap();

export function renderHook(selector, data, options = {}) {
  const { neighbourhoods: total, without_branch: without, branches } = data;
  if (!Number.isInteger(total) || total <= 0 || !Number.isInteger(without)
      || without < 0 || without > total || !Number.isInteger(branches) || branches < 0) {
    throw new Error('Invalid neighbourhood summary');
  }

  const host = d3.select(selector);
  hookObservers.get(host.node())?.disconnect();
  host.selectAll('*').remove();
  const panel = host.append('div').attr('class', 'cx-dots');
  const withBranch = total - without;
  const percentage = d3.format('.1%')(without / total);
  const uid = (host.attr('id') || 'coverage') + '-estimate';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let estimate = null;
  let revealed = false;

  const controls = panel.append('div').attr('class', 'cx-dots__controls');
  const valueLabel = controls.append('label').attr('class', 'cx-dots__kicker').attr('for', uid);
  const value = controls.append('div').attr('class', 'cx-dots__value').attr('aria-hidden', 'true');
  const numerator = value.append('span');
  value.append('span').attr('class', 'cx-dots__denominator').text('/ ' + total);
  const prompt = controls.append('p').attr('class', 'cx-dots__prompt');
  const sliderBox = controls.append('div').attr('class', 'cx-dots__slider');
  const slider = sliderBox.append('input').attr('id', uid).attr('type', 'range')
    .attr('min', 0).attr('max', total).attr('step', 1);
  const ends = sliderBox.append('div').attr('class', 'cx-dots__ends').attr('aria-hidden', 'true');
  ends.append('span').text('0');
  ends.append('span').text(total);
  const actions = controls.append('div').attr('class', 'cx-dots__actions');
  const reveal = actions.append('button').attr('type', 'button').attr('class', 'cx-reveal-button');
  const replay = actions.append('button').attr('type', 'button').attr('class', 'cx-reveal-link')
    .text('Replay reveal');
  const feedback = controls.append('p').attr('class', 'cx-dots__feedback').attr('role', 'status');

  const plot = panel.append('div').attr('class', 'cx-dots__plot');
  const field = plot.append('div').attr('class', 'cx-dots__field');
  const svg = field.append('svg').attr('role', 'img');
  const dots = svg.selectAll('circle').data(d3.range(total)).join('circle');
  const legend = plot.append('div').attr('class', 'cx-dots__legend');
  const solidLabel = legend.append('span').attr('class', 'cx-dots__solid');
  const hollowLabel = legend.append('span').attr('class', 'cx-dots__hollow');
  plot.append('p').attr('class', 'cx-dots__caption')
    .text('Each dot stands for one neighbourhood. Position in the grid is schematic.');

  function drawGrid() {
    const width = Math.max(1, field.node().getBoundingClientRect().width);
    const columns = width < 405 ? 16 : 20;
    const rows = Math.ceil(total / columns);
    const unit = 22;
    svg.attr('viewBox', '0 0 ' + columns * unit + ' ' + rows * unit);
    dots.attr('cx', d => (d % columns + 0.5) * unit)
      .attr('cy', d => (Math.floor(d / columns) + 0.5) * unit)
      .attr('r', 6.6);
  }

  function showDots(hollow, animate = false) {
    const threshold = total - hollow;
    dots.interrupt();
    if (animate && !reduceMotion.matches && hollow > 0) {
      dots.attr('fill-opacity', 1);
      const removed = dots.filter(d => d >= threshold);
      removed.transition().delay(d => 60 + (d - threshold) * 480 / hollow)
        .duration(190).attr('fill-opacity', 0);
    } else {
      dots.attr('fill-opacity', d => d < threshold ? 1 : 0);
    }
  }

  function announceGuess() {
    if (estimate !== null) {
      document.dispatchEvent(new CustomEvent('city:guess', { detail: { value: estimate } }));
    }
  }

  function cue(name) {
    document.dispatchEvent(new CustomEvent('city:cue', { detail: { name } }));
  }

  function recordEstimate() {
    estimate = Number(slider.property('value'));
    numerator.text(estimate);
    showDots(estimate);
    svg.attr('aria-label', 'Your estimate: ' + estimate + ' of ' + total + ' neighbourhoods without a branch inside.');
    slider.style('--cx-progress', 100 * estimate / total + '%');
    slider.attr('aria-valuetext', estimate + ' neighbourhoods without a branch inside');
    solidLabel.text('Branch inside');
    hollowLabel.property('hidden', false).text('Your estimate without');
    announceGuess();
  }

  function reset() {
    revealed = false;
    valueLabel.attr('for', uid).text('Your estimate');
    const start = estimate ?? Math.round(total / 2);
    slider.property('value', start).property('disabled', false)
      .attr('aria-valuetext', start + ' neighbourhoods without a branch inside')
      .style('--cx-progress', 100 * start / total + '%');
    sliderBox.property('hidden', false);
    panel.classed('cx-dots--revealed', false);
    prompt.text('How many Toronto neighbourhoods have no library branch inside their borders?');
    reveal.text('Reveal the count');
    replay.property('hidden', true);
    feedback.text('');
    if (estimate === null) {
      numerator.text('—');
      showDots(0);
      svg.attr('aria-label', total + ' dots, one for each Toronto neighbourhood.');
      solidLabel.text('One neighbourhood');
      hollowLabel.property('hidden', true);
    } else {
      recordEstimate();
    }
  }

  function showAnswer() {
    revealed = true;
    announceGuess();
    cue('reveal');
    panel.classed('cx-dots--revealed', true);
    valueLabel.attr('for', null).text('Inside the boundary');
    numerator.text(without);
    prompt.text(percentage + ' of Toronto neighbourhoods have no physical library branch within their boundaries.');
    sliderBox.property('hidden', true);
    slider.property('disabled', true);
    reveal.text('Estimate again');
    replay.property('hidden', reduceMotion.matches);
    feedback.text(estimate === null
      ? branches + ' physical branches appear in the inventory.'
      : 'Your estimate was ' + estimate + '. The recorded count is ' + without + '.');
    solidLabel.text(withBranch + ' with a branch');
    hollowLabel.property('hidden', false).text(without + ' without');
    svg.attr('aria-label', withBranch + ' solid dots show neighbourhoods with a branch inside. '
      + without + ' hollow dots show neighbourhoods without one.');
    showDots(without, true);
  }

  slider.on('input', recordEstimate).on('change', () => cue('mark'));
  reveal.on('click', () => {
    if (revealed) {
      reset();
      slider.node().focus({ preventScroll: true });
    } else {
      showAnswer();
    }
  });
  replay.on('click', () => { cue('reveal'); showDots(without, true); });
  reset();
  drawGrid();
  const observer = new ResizeObserver(drawGrid);
  observer.observe(field.node());
  hookObservers.set(host.node(), observer);
}
