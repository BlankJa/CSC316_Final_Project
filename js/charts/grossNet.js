// A common scale compares both programs in both states. Only the hatched revenue is erasable.
const grossObservers = new WeakMap();
const labels = {
  "Children's Services": 'Children’s Services',
  'Toronto Public Library': 'Toronto Public Library',
};
const amount = n => '$' + d3.format(',.1f')(n) + 'M';

export function renderGrossNet(selector, data, options = {}) {
  const programs = Object.entries(labels).map(([key, name]) => {
    const row = data?.find(d => d.service === key);
    const gross = Number(row?.gross_millions);
    const revenue = Number(row?.revenue_millions);
    const net = Number(row?.net_millions);
    if (![gross, revenue, net].every(Number.isFinite) || gross <= 0 || net < 0
        || revenue < 0 || Math.abs(gross - revenue - net) > 0.002) {
      throw new Error('Invalid operating budget for ' + name);
    }
    return { name, gross, revenue, net, strokes: [] };
  });
  const maximum = d3.scaleLinear().domain([0, d3.max(programs, d => d.gross)]).nice(4).domain()[1];
  const scale = d3.scaleLinear().domain([0, maximum]).range([0, 100]);
  const host = d3.select(selector);
  grossObservers.get(host.node())?.disconnect();
  host.selectAll('*').remove();
  const panel = host.append('div').attr('class', 'cx-account');
  const header = panel.append('div').attr('class', 'cx-account__heading');
  const metric = header.append('p').attr('class', 'cx-account__metric');
  header.append('p').attr('class', 'cx-account__units').text('2025 approved budget · CAD millions');
  const legend = panel.append('div').attr('class', 'cx-account__legend');
  legend.append('span').attr('class', 'cx-account__key-net').text('Net expenditure');
  legend.append('span').attr('class', 'cx-account__key-revenue').text('Budgeted revenue');
  const stack = panel.append('div').attr('class', 'cx-account__stack').attr('role', 'list');
  const axis = panel.append('div').attr('class', 'cx-account__axis').attr('aria-hidden', 'true');
  const ticks = scale.ticks(4);
  axis.selectAll('span').data(ticks).join('span')
    .style('left', n => scale(n) + '%').text(n => '$' + d3.format(',')(n));
  const footer = panel.append('div').attr('class', 'cx-account__footer');
  const button = footer.append('button').attr('type', 'button').attr('class', 'cx-reveal-button');
  const hint = footer.append('p').attr('class', 'cx-account__hint');
  const status = panel.append('p').attr('class', 'cx-account__status').attr('role', 'status');

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let netShown = false;
  let pointerId = null;
  let activeStroke = null;
  let scheduled = 0;
  const formatTick = n => d3.format('.0f')(n * 100) + '%';
  const rows = stack.selectAll('.cx-account__row').data(programs).join('div')
    .attr('class', 'cx-account__row').attr('role', 'listitem');
  rows.each(function (program) {
    const row = d3.select(this);
    const line = row.append('div').attr('class', 'cx-account__line');
    program.rankLabel = line.append('span').attr('class', 'cx-account__rank').attr('aria-hidden', 'true');
    line.append('span').attr('class', 'cx-account__name').text(program.name);
    program.valueLabel = line.append('span').attr('class', 'cx-account__value');
    const track = row.append('div').attr('class', 'cx-account__track').attr('aria-hidden', 'true');
    track.append('span').attr('class', 'cx-account__net').style('width', scale(program.net) + '%');
    const layer = track.append('canvas').attr('class', 'cx-account__scratch')
      .style('left', scale(program.net) + '%').style('width', scale(program.revenue) + '%')
      .node();
    program.layer = layer;
    program.context = layer.getContext('2d', { willReadFrequently: true });
    program.detail = row.append('p').attr('class', 'cx-account__detail');
    layer.addEventListener('pointerdown', event => beginStroke(event, program));
    layer.addEventListener('pointermove', event => continueStroke(event, program));
    layer.addEventListener('pointerup', endStroke);
    layer.addEventListener('pointercancel', endStroke);
    layer.addEventListener('lostpointercapture', endStroke);
  });

  function erase(program, from, to) {
    const { context, layer } = program;
    if (!context) return;
    context.save();
    context.globalCompositeOperation = 'destination-out';
    const x = point => point.x * layer.width;
    const y = point => point.y * layer.height;
    const radius = layer.height * 0.54;
    if (from) {
      context.beginPath();
      context.moveTo(x(from), y(from));
      context.lineTo(x(to), y(to));
      context.lineWidth = radius * 2;
      context.lineCap = 'round';
      context.stroke();
    }
    context.beginPath();
    context.arc(x(to), y(to), radius, 0, 2 * Math.PI);
    context.fill();
    context.restore();
  }

  function paintLayers() {
    if (netShown) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    for (const program of programs) {
      const { context, layer } = program;
      if (!context) continue;
      const box = layer.getBoundingClientRect();
      if (box.width < 0.1 || !box.height) continue;
      layer.width = Math.max(1, Math.round(box.width * ratio));
      layer.height = Math.max(1, Math.round(box.height * ratio));
      context.fillStyle = '#e5d9ca';
      context.fillRect(0, 0, layer.width, layer.height);
      context.strokeStyle = '#78695a';
      context.lineWidth = ratio * 1.4;
      context.beginPath();
      for (let left = -layer.height; left < layer.width; left += 6.5 * ratio) {
        context.moveTo(left, layer.height);
        context.lineTo(left + layer.height, 0);
      }
      context.stroke();
      for (const stroke of program.strokes) {
        stroke.forEach((point, i) => erase(program, stroke[i - 1], point));
      }
    }
  }

  function areaRemoved(program) {
    if (!program.strokes.length || !program.context) return 0;
    const { width, height } = program.layer;
    const pixels = program.context.getImageData(0, 0, width, height).data;
    const step = Math.max(1, Math.floor(window.devicePixelRatio || 1) * 3);
    let total = 0;
    let erased = 0;
    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        erased += 1 - pixels[(y * width + x) * 4 + 3] / 255;
        total++;
      }
    }
    return total ? erased / total : 0;
  }

  function updateProgress() {
    scheduled = 0;
    if (netShown) return;
    const erased = d3.sum(programs, d => d.revenue * areaRemoved(d)) / d3.sum(programs, d => d.revenue);
    if (erased >= 0.6) {
      setMeasure(true);
    } else if (erased > 0.015) {
      hint.text(formatTick(erased) + ' of the revenue layer removed. Keep scratching or use Reveal net.');
    }
  }

  function addPoint(event, program) {
    const box = program.layer.getBoundingClientRect();
    if (!box.width || !box.height || !activeStroke) return;
    const point = { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
    erase(program, activeStroke[activeStroke.length - 1], point);
    activeStroke.push(point);
    if (!scheduled) scheduled = requestAnimationFrame(updateProgress);
  }

  function beginStroke(event, program) {
    if (netShown || pointerId !== null || event.button !== 0 || !program.context) return;
    pointerId = event.pointerId;
    program.layer.setPointerCapture(pointerId);
    activeStroke = [];
    program.strokes.push(activeStroke);
    document.dispatchEvent(new CustomEvent('city:cue', { detail: { name: 'mark' } }));
    addPoint(event, program);
  }

  function continueStroke(event, program) {
    if (event.pointerId !== pointerId || netShown) return;
    const events = event.getCoalescedEvents?.() || [];
    for (const point of events) addPoint(point, program);
    addPoint(event, program);
  }

  function endStroke(event) {
    if (event.pointerId === pointerId) {
      pointerId = null;
      activeStroke = null;
    }
  }

  function setMeasure(next, initial = false) {
    if (scheduled) cancelAnimationFrame(scheduled);
    scheduled = 0;
    const previousTop = new Map();
    rows.each(function (program) {
      previousTop.set(program, this.getBoundingClientRect().top);
      this.getAnimations?.().forEach(animation => animation.cancel());
      if (pointerId !== null && program.layer.hasPointerCapture(pointerId)) {
        program.layer.releasePointerCapture(pointerId);
      }
    });
    pointerId = null;
    activeStroke = null;
    netShown = next;
    const key = next ? 'net' : 'gross';
    const ordered = rows.sort((a, b) => d3.descending(a[key], b[key]));
    ordered.each(function (program, i) {
      program.rankLabel.text('0' + (i + 1));
      program.valueLabel.text(amount(program[key]));
      program.detail.text(next
        ? amount(program.gross) + ' gross − ' + amount(program.revenue) + ' revenue'
        : amount(program.revenue) + ' in budgeted revenue');
      this.setAttribute('aria-label', 'Rank ' + (i + 1) + '. ' + program.name + ', ' + amount(program[key])
        + (next ? ' net.' : ' gross.'));
      program.layer.style.visibility = next ? 'hidden' : 'visible';
      if (!next) program.strokes.length = 0;
    });
    metric.text(next ? 'Net expenditure' : 'Gross expenditure');
    panel.classed('cx-account--net', next);
    button.text(next ? 'Reset to gross' : 'Reveal net').attr('aria-pressed', String(next));
    hint.text(next
      ? 'Both bars still use the same dollar scale.'
      : 'Scratch across the striped revenue layer, or use the button.');
    if (!initial) {
      const ranking = [...programs].sort((a, b) => b[key] - a[key]);
      status.text(ranking[0].name + ' now ranks first at ' + amount(ranking[0][key])
        + ', followed by ' + ranking[1].name + ' at ' + amount(ranking[1][key]) + '.');
      document.dispatchEvent(new CustomEvent('city:cue', { detail: { name: next ? 'reveal' : 'mark' } }));
      ordered.each(function (program) {
        const delta = previousTop.get(program) - this.getBoundingClientRect().top;
        if (Math.abs(delta) > 1 && !reduceMotion.matches && this.animate) {
          this.animate([{ transform: 'translateY(' + delta + 'px)' }, { transform: 'translateY(0)' }],
            { duration: 560, easing: 'cubic-bezier(.22,.72,.18,1)' });
        }
      });
    }
    if (!next) paintLayers();
  }

  setMeasure(false, true);
  button.on('click', () => setMeasure(!netShown));
  const observer = new ResizeObserver(paintLayers);
  observer.observe(stack.node());
  grossObservers.set(host.node(), observer);
}
