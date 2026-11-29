// Act V: branches ÷ residents = branches per 10,000 residents, for three neighbourhood income groups.
// Three linked columns, each on its own zero-based scale. Readers first see only the branch counts
// (Lower leads, 35), guess the per-resident ranking, then reveal residents and rates (Higher leads).
// Hover, focus or click a row to highlight it in every column and read its numerator and denominator.
import { announce, onReset } from '../story.js';

const ORDER = ['Lower', 'Middle', 'Higher'];
const rate = d3.format('.3f');
const count = d3.format(',');
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function range(d) {
  if (d.income_above === null) return 'up to $' + count(d.income_up_to);
  if (d.income_up_to === null) return 'above $' + count(d.income_above);
  return '$' + count(d.income_above) + '–' + count(d.income_up_to);
}

function details(d) {
  return `${d.income_group} income: ${count(d.branches)} branches ÷ ${count(d.population)} residents = ${rate(d.branches_per_10k)} per 10,000. `
    + `${d.neighbourhoods} neighbourhoods, ${d.neighbourhoods_without_branch} with no branch inside. `
    + `Counting only branches open when the inventory was downloaded: ${count(d.branches_open)}, ${rate(d.branches_open_per_10k)} per 10,000.`;
}

export function renderLibraryRates(selector, data) {
  const groups = ORDER.map((name) => {
    const row = data.find((d) => d.income_group === name);
    const numbers = ['population', 'branches', 'branches_open', 'branches_per_10k', 'branches_open_per_10k'];
    if (!row || !numbers.every((key) => Number.isFinite(row[key]))) throw new Error('Missing library figures for ' + name);
    return row;
  });
  const lower = groups[0];
  const top = groups.reduce((a, b) => (b.branches_per_10k > a.branches_per_10k ? b : a));
  const gap = Math.round((top.branches_per_10k / lower.branches_per_10k - 1) * 1000) / 10;
  const summary = `${top.income_group}-income neighbourhoods have ${rate(top.branches_per_10k)} physical branches per 10,000 residents, about ${gap}% above the lower-income group’s ${rate(lower.branches_per_10k)}.`;

  const scales = {
    branches: d3.scaleLinear().domain([0, 40]),
    population: d3.scaleLinear().domain([0, 1100000]),
    rate: d3.scaleLinear().domain([0, 0.45]),
  };
  const pct = (scale, v) => `${(scale(v) * 100).toFixed(2)}%`;
  scales.branches.range([0, 1]);
  scales.population.range([0, 1]);
  scales.rate.range([0, 1]);

  const host = d3.select(selector).html('');
  const panel = host.append('div').attr('class', 'rates');

  const guess = panel.append('div').attr('class', 'guess');
  guess.append('span').attr('class', 'guess__label').attr('id', 'rates-guess').text('Which group has the most branches per resident?');
  const options = guess.append('div').attr('class', 'guess__options').attr('role', 'group').attr('aria-labelledby', 'rates-guess')
    .selectAll('button').data(groups).join('button')
    .attr('class', 'button').attr('type', 'button').attr('aria-pressed', 'false').text((d) => d.income_group);
  const revealButton = guess.append('button').attr('class', 'button button--primary').attr('type', 'button').text('Divide by residents');
  const result = guess.append('p').attr('class', 'guess__result').attr('aria-live', 'polite');

  const grid = panel.append('div').attr('class', 'rates__grid').attr('role', 'table').attr('aria-label', 'Library branches per resident by neighbourhood income group');
  const head = grid.append('div').attr('class', 'rates__row rates__row--head').attr('role', 'row');
  head.append('span').attr('role', 'columnheader').text('Income group');
  head.append('span').attr('role', 'columnheader').html('Physical branches');
  head.append('span').attr('role', 'columnheader').attr('class', 'rates__later').html('<i aria-hidden="true">÷</i> Residents');
  head.append('span').attr('role', 'columnheader').attr('class', 'rates__later').html('<i aria-hidden="true">=</i> Per 10,000 residents');

  const rows = grid.selectAll('div.rates__row--data').data(groups).join('div')
    .attr('class', 'rates__row rates__row--data').attr('role', 'row').attr('tabindex', 0)
    .attr('aria-pressed', 'false').attr('aria-label', details);
  const name = rows.append('span').attr('class', 'rates__name').attr('role', 'rowheader');
  name.append('b').text((d) => d.income_group);
  name.append('small').text((d) => `${range(d)} median income · ${d.neighbourhoods} neighbourhoods`);

  function barCell(cls, key, format, scale) {
    const cell = rows.append('span').attr('class', `rates__cell ${cls}`).attr('role', 'cell');
    const track = cell.append('span').attr('class', 'rates__track');
    track.append('span').attr('class', 'rates__bar').style('--w', (d) => pct(scale, d[key]));
    cell.append('span').attr('class', 'rates__value').text((d) => format(d[key]));
    return cell;
  }
  barCell('rates__cell--branches', 'branches', count, scales.branches);
  barCell('rates__cell--population rates__later', 'population', count, scales.population);
  const rateCells = barCell('rates__cell--rate rates__later', 'branches_per_10k', rate, scales.rate);
  rateCells.filter((d) => d === top).append('span').attr('class', 'rates__flag').text(`about ${gap}% above Lower`);

  const axes = grid.append('div').attr('class', 'rates__row rates__row--axis').attr('aria-hidden', 'true');
  axes.append('span');
  [['rates__axis', scales.branches, [0, 20, 40], count], ['rates__axis rates__later', scales.population, [0, 500000, 1000000], (v) => (v ? d3.format('~s')(v) : '0')],
    ['rates__axis rates__later', scales.rate, [0, 0.2, 0.4], (v) => (v ? d3.format('.1f')(v) : '0')]].forEach(([cls, scale, ticks, format]) => {
    const axis = axes.append('span').attr('class', cls);
    ticks.forEach((t) => axis.append('span').style('left', pct(scale, t)).text(format(t)));
  });

  const readout = panel.append('p').attr('class', 'rates__readout').attr('aria-live', 'polite');

  let revealed = false;
  let pinned = null;
  let guessed = null;

  function highlight(d) {
    rows.classed('is-active', (g) => g === d || g === pinned)
      .attr('aria-pressed', (g) => String(g === pinned));
    readout.text(d ? details(d) : revealed ? summary : 'Lower-income neighbourhoods have the most branches: 35. Guess before dividing by residents.');
  }

  function describe() {
    if (!revealed) { result.text(guessed ? `You picked ${guessed.income_group}. Now divide by residents.` : ''); return; }
    const lead = `${top.income_group} leads with ${top.branches} branches for ${count(top.population)} residents.`;
    if (!guessed) result.text(lead);
    else if (guessed === top) result.text(`You picked ${guessed.income_group}. Right: ${lead}`);
    else result.text(`You picked ${guessed.income_group}. ${lead}`);
  }

  function reveal() {
    revealed = true;
    panel.classed('is-revealed', true).classed('is-animated', !reduceMotion());
    revealButton.property('hidden', true);
    describe();
    highlight(pinned);
    announce('residents');
  }

  rows
    .on('pointerenter', (_, d) => highlight(d))
    .on('pointerleave', () => highlight(pinned))
    .on('focus', (_, d) => highlight(d))
    .on('blur', () => highlight(pinned))
    .on('click', (_, d) => { pinned = pinned === d ? null : d; highlight(pinned ?? d); })
    .on('keydown', (event, d) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); pinned = pinned === d ? null : d; highlight(pinned ?? d); }
      if (event.key === 'Escape') { pinned = null; highlight(d); }
    });
  options.on('click', (_, d) => {
    guessed = d;
    options.attr('aria-pressed', (o) => String(o === d));
    describe();
  });
  revealButton.on('click', reveal);

  onReset(() => {
    revealed = false;
    pinned = null;
    guessed = null;
    options.attr('aria-pressed', 'false');
    panel.classed('is-revealed', false);
    revealButton.property('hidden', false);
    describe();
    highlight(null);
  });

  describe();
  highlight(null);
}
