// Act II: 158 schematic dots, one per neighbourhood. The reader sets an estimate, which tints
// that many dots, then reveals the 69 neighbourhoods with no physical branch inside (hollow).
// The dots are not a map and dot order is arbitrary: no dot stands for a real neighbourhood.
import { announce, onReset } from '../story.js';

const CELL_TARGET = 40;
const CELL_MAX = 42;
const MIN_COLUMNS = 12;
const MAX_COLUMNS = 18;
const SPREAD_MS = 1600;
const FADE_MS = 320;

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function renderHook(selector, data) {
  const { neighbourhoods: total, without_branch: without, branches } = data;
  if (!(total > 0) || !(without >= 0) || without > total || !(branches > 0)) {
    throw new Error('hook_summary.json has missing or inconsistent values');
  }
  const withBranch = total - without;
  const percent = (count) => `${((count / total) * 100).toFixed(1)}%`;

  const root = d3.select(selector).html('').append('div').attr('class', 'hook');

  // Estimate controls
  const guess = root.append('div').attr('class', 'guess');
  const estimate = guess.append('div').attr('class', 'hook__estimate');
  estimate.append('label').attr('for', 'hook-estimate').text('Your estimate');
  const slider = estimate.append('input')
    .attr('id', 'hook-estimate').attr('class', 'hook__slider').attr('type', 'range')
    .attr('min', 0).attr('max', total).attr('step', 1).property('value', Math.round(total / 2));
  const output = estimate.append('output').attr('for', 'hook-estimate');
  const revealButton = guess.append('button').attr('class', 'button button--primary').attr('type', 'button')
    .text('Reveal the count');
  const replayButton = guess.append('button').attr('class', 'button').attr('type', 'button')
    .text('Replay').property('hidden', true);
  const result = guess.append('p').attr('class', 'guess__result').attr('aria-live', 'polite');

  const body = root.append('div').attr('class', 'hook__body');
  const gridColumn = body.append('div').attr('class', 'hook__grid');
  const svg = gridColumn.append('svg')
    .attr('role', 'img')
    .attr('aria-label', `Schematic of ${total} dots, one per neighbourhood. After the reveal, ${withBranch} are filled and ${without} are hollow: ${percent(without)} of neighbourhoods have no branch inside their boundaries.`);

  const answer = body.append('div').attr('class', 'hook__answer');
  const num = answer.append('p').attr('class', 'hook__num');
  const numValue = num.append('span');
  num.append('small').text(` / ${total}`);
  const answerLabel = answer.append('p').attr('class', 'hook__answer-label');
  const legend = answer.append('p').attr('class', 'hook__legend');
  legend.append('span').html(`<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" style="fill:var(--lake);stroke:var(--lake);stroke-width:1.5"/></svg>${withBranch} with a branch inside`);
  legend.append('span').html(`<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" style="fill:none;stroke:var(--amber-ink);stroke-width:1.5"/></svg>${without} with no branch inside`);
  legend.append('span').html(`<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="6" style="fill:var(--amber-tint);stroke:var(--lake);stroke-width:1.5"/></svg>Your estimate, before the reveal`);
  answer.append('p').attr('class', 'hook__order')
    .text('Each dot is one neighbourhood, not drawn to location. Dot order is arbitrary.');

  const dots = svg.selectAll('circle').data(d3.range(total)).join('circle').style('stroke-width', 1.5);

  // D3 cannot interpolate var(), so transitions use the resolved colours.
  const css = getComputedStyle(document.documentElement);
  const colour = (name) => css.getPropertyValue(name).trim();
  const lake = colour('--lake');
  const amberInk = colour('--amber-ink');
  const amberTint = colour('--amber-tint');

  let revealed = false;

  function layout() {
    const width = gridColumn.node().clientWidth;
    if (!width) return;
    const columns = Math.max(MIN_COLUMNS, Math.min(MAX_COLUMNS, Math.floor(width / CELL_TARGET)));
    const cell = Math.min(CELL_MAX, width / columns);
    const rows = Math.ceil(total / columns);
    svg.attr('width', columns * cell).attr('height', rows * cell);
    dots
      .attr('cx', (d) => (d % columns) * cell + cell / 2)
      .attr('cy', (d) => Math.floor(d / columns) * cell + cell / 2)
      .attr('r', cell * 0.34);
  }

  const estimateValue = () => Number(slider.property('value'));
  const isEstimated = (d) => d >= total - estimateValue();

  function showEstimate() {
    const value = estimateValue();
    output.text(value);
    if (revealed) return;
    dots.interrupt()
      .style('fill', (d) => (isEstimated(d) ? amberTint : lake))
      .style('fill-opacity', 1)
      .style('stroke', lake);
  }

  function setCount(count) {
    numValue.text(count);
  }

  function describe() {
    const value = estimateValue();
    const gap = value - without;
    const offBy = gap === 0 ? 'exactly right' : `${Math.abs(gap)} too ${gap > 0 ? 'high' : 'low'}`;
    answerLabel.text(`neighbourhoods, ${percent(without)}, have no physical library branch inside their boundaries.`);
    result.text(`You estimated ${value}: ${offBy}. The 100 branches sit inside ${withBranch} neighbourhoods.`);
  }

  function reveal() {
    revealed = true;
    revealButton.property('hidden', true);
    replayButton.property('hidden', false);
    slider.property('disabled', true);
    describe();
    announce('count');

    const hollow = dots.filter((d) => d >= withBranch);
    dots.filter((d) => d < withBranch).interrupt().style('fill', lake).style('fill-opacity', 1).style('stroke', lake);
    if (reduceMotion()) {
      hollow.interrupt().style('fill-opacity', 0).style('stroke', amberInk);
      setCount(without);
      return;
    }
    const steps = Math.max(1, without - 1);
    hollow.interrupt().style('fill', lake).style('fill-opacity', 1).style('stroke', lake)
      .transition()
      .delay((d) => ((d - withBranch) / steps) * SPREAD_MS)
      .duration(FADE_MS)
      .style('fill-opacity', 0)
      .style('stroke', amberInk);
    num.interrupt().transition().duration(SPREAD_MS + FADE_MS).ease(d3.easeCubicOut)
      .tween('count', () => (t) => setCount(Math.round(t * without)));
  }

  function resetHook() {
    revealed = false;
    revealButton.property('hidden', false);
    replayButton.property('hidden', true);
    slider.property('disabled', false).property('value', Math.round(total / 2));
    numValue.text('?');
    answerLabel.text('neighbourhoods have no physical branch inside. Set your estimate, then reveal.');
    result.text('');
    showEstimate();
  }

  slider.on('input', showEstimate);
  revealButton.on('click', reveal);
  replayButton.on('click', () => { revealed = false; showEstimate(); reveal(); });
  onReset(resetHook);

  layout();
  new ResizeObserver(layout).observe(gridColumn.node());
  resetHook();
}
