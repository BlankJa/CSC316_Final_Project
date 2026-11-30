import { budgetServices } from './grossNetData.js';

const pairNames = ["Children's Services", 'Toronto Public Library'];
const label = service => service.replace("'", '’');
const dollars = value => '$' + d3.format(',.1f')(value) + 'M';
const observers = new WeakMap();

function emit(name, detail) {
  document.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
}

function erase(program, start, end) {
  const { context, canvas } = program;
  const x = point => point.x * canvas.width;
  const y = point => point.y * canvas.height;
  const radius = canvas.height * .54;
  context.save();
  context.globalCompositeOperation = 'destination-out';
  context.beginPath();
  if (start) {
    context.moveTo(x(start), y(start));
    context.lineTo(x(end), y(end));
    context.lineWidth = radius * 2;
    context.lineCap = 'round';
    context.stroke();
  } else {
    context.arc(x(end), y(end), radius, 0, 2 * Math.PI);
    context.fill();
  }
  context.restore();
}

function paint(program, forcedColors) {
  const { context, canvas } = program;
  if (!context) return;
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(1, Math.round(box.width * ratio));
  canvas.height = Math.max(1, Math.round(box.height * ratio));
  const palette = getComputedStyle(canvas);
  context.fillStyle = forcedColors ? 'Canvas' : '#4f4438';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = forcedColors ? palette.color : '#c8b49b';
  context.lineWidth = ratio * 1.2;
  context.beginPath();
  for (let x = -canvas.height; x < canvas.width; x += 6 * ratio) {
    context.moveTo(x, canvas.height);
    context.lineTo(x + canvas.height, 0);
  }
  context.stroke();
  context.strokeStyle = forcedColors ? palette.color : '#d7c1a5';
  context.lineWidth = ratio;
  context.strokeRect(ratio / 2, ratio / 2, canvas.width - ratio, canvas.height - ratio);
  for (const stroke of program.strokes) {
    stroke.forEach((point, i) => erase(program, stroke[i - 1], point));
  }
}

function erasedFraction({ strokes, context, canvas }) {
  if (!strokes.length || !context) return 0;
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height).data;
  // Sampling the alpha mask counts overlapping passes only once.
  const stride = 3;
  let total = 0, erased = 0;
  for (let y = 1; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      erased += 1 - pixels[(y * width + x) * 4 + 3] / 255;
      total++;
    }
  }
  return total ? erased / total : 0;
}

