// Act IV: gross vs net for Children's Services and Toronto Public Library.
// Both rows share one zero-based CAD-million scale. Each gross bar is net (solid) plus budgeted
// revenue (hatched). Readers scratch the hatched revenue off, or press Reveal net; the rows then
// re-rank by net and keep a dashed outline of the gross for comparison.
import { announce, onReset } from '../story.js';

const COMPARED = [
  { service: "Children's Services", name: 'Children’s Services', fill: '--lake' },
  { service: 'Toronto Public Library', name: 'Toronto Public Library', fill: '--amber' },
];
const SCRATCH_DONE = 0.45;
const ROW = 74;
const BAR = 34;

const money = (n) => '$' + d3.format(',.1f')(n) + 'M';
const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function renderGrossNet(selector, data) {
  const source = new Map(data.map((row) => [row.service, row]));
  const services = COMPARED.map((meta) => {
    const row = source.get(meta.service);
    if (!row || ![row.gross_millions, row.revenue_millions, row.net_millions].every(Number.isFinite)) {
      throw new Error('Missing budget figures for ' + meta.service);
    }
    return { ...row, ...meta };
  });
  const byGross = services.slice().sort((a, b) => b.gross_millions - a.gross_millions);
  const byNet = services.slice().sort((a, b) => b.net_millions - a.net_millions);
  const [grossLeader] = byGross;
  const [netLeader, netOther] = byNet;

  const host = d3.select(selector).html('');
  const panel = host.append('div').attr('class', 'revenue');

  // Guess
  const guess = panel.append('div').attr('class', 'guess');
  guess.append('span').attr('class', 'guess__label').attr('id', 'revenue-guess').text('After revenue, which is larger?');
  const options = guess.append('div').attr('class', 'guess__options').attr('role', 'group').attr('aria-labelledby', 'revenue-guess')
    .selectAll('button').data(services).join('button')
    .attr('class', 'button').attr('type', 'button').attr('aria-pressed', 'false').text((d) => d.name);
  const result = guess.append('p').attr('class', 'guess__result').attr('aria-live', 'polite');

  // Plot: SVG for marks and labels, a canvas on top for the scratchable revenue hatch
  const plotBox = panel.append('div').attr('class', 'revenue__plot');
  const svg = plotBox.append('svg').attr('class', 'revenue__svg').attr('role', 'img');
  const title = svg.append('title');
  const defs = svg.append('defs');
  const hatch = defs.append('pattern').attr('id', 'revenue-hatch').attr('patternUnits', 'userSpaceOnUse')
    .attr('width', 8).attr('height', 8).attr('patternTransform', 'rotate(45)');
  hatch.append('rect').attr('width', 8).attr('height', 8).style('fill', 'var(--sheet)');
  hatch.append('line').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 8).style('stroke', 'var(--ink)').style('stroke-width', 2.5);
  const axis = svg.append('g').attr('class', 'revenue__axis');
  const zero = svg.append('line').attr('class', 'revenue__zero');
  const rows = svg.selectAll('g.revenue__row').data(services, (d) => d.service).join('g').attr('class', 'revenue__row');
  rows.append('text').attr('class', 'revenue__name').text((d) => d.name);
  rows.append('rect').attr('class', 'revenue__ghost');
  rows.append('rect').attr('class', 'revenue__net').style('fill', (d) => `var(${d.fill})`);
  rows.append('text').attr('class', 'revenue__value');
  rows.append('text').attr('class', 'revenue__gross-label');
  const unit = svg.append('text').attr('class', 'revenue__unit').text('CAD millions, 2025 approved operating budget');
  const canvas = plotBox.append('canvas').attr('class', 'revenue__scratch').attr('aria-hidden', 'true');
  const hint = plotBox.append('p').attr('class', 'revenue__hint').text('Scratch the hatched revenue off the bars');

  const controls = panel.append('div').attr('class', 'revenue__controls');
  const revealButton = controls.append('button').attr('class', 'button button--primary').attr('type', 'button').text('Reveal net');
  const resetButton = controls.append('button').attr('class', 'button').attr('type', 'button').text('Show gross again').property('hidden', true);
  const readout = controls.append('p').attr('class', 'revenue__readout').attr('aria-live', 'polite');

  // Exact figures
  const table = panel.append('table').attr('class', 'revenue__table');
  table.append('caption').text('2025 approved operating budget, CAD millions. Net = gross − budgeted revenue.');
  table.append('thead').append('tr').selectAll('th').data(['Service', 'Gross', 'Budgeted revenue', 'Net'])
    .join('th').attr('scope', 'col').text((d) => d);
  table.append('tbody').selectAll('tr').data(byGross).join('tr').each(function (d) {
    const tr = d3.select(this);
    tr.append('th').attr('scope', 'row').text(d.name);
    [d.gross_millions, d.revenue_millions, d.net_millions].forEach((v) => tr.append('td').text(d3.format(',.1f')(v)));
  });

  let isNet = false;
  let guessed = null;
  let geometry = null;
  let scratched = 0;
  let scratchTotal = 1;
  const ctx = canvas.node().getContext('2d');

  function rankOf(d) {
    return (isNet ? byNet : byGross).indexOf(d);
  }

  function layout() {
    const width = plotBox.node().clientWidth;
    if (!width) return null;
    const narrow = width < 560;
    const left = narrow ? 0 : 200;
    const right = width - (narrow ? 8 : 24);
    const top = 10;
    const height = top + ROW * services.length + 40;
    const x = d3.scaleLinear().domain([0, narrow ? 2400 : 2000]).range([left, right]);
    const barY = (d) => top + rankOf(d) * ROW + (narrow ? 30 : (ROW - BAR) / 2);
    return { width, height, narrow, left, right, top, x, barY };
  }

  function drawHatch() {
    const g = geometry;
    const ratio = window.devicePixelRatio || 1;
    canvas.attr('width', Math.round(g.width * ratio)).attr('height', Math.round(g.height * ratio))
      .style('width', g.width + 'px').style('height', g.height + 'px');
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, g.width, g.height);
    const css = getComputedStyle(document.documentElement);
    const sheet = css.getPropertyValue('--sheet').trim();
    const ink = css.getPropertyValue('--ink').trim();
    scratchTotal = 0;
    services.forEach((d) => {
      const x0 = g.x(d.net_millions);
      const x1 = g.x(d.gross_millions);
      const y = g.barY(d);
      scratchTotal += (x1 - x0) * BAR;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y, x1 - x0, BAR);
      ctx.clip();
      ctx.fillStyle = sheet;
      ctx.fillRect(x0, y, x1 - x0, BAR);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.5;
      for (let k = x0 - BAR; k < x1 + BAR; k += 8) {
        ctx.beginPath();
        ctx.moveTo(k, y + BAR);
        ctx.lineTo(k + BAR, y);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x0 + 0.75, y + 0.75, x1 - x0 - 1.5, BAR - 1.5);
    });
    scratched = 0;
  }

  function render(animate) {
    geometry = layout();
    if (!geometry) return;
    const g = geometry;
    const move = animate && !reduceMotion();
    svg.attr('viewBox', [0, 0, g.width, g.height]).attr('width', g.width).attr('height', g.height);
    title.text(isNet
      ? `Net budget, CAD millions: ${netLeader.name} ${money(netLeader.net_millions)}, ${netOther.name} ${money(netOther.net_millions)}. Dashed outlines show gross.`
      : `Gross budget, CAD millions: ${byGross[0].name} ${money(byGross[0].gross_millions)}, ${byGross[1].name} ${money(byGross[1].gross_millions)}. Hatching marks budgeted revenue.`);
    const baseline = g.top + ROW * services.length;
    axis.attr('transform', `translate(0,${baseline})`)
      .call(d3.axisBottom(g.x).tickValues([0, 500, 1000, 1500]).tickSize(-(baseline - g.top)).tickPadding(8).tickFormat(d3.format(',')));
    axis.select('.domain').remove();
    zero.attr('x1', g.x(0)).attr('x2', g.x(0)).attr('y1', g.top - 6).attr('y2', baseline);
    unit.attr('x', g.right).attr('y', g.height - 2).attr('text-anchor', 'end');

    const t = move ? svg.transition().duration(700).ease(d3.easeCubicInOut) : null;
    const apply = (sel) => (t ? sel.transition(t) : sel);

    rows.select('.revenue__name')
      .attr('x', g.narrow ? g.left : g.left - 16)
      .attr('text-anchor', g.narrow ? 'start' : 'end');
    apply(rows.select('.revenue__name')).attr('y', (d) => (g.narrow ? g.barY(d) - 8 : g.barY(d) + BAR / 2)).attr('dy', g.narrow ? 0 : '0.35em');

    apply(rows.select('.revenue__ghost'))
      .attr('x', g.x(0)).attr('y', (d) => g.barY(d)).attr('height', BAR)
      .attr('width', (d) => g.x(d.gross_millions) - g.x(0));
    apply(rows.select('.revenue__net'))
      .attr('x', g.x(0)).attr('y', (d) => g.barY(d)).attr('height', BAR)
      .attr('width', (d) => g.x(d.net_millions) - g.x(0));

    // When net sits close to gross, start the label past the dashed gross outline.
    const wideGap = (d) => g.x(d.gross_millions) - g.x(d.net_millions) > 190;
    const valueX = (d) => (isNet && wideGap(d) ? g.x(d.net_millions) : g.x(d.gross_millions)) + 10;
    const valueText = (d) => (g.narrow ? '' : isNet ? 'Net ' : 'Gross ') + money(isNet ? d.net_millions : d.gross_millions);
    rows.select('.revenue__value').text(valueText);
    apply(rows.select('.revenue__value')).attr('x', valueX).attr('y', (d) => g.barY(d) + BAR / 2).attr('dy', '0.35em');
    // In the net view, label the dashed gross outline where it ends, unless it would collide.
    rows.select('.revenue__gross-label')
      .text((d) => 'gross ' + money(d.gross_millions))
      .attr('display', (d) => (isNet && wideGap(d) ? null : 'none'))
      .attr('text-anchor', 'end');
    apply(rows.select('.revenue__gross-label')).attr('x', (d) => g.x(d.gross_millions) - 8).attr('y', (d) => g.barY(d) + BAR / 2).attr('dy', '0.35em');

    plotBox.classed('is-net', isNet);
    hint.property('hidden', isNet);
    if (!isNet) drawHatch();
  }

  function describe() {
    readout.text(isNet
      ? `After budgeted revenue, ${netLeader.name} leads: ${money(netLeader.net_millions)} against ${money(netOther.net_millions)}. Children’s Services expects ${money(services[0].revenue_millions)} in revenue, ${d3.format('.0%')(services[0].revenue_millions / services[0].gross_millions)} of its gross.`
      : `By gross budget, ${grossLeader.name} leads: ${money(byGross[0].gross_millions)} against ${money(byGross[1].gross_millions)}.`);
    if (!isNet) { result.text(''); return; }
    if (!guessed) result.text(`The ranking reverses: ${netLeader.name} now leads.`);
    else if (guessed === netLeader) result.text(`You picked ${guessed.name}. Right: the ranking reverses after revenue.`);
    else result.text(`You picked ${guessed.name}. After revenue it falls to second; ${netLeader.name} leads.`);
  }

  function showNet() {
    if (isNet) return;
    isNet = true;
    canvas.classed('is-cleared', true);
    revealButton.property('hidden', true);
    resetButton.property('hidden', false);
    render(true);
    describe();
    announce('revenue');
  }

  function showGross() {
    isNet = false;
    canvas.classed('is-cleared', false);
    revealButton.property('hidden', false);
    resetButton.property('hidden', true);
    render(true);
    describe();
  }

  // Scratching: erase the hatch under the pointer; count erased area against the revenue area.
  let scratching = false;
  let last = null;
  function scratchAt(event) {
    const rect = canvas.node().getBoundingClientRect();
    const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.moveTo((last || point).x, (last || point).y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
    const distance = last ? Math.hypot(point.x - last.x, point.y - last.y) : 1;
    last = point;
    scratched += distance * 34 * 0.6;
    if (scratched / scratchTotal > SCRATCH_DONE) showNet();
  }
  canvas
    .on('pointerdown', (event) => {
      if (isNet) return;
      scratching = true;
      last = null;
      canvas.node().setPointerCapture(event.pointerId);
      scratchAt(event);
    })
    .on('pointermove', (event) => { if (scratching && !isNet) scratchAt(event); })
    .on('pointerup pointercancel', () => { scratching = false; last = null; });

  options.on('click', (_, d) => {
    guessed = d;
    options.attr('aria-pressed', (o) => String(o === d));
    if (isNet) describe();
    else result.text(`You picked ${d.name}. Scratch off the revenue or press Reveal net.`);
  });
  revealButton.on('click', showNet);
  resetButton.on('click', showGross);

  onReset(() => {
    guessed = null;
    options.attr('aria-pressed', 'false');
    showGross();
  });

  render(false);
  describe();
  new ResizeObserver(() => render(false)).observe(plotBox.node());
}
