import { renderBudgetScratch } from './budgetScratch.js';
import { budgetServices, revenueSources } from './grossNetData.js';
import { budgetShortName } from './treemap.js';

const linesFile = new URL('../../data/operating_budget_2025_lines.csv', import.meta.url);
const library = 'Toronto Public Library';
const dollar = new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' });
const millions = value => (value < 0 ? '−$' : '$') + d3.format(',.1f')(Math.abs(value)) + 'M';
const exact = value => dollar.format(Math.round(value * 1e8) / 100);
const shortName = name => name === library || name === "Children's Services"
  ? name.replace("Children's", 'Children’s') : budgetShortName(name);
const offset = ({ revenue, gross }) => gross ? d3.format('+.1%')(-revenue / gross) : '—';
const shift = row => '#' + row.grossRank + ' → #' + row.netRank
  + ' (' + d3.format('+.0f')(row.grossRank - row.netRank).replace('+0', '0') + ')';
const labels = {
  gross: 'Gross budget', split: 'Split (Net + Revenue)', net: 'Net expenditure',
};
const activeCharts = new WeakMap();

function switchGroup(host, title, entries) {
  return host.append('div').attr('role', 'group').attr('aria-label', title).attr('class', 'gn-switch')
    .selectAll('button').data(entries).join('button').attr('type', 'button').text(d => d[1]);
}

function sharedScale(services) {
  const amounts = services.flatMap(row => [row.gross, row.net]);
  const lo = Math.min(0, ...amounts), hi = Math.max(0, ...amounts);
  // The current workbook rounds outward in $200M steps to a $2,800M ceiling.
  // Signed budgets would extend the same axis to the left of zero.
  return d3.scaleLinear().domain(lo === hi ? [0, 1] : [lo, hi]).nice(12).range([0, 100]);
}

function animateRanks(buttons, before) {
  if (!before || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  buttons.each(function (row) {
    const dy = before.get(row.service) - this.getBoundingClientRect().top;
    if (Math.abs(dy) >= 1 && this.animate) {
      this.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'translateY(0)' }],
        { duration: 420, easing: 'cubic-bezier(.22,.72,.18,1)' });
    }
  });
}

function fillInterval(mark, x, start, end) {
  mark.style('left', Math.min(x(start), x(end)) + '%')
    .style('width', Math.abs(x(end) - x(start)) + '%');
}

function drawBreakdown(host, row, categories, back) {
  host.selectAll('*').remove();
  const heading = host.append('h3').attr('tabindex', '-1').text(row.service.replace("Children's", 'Children’s'));
  const formula = host.append('dl').attr('class', 'gn-equation').attr('aria-label', 'Gross minus revenue equals net, in Canadian dollars');
  for (const [label, value] of [['Gross budget', row.gross], ['− Budgeted revenue', row.revenue], ['= Net expenditure', row.net]]) {
    const term = formula.append('div');
    term.append('dt').text(label);
    term.append('dd').text(exact(value));
  }
  const fraction = row.revenue / row.gross;
  const percent = d3.format('.1%')(Math.abs(fraction));
  host.append('p').attr('class', 'gn-offset-detail').text(row.gross
    ? (fraction < 0 ? 'Revenue adjustments add ' + percent + ' to gross spending.'
      : 'Budgeted revenue offsets ' + percent + ' of gross spending.')
    : 'A percentage offset cannot be calculated for a zero gross budget.');
  host.append('h4').text('Revenue sources');
  const groups = host.selectAll('details').data(categories).join('details').attr('class', 'gn-source');
  groups.each(function (category) {
    const group = d3.select(this);
    const summary = group.append('summary');
    summary.append('span').text(category.name === 'xTransfers From Capital' ? 'Transfers from capital' : category.name);
    summary.append('b').text(dollar.format(category.cents / 100));
    const items = group.append('ul');
    const line = items.selectAll('li').data(category.items).join('li');
    line.append('span').text(item => item.name);
    line.append('b').text(item => dollar.format(item.cents / 100));
  });
  if (!categories.length) host.append('p').text('No revenue lines are recorded for this service.');
  const receiptLink = host.append('button').attr('class', 'gn-ledger-link').attr('type', 'button')
    .attr('aria-haspopup', 'dialog').attr('aria-controls', 'budget-lab')
    .text('Open $100 expense receipt in Budget Ledger\u00a0↗');
  receiptLink.on('click', function () {
    this.dispatchEvent(new CustomEvent('city:open-budget-receipt', { bubbles: true, detail: { service: row.service, trigger: this } }));
  });
  host.append('button').attr('type', 'button').attr('class', 'gn-back').text('Back to services ↑').on('click', back);
  return heading.node();
}

