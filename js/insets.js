// The in-scene charts and the detail views use the same records and encodings.
import { budgetShortName, budgetTiles } from './charts/treemap.js';
import { libraryGroups } from './charts/libraryRates.js';

function openButton(chart, text, onExplore) {
  const button = chart.append('button').attr('class', 'inset-explore').attr('type', 'button');
  button.append('span').text(text);
  button.append('span').attr('aria-hidden', 'true').text('↗');
  button.on('click', onExplore);
}

function insetServiceName(service, width) {
  if (service === 'Toronto Employment and Social Services' && width < 116) return 'Jobs & aid';
  if (service === 'Parks, Recreation and Forestry' && width < 99) return 'Parks';
  if (service === 'Toronto Public Library' && width < 60) return 'TPL';
  return budgetShortName(service);
}

export function renderBudgetInset(container, rows, onExplore) {
  const host = d3.select(container);
  host.selectAll('*').remove();
  const chart = host.append('div').attr('class', 'chart-inset budget-inset');
  const header = chart.append('p').attr('class', 'inset-caption');
  header.append('span').text('Gross operating budget');
  header.append('span').attr('class', 'inset-year').text('2025 · CAD per $100');
  const group = chart.append('div').attr('class', 'inset-tiles')
    .attr('role', 'group').attr('aria-label', '2025 approved gross operating budget for eight Toronto services');
  const money = d3.format('$.2f');
  const total = d3.sum(rows, row => +row.gross_millions);
  const foot = chart.append('div').attr('class', 'budget-inset-foot');
  const notes = foot.append('p').attr('class', 'inset-note');
  const library = rows.find(row => row.service === 'Toronto Public Library');
  const defaultNote = library ? 'Toronto Public Library · ' + money(100 * library.gross_millions / total) : '';
  notes.text(defaultNote);
  const share = row => money(100 * row.gross_millions / total);
  const ranks = new Map(rows.slice().sort((a, b) => b.gross_millions - a.gross_millions)
    .map((row, index) => [row.service, index + 1]));
  let lastOpened;

  function markReceipt() {
    group.selectAll('button')
      .classed('is-last-receipt', tile => tile.data.service === lastOpened)
      .attr('aria-description', tile => tile.data.service === lastOpened ? 'Last opened receipt.' : null);
  }

  function draw() {
    const { clientWidth: width, clientHeight: height } = group.node();
    if (!width || !height) return;
    const tiles = budgetTiles(rows, width, height, true);
    const buttons = group.selectAll('button').data(tiles, leaf => leaf.data.service).join('button')
      .attr('class', 'inset-tile').attr('type', 'button')
      .attr('data-rank', leaf => ranks.get(leaf.data.service))
      .attr('aria-haspopup', 'dialog').attr('aria-controls', 'budget-lab')
      .attr('aria-label', leaf => leaf.data.service + ' · ' + share(leaf.data) + ' of every $100. Open receipt.')
      .attr('title', leaf => leaf.data.service + ' · ' + share(leaf.data))
      .on('click', (event, leaf) => {
        lastOpened = leaf.data.service;
        markReceipt();
        onExplore({ service: lastOpened }, event.currentTarget);
      })
      .on('pointerenter focus', (_, leaf) => notes.text(leaf.data.service + ' · ' + share(leaf.data) + ' of $100'))
      .on('pointerleave blur', () => notes.text(defaultNote));
    buttons.each(function(leaf) {
      const row = leaf.data, w = leaf.x1 - leaf.x0, h = leaf.y1 - leaf.y0;
      const tile = d3.select(this)
        .style('left', leaf.x0 + 'px').style('top', leaf.y0 + 'px')
        .style('width', w + 'px').style('height', h + 'px')
        .style('--ink-start', ((ranks.get(row.service) - 1) * .064).toFixed(3))
        .style('--amount-size', Math.max(15, Math.min(44, w * .23, h * .43)) + 'px')
        .classed('inset-tile--small', w < 87 || h < 53)
        .classed('inset-tile--slim', w < 55)
        .classed('inset-tile--short', h < 40)
        .classed('inset-tile--last', leaf.x1 > width - .02);
      const name = insetServiceName(row.service, w);
      tile.selectAll('.inset-tile-name').data([name]).join('span').attr('class', 'inset-tile-name')
        .text(d => d);
      tile.selectAll('.inset-tile-value').data([row]).join('span')
        .attr('class', 'inset-tile-value').text(share);
    });
    markReceipt();
  }
  draw();
  new ResizeObserver(draw).observe(group.node());
  openButton(foot, 'Open full ledger', event => onExplore({}, event.currentTarget));
}

export function renderRateInset(container, rows, onExplore) {
  const groups = libraryGroups(rows);
  const host = d3.select(container);
  host.selectAll('*').remove();
  const chart = host.append('div').attr('class', 'chart-inset rate-inset');
  chart.append('p').attr('class', 'inset-caption').text('Branches by neighbourhood income');
  const toolbar = chart.append('div').attr('class', 'inset-switch').attr('role', 'group')
    .attr('aria-label', 'Branch comparison measure');
  const choices = [
    { id: 'count', text: 'Total', field: 'branches', format: d3.format('d'), axis: 'branches' },
    { id: 'rate', text: 'Per 10,000', field: 'branches_per_10k', format: d3.format('.3f'), axis: 'branches per 10,000 residents' },
  ];
  const buttons = toolbar.selectAll('button').data(choices).join('button').attr('type', 'button').text(d => d.text);
  const plot = chart.append('div').attr('class', 'inset-rate-plot');
  const bars = plot.selectAll('button').data(groups).join('button').attr('class', 'inset-rate')
    .attr('type', 'button').attr('data-group', d => d.income_group.toLowerCase());
  bars.append('span').attr('class', 'inset-rate-name').text(d => d.income_group + ' income');
  const rails = bars.append('span').attr('class', 'inset-rail').attr('aria-hidden', 'true');
  const marks = rails.append('span').attr('class', 'inset-mark');
  const values = bars.append('span').attr('class', 'inset-rate-value');
  const axis = plot.append('p').attr('class', 'inset-unit').attr('aria-live', 'polite');

  let mode = choices[0];
  function choose(id) {
    mode = choices.find(choice => choice.id === id) || choices[0];
    buttons.attr('aria-pressed', choice => String(choice.id === mode.id));
    const scale = d3.scaleLinear().domain([0, d3.max(groups, group => group[mode.field])]).nice(4).range([0,100]);
    marks.style('width', group => scale(group[mode.field]) + '%');
    values.text(group => mode.format(group[mode.field]));
    bars.attr('aria-label', group => group.income_group + ' income, ' + mode.format(group[mode.field]) + ' '
        + mode.axis + '. View counts and population.');
    axis.text('Scale  0 – ' + d3.format('~g')(scale.domain()[1]) + ' ' + mode.axis);
  }
  buttons.on('click', (_, choice) => {
    if (mode.id === choice.id) return;
    choose(choice.id);
    document.dispatchEvent(new CustomEvent('city:rate', { bubbles: true, detail: { normalized: choice.id === 'rate' } }));
  });
  bars.on('click', (event, group) => onExplore({ mode: mode.id, group: group.income_group }, event.currentTarget));
  document.addEventListener('city:rate', event => choose(event.detail?.normalized ? 'rate' : 'count'));
  choose('count');
  openButton(chart, 'Explore counts and population', event => onExplore({ mode: mode.id }, event.currentTarget));
}