export function renderBudgetScratch(host, data, net = false) {
  const root = d3.select(host);
  observers.get(root.node())?.destroy();
  root.selectAll('*').remove();
  const services = budgetServices(data);
  const pair = pairNames.map(name => {
    const program = services.find(row => row.service === name);
    if (!program || program.net < 0 || program.gross <= 0 || program.revenue < 0) {
      throw new Error('Missing usable budget for ' + name);
    }
    return { ...program, strokes: [] };
  });
  const totalRevenue = d3.sum(pair, d => d.revenue);
  const largest = d3.max(pair, d => d.gross);
  const step = d3.tickStep(0, largest, 8);
  const maximum = Math.ceil(largest / step) * step;
  const scale = d3.scaleLinear().domain([0, maximum]).range([0, 100]);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const forcedColors = matchMedia('(forced-colors: active)');

  const panel = root.append('div').attr('class', 'budget-scratch is-detail');
  const heading = panel.append('div').attr('class', 'scratch-heading');
  heading.append('p').attr('class', 'inset-caption').text('Gross vs. net expenditure');
  heading.append('p').attr('class', 'scratch-units').text('2025 · CAD millions');
  const legend = panel.append('div').attr('class', 'scratch-key');
  legend.append('span').attr('class', 'is-net').text('Net expenditure');
  legend.append('span').attr('class', 'is-revenue').text('Budgeted revenue · scratch');

  const stack = panel.append('div').attr('class', 'scratch-stack').attr('role', 'list');
  const rows = stack.selectAll('.scratch-row').data(pair).join('div')
    .attr('class', 'scratch-row').attr('role', 'listitem')
    .attr('data-service', d => d.service).attr('data-library', d => d.service === pairNames[1] ? '' : null);
  const line = rows.append('div').attr('class', 'scratch-line');
  line.append('span').attr('class', 'scratch-rank').attr('aria-hidden', 'true');
  line.append('span').attr('class', 'scratch-name').text(d => label(d.service));
  line.append('span').attr('class', 'scratch-amount');
  const track = rows.append('div').attr('class', 'scratch-track').attr('aria-hidden', 'true');
  track.append('span').attr('class', 'scratch-ghost').style('width', d => scale(d.gross) + '%');
  track.append('span').attr('class', 'scratch-net').style('width', d => scale(d.net) + '%');
  track.append('canvas').attr('class', 'scratch-layer')
    .style('left', d => scale(d.net) + '%').style('width', d => scale(d.revenue) + '%')
    .each(function(program) {
      program.canvas = this;
      program.context = this.getContext('2d', {willReadFrequently: true});
      this.classList.toggle('is-fallback', !program.context);
    });
  const axis = panel.append('div').attr('class', 'scratch-axis').attr('aria-hidden', 'true');
  axis.selectAll('span').data([0, maximum / 3, maximum * 2 / 3, maximum]).join('span')
    .style('left', value => scale(value) + '%').text(value => d3.format(',.0f')(value));

  const footer = panel.append('div').attr('class', 'scratch-foot');
  const hint = footer.append('p').attr('class', 'scratch-hint');
  const button = footer.append('button').attr('type', 'button').attr('class', 'scratch-action');
  const status = panel.append('p').attr('class', 'scratch-status').attr('role', 'status').attr('aria-atomic','true');
  button.on('click', () => setNet(!netShown, 'lab'));

  let netShown, activeStroke, progressFrame = 0, lastPercent = -1;

  function unbindPointer() {
    const active = activeStroke;
    activeStroke = null;
    if (active && active.program.canvas.hasPointerCapture?.(active.id)) {
      active.program.canvas.releasePointerCapture(active.id);
    }
  }
  function cancelFrame() {
    if (progressFrame) cancelAnimationFrame(progressFrame);
    progressFrame = 0;
  }
  function repaint() {
    if (!netShown) pair.forEach(program => paint(program, forcedColors.matches));
  }
  function setNet(next, origin = 'lab') {
    if (typeof next === 'boolean' && next !== netShown) emit('city:net', {net: next, origin});
  }
  function updateProgress() {
    progressFrame = 0;
    if (netShown || !totalRevenue) return;
    const erased = d3.sum(pair, p => p.revenue * erasedFraction(p)) / totalRevenue;
    if (erased >= .60) {
      emit('city:cue', {name: 'reveal'});
      setNet(true, 'scratch');
      return;
    }
    const percent = Math.round(erased * 100);
    if (percent !== lastPercent) {
      lastPercent = percent;
      hint.text(percent + '% of revenue scratched.');
    }
  }
  function addPoint(event, program) {
    const box = program.canvas.getBoundingClientRect();
    if (!box.width || !box.height || !activeStroke) return;
    const point = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    const points = activeStroke.points;
    const last = points[points.length - 1];
    if (last && point.x === last.x && point.y === last.y) return;
    erase(program, last, point);
    points.push(point);
    if (!progressFrame) progressFrame = requestAnimationFrame(updateProgress);
  }
  function beginStroke(event, program) {
    if (netShown || activeStroke || event.button !== 0 || event.isPrimary === false || !program.context) return;
    event.stopPropagation();
    const points = [];
    program.strokes.push(points);
    activeStroke = {id: event.pointerId, program, points};
    try { program.canvas.setPointerCapture(event.pointerId); } catch { /* Capture is optional for a tap. */ }
    emit('city:cue', {name: 'mark'});
    addPoint(event, program);
  }
  function continueStroke(event, program) {
    if (activeStroke?.id !== event.pointerId || activeStroke.program !== program) return;
    event.stopPropagation();
    for (const sample of event.getCoalescedEvents?.() || []) addPoint(sample, program);
    addPoint(event, program);
  }
  function endStroke(event, program) {
    if (event.pointerId !== activeStroke?.id) return;
    event.stopPropagation();
    if (event.type === 'pointerup') continueStroke(event, program);
    unbindPointer();
  }
  track.select('canvas').on('pointerdown', beginStroke).on('pointermove', continueStroke)
    .on('pointerup pointercancel lostpointercapture', endStroke);

  function render(next, initial = false) {
    if (!initial && next === netShown) return;
    unbindPointer();
    cancelFrame();
    lastPercent = -1;
    const previousTop = new Map();
    rows.each(function(program) {
      previousTop.set(program, this.getBoundingClientRect().top);
      this.getAnimations?.().forEach(animation => animation.cancel());
    });
    netShown = next;
    const key = next ? 'net' : 'gross';
    panel.attr('data-measure', key);
    const sorted = rows.sort((a, b) => b[key] - a[key]);
    sorted.attr('aria-label', (p, i) => 'Rank ' + (i + 1) + ' of two. ' + label(p.service) + ', '
      + dollars(p[key]) + ' ' + key + '. Revenue offsets ' + d3.format('.1%')(p.revenue / p.gross) + '.');
    sorted.select('.scratch-rank').text((_, i) => '0' + (i + 1));
    sorted.select('.scratch-amount').text(p => dollars(p[key]));
    sorted.select('canvas').style('visibility', next ? 'hidden' : null);
    button.text(next ? 'Restore gross budget' : 'Reveal net expenditure').attr('aria-pressed', String(next));
    if (next) {
      const offset = p => '−' + d3.format('.1%')(p.revenue / p.gross);
      hint.text('Children’s ' + offset(pair[0]) + ' · Library ' + offset(pair[1]));
    } else {
      pair.forEach(p => { p.strokes.length = 0; });
      hint.text('Scratch the hatched revenue.');
      repaint();
    }
    if (!initial) {
      const ranked = sorted.data();
      status.text(label(ranked[0].service) + ' ranks first at ' + dollars(ranked[0][key])
        + ' ' + key + ', followed by ' + label(ranked[1].service) + ' at ' + dollars(ranked[1][key]) + '.');
      if (!reduceMotion.matches) sorted.each(function(program) {
        const delta = previousTop.get(program) - this.getBoundingClientRect().top;
        if (Math.abs(delta) > 1) this.animate?.([{transform: 'translateY(' + delta + 'px)'}, {transform: 'translateY(0)'}],
          {duration: 520, easing: 'cubic-bezier(.22,.72,.18,1)'});
      });
    }
  }

  const onNet = event => { if (typeof event.detail?.net === 'boolean') render(event.detail.net); };
  const observer = new ResizeObserver(repaint);
  observer.observe(stack.node());
  document.addEventListener('city:net', onNet);
  forcedColors.addEventListener('change', repaint);
  render(net, true);
  function destroy() {
    observer.disconnect();
    unbindPointer();
    cancelFrame();
    document.removeEventListener('city:net', onNet);
    forcedColors.removeEventListener('change', repaint);
    panel.remove();
    observers.delete(root.node());
  }
  const controller = {setNet, destroy};
  observers.set(root.node(), controller);
  return controller;
}