export async function renderGrossNet(selector, data, options = {}) {
  const host = d3.select(selector);
  const services = budgetServices(data);
  const sources = revenueSources(await d3.csv(linesFile), services);
  activeCharts.get(host.node())?.destroy();
  host.selectAll('*').remove();

  let mode = options.net ? 'net' : 'gross';
  let scope = 'all';
  let selected = services.find(row => row.service === library) || services[0];
  let scratchControls;
  const panel = host.append('div').attr('class', 'gn-lab');
  const scopes = switchGroup(panel, 'Scope of comparison', [
    ['all', 'All ' + services.length + ' services'], ['scratch', 'Scratch card (Library vs. Children’s)'],
  ]);
  const allView = panel.append('section').attr('class', 'gn-all').attr('aria-label', 'Service budget comparison');
  const scratch = panel.append('section').attr('class', 'gn-scratch').attr('aria-label', 'Two-service budget scratch card')
    .property('hidden', true);
  const measures = switchGroup(allView, 'Budget measure', Object.entries(labels));
  const layout = allView.append('div').attr('class', 'gn-layout');
  const plot = layout.append('div').attr('class', 'gn-plot');
  plot.append('p').attr('class', 'gn-unit').text('2025 approved budget · CAD millions');
  const keys = plot.append('div').attr('class', 'gn-keys');
  const keyNames = { gross: ['Gross budget'], split: ['Net expenditure', 'Budgeted revenue'], net: ['Net expenditure', 'Gross endpoint'] };
  const axis = plot.append('div').attr('class', 'gn-axis').attr('aria-hidden', 'true');
  const scale = sharedScale(services);
  const [minimum, maximum] = scale.domain();
  const ticks = minimum === 0
    ? [0, .25, .5, .75, 1].map(t => t * maximum)
    : [...new Set([minimum, 0, ...scale.ticks(3), maximum])].sort(d3.ascending);
  axis.selectAll('span').data(ticks).join('span').style('left', n => scale(n) + '%')
    .attr('data-edge', n => n === minimum ? 'start' : n === maximum ? 'end' : null)
    .text(n => d3.format('$,.0f')(n));
  const rowsHost = plot.append('div').attr('class', 'gn-rows').attr('role', 'group').attr('aria-label', 'Select a service to read its revenue sources');
  rowsHost.style('--gn-zero', scale(0) + '%');
  const rows = rowsHost.selectAll('button').data(services, row => row.service).join('button')
    .attr('type', 'button').attr('class', 'gn-row').attr('data-service', row => row.service)
    .attr('data-library', row => row.service === library ? '' : null)
    .attr('aria-controls', 'gn-revenue');
  rows.append('span').attr('class', 'gn-rank').attr('aria-hidden', 'true');
  rows.append('span').attr('class', 'gn-service').text(d => shortName(d.service));
  rows.append('span').attr('class', 'gn-value');
  const tracks = rows.append('span').attr('class', 'gn-track').attr('aria-hidden', 'true');
  tracks.append('i').attr('class', 'gn-bar');
  tracks.append('i').attr('class', 'gn-hatch');
  tracks.append('i').attr('class', 'gn-ghost').style('left', row => scale(row.gross) + '%');
  rows.append('span').attr('class', 'gn-shift').text(shift);
  rows.append('span').attr('class', 'gn-offset').text(row => offset(row) + ' offset');
  plot.append('p').attr('class', 'gn-guide').text('Ranks run from gross to net. Select a service for its revenue sources.');
  const detail = layout.append('section').attr('class', 'gn-breakdown').attr('id', 'gn-revenue').attr('aria-label', 'Selected service revenue');
  const status = panel.append('p').attr('class', 'sr-only').attr('role', 'status');

  function position() {
    const positions = new Map();
    rows.each(function (row) {
      positions.set(row.service, this.getBoundingClientRect().top);
      this.getAnimations?.().forEach(animation => animation.cancel());
    });
    return positions;
  }

  function draw(before) {
    const measure = mode === 'net' ? 'net' : 'gross';
    const ranking = measure + 'Rank';
    allView.attr('data-measure', mode);
    measures.attr('aria-pressed', ([id]) => String(id === mode));
    keys.selectAll('span').data(keyNames[mode]).join('span').attr('data-key', d => d).text(d => d);
    const ranked = rows.sort((a, b) => a[ranking] - b[ranking]);
    ranked.each(function (item) {
      const row = d3.select(this);
      row.select('.gn-rank').text(String(item[ranking]).padStart(2, '0'));
      row.select('.gn-value').text(millions(item[measure]));
      fillInterval(row.select('.gn-bar'), scale, 0, mode === 'gross' ? item.gross : item.net);
      fillInterval(row.select('.gn-hatch'), scale, item.net, item.gross);
      row.attr('aria-pressed', item === selected)
        .attr('aria-label', 'Rank ' + item[ranking] + '. ' + item.service + ', '
          + millions(item[measure]) + (measure === 'net' ? ' net. ' : ' gross. ')
          + 'Gross rank ' + item.grossRank + ', net rank ' + item.netRank + '. Revenue offset ' + offset(item) + '.');
    });
    animateRanks(ranked, before);
  }

  function select(item, navigate = false) {
    selected = item;
    rows.attr('aria-pressed', d => d === item);
    const button = rows.filter(d => d === item).node();
    const heading = drawBreakdown(detail, item, sources.get(item.service), () => {
      button.focus({ preventScroll: true });
      button.scrollIntoView({ block: 'nearest' });
    });
    if (navigate) {
      status.text('Revenue sources for ' + item.service + '. Net expenditure ' + exact(item.net) + '.');
      if (getComputedStyle(layout.node()).getPropertyValue('--gn-stacked').trim() === '1') {
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      }
    }
  }

  function setMode(next) {
    if (mode === next) return;
    const before = scope === 'all' && panel.node().getClientRects().length ? position() : null;
    mode = next;
    draw(before);
  }

  function setNet(net) {
    if (net) setMode('net');
    else if (mode === 'net') setMode('gross');
  }

  function setScope(next) {
    if (next !== 'all' && next !== 'scratch') return;
    scope = next;
    scopes.attr('aria-pressed', ([id]) => String(id === scope));
    allView.property('hidden', scope !== 'all');
    scratch.property('hidden', scope !== 'scratch');
    if (scope === 'scratch' && !scratchControls) scratchControls = renderBudgetScratch(scratch.node(), data, mode === 'net');
  }

  function receive(event) {
    if (typeof event.detail?.net === 'boolean') setNet(event.detail.net);
  }
  scopes.on('click', (_, [id]) => setScope(id));
  measures.on('click', (_, [id]) => {
    setMode(id);
    document.dispatchEvent(new CustomEvent('city:net', { bubbles: true, detail: { net: id === 'net', origin: 'lab' } }));
  });
  rows.on('click', (_, item) => select(item, true));
  document.addEventListener('city:net', receive);
  setScope(scope);
  draw();
  select(selected);
  const controls = {
    setNet, setScope,
    openService(service) {
      const item = services.find(d => d.service === service);
      if (item) { setScope('all'); select(item, true); }
    },
    destroy() {
      document.removeEventListener('city:net', receive);
      scratchControls?.destroy();
      activeCharts.delete(host.node());
    },
  };
  activeCharts.set(host.node(), controls);
  return controls;
}
