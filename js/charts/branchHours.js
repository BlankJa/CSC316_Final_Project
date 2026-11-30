// Toronto-local minutes on recurring posted schedules. An interval is open at
// its opening minute and closed at its closing minute, including split shifts.
const days = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday' };
const groupNames = ['Lower', 'Middle', 'Higher'];
const start = 16 * 60, end = 20 * 60 + 30;
const ticks = [start, 17 * 60, 18 * 60, 19 * 60, end];
const files = ['branch_hours.csv', 'library_rates.csv'].map(name => new URL('../../data/' + name, import.meta.url));
const groupMarkers = [d3.symbolCircle, d3.symbolSquare, d3.symbolDiamond];
let dataPromise;
let readerChoice = null;
const mounts = new WeakMap();

function minuteOf(clock) {
  const match = /^(\d{2}):(\d{2})$/.exec(clock);
  if (!match || +match[1] > 24 || +match[2] >= 60 || (+match[1] === 24 && +match[2] !== 0)) {
    throw new Error('Invalid posted time: ' + clock);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}
function clock24(minute) {
  return String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
}
function clock12(minute) {
  return (Math.floor(minute / 60) % 12 || 12) + (minute % 60 ? ':' + String(minute % 60).padStart(2, '0') : '')
    + (minute >= 720 ? ' p.m.' : ' a.m.');
}

function scheduleModel(rows, rates) {
  const base = groupNames.map(name => {
    const row = rates.find(item => item.income_group === name);
    const population = Number(row?.population), branches = Number(row?.branches);
    if (!(population > 0) || !Number.isInteger(branches) || branches < 0) throw new Error('Missing population or inventory for ' + name);
    return { name, population, branches };
  });
  const intervals = rows.filter(row => row.status === 'scheduled').map(row => {
    const from = minuteOf(row.opens), until = minuteOf(row.closes);
    if (until <= from || !groupNames.includes(row.income_group) || !row.branch_code) throw new Error('Invalid branch interval');
    return { code: row.branch_code, name: row.branch_name, group: row.income_group, day: row.day, from, until };
  });
  const byDay = d3.group(intervals, interval => interval.day);
  const cache = new Map();
  function at(day, minute) {
    const key = day + '-' + minute;
    if (cache.has(key)) return cache.get(key);
    const unique = new Map();
    for (const row of byDay.get(day) || []) {
      if (row.from <= minute && minute < row.until) unique.set(row.code, row);
    }
    const counts = d3.rollup(unique.values(), group => group.length, row => row.group);
    const groups = base.map(group => {
      const count = counts.get(group.name) || 0;
      return { ...group, count, rate: count * 10000 / group.population };
    });
    const snapshot = { day, dayName: days[day] || day, minute, time: clock24(minute), total: unique.size, groups };
    cache.set(key, snapshot);
    return snapshot;
  }
  function closing(branch, day) {
    const clean = name => name.toLowerCase().replace(/ branch$/, '');
    const records = (byDay.get(day) || []).filter(row => clean(row.name) === clean(branch));
    return records.length ? clock24(d3.max(records, row => row.until)) : null;
  }
  function series(day) {
    const times = new Set([start, end]);
    for (const interval of byDay.get(day) || []) {
      for (const t of [interval.from, interval.until]) if (start < t && t < end) times.add(t);
    }
    return [...times].sort(d3.ascending).map(t => at(day, t));
  }
  return { at, closing, series, groups: base };
}

export function loadBranchHours() {
  if (!dataPromise) {
    dataPromise = Promise.all(files.map(file => d3.csv(file))).then(([rows, rates]) => scheduleModel(rows, rates))
      .catch(error => { dataPromise = undefined; throw error; });
  }
  return dataPromise;
}

export function getHoursChoice() { return readerChoice; }

function markerPath(i, area) { return d3.symbol().type(groupMarkers[i]).size(area)(); }

function reading(model, point) {
  if (!point.total) return 'By ' + clock12(point.minute) + ', the posted schedule shows no branches open. Choose an earlier time to compare the three groups.';
  const fort = model.closing('Fort York', point.day);
  if (point.day === 'Fri' && fort && point.minute < minuteOf(fort)) {
    return 'Fort York’s posted hours run until ' + clock12(minuteOf(fort)) + ' If you leave work at six, which neighbourhoods still have the most open doors per resident?';
  }
  const leader = point.groups.reduce((first, group) => group.rate > first.rate ? group : first);
  const place = point.day === 'Fri' && fort ? 'Fort York’s Friday hours end at ' + clock12(minuteOf(fort)) + ' ' : '';
  return place + 'At ' + clock12(point.minute) + (place ? '' : ' on ' + point.dayName) + ', ' + leader.name.toLowerCase()
    + '-income neighbourhoods have the most branches scheduled open per resident.';
}

function mountChart(host, model, manual) {
  const root = d3.select(host).html('').append('div').attr('class', 'chart-inset hours-chart');
  const head = root.append('div').attr('class', 'hours-head');
  const day = head.append('select').attr('aria-label', 'Day of the Toronto library schedule').attr('class', 'hours-weekday');
  day.selectAll('option').data(Object.entries(days)).join('option').attr('value', d => d[0]).text(d => d[1]);
  const time = head.append('span').attr('class', 'hours-clock');
  const count = head.append('span').attr('class', 'hours-total');
  const totalNumber = count.append('strong');
  count.append('span').text(' of ' + d3.sum(model.groups, g => g.branches) + ' open');
  root.append('p').attr('class', 'hours-unit').text('Branches scheduled open per 10,000 residents');
  const field = root.append('div').attr('class', 'hours-field');
  const svg = field.append('svg').attr('aria-hidden', 'true');
  const grid = svg.append('g').attr('class', 'hours-grid');
  const series = svg.append('g').selectAll('path').data(groupNames).join('path')
    .attr('data-group', d => d).attr('class', 'hours-line');
  const rule = svg.append('line').attr('class', 'hours-rule');
  const marks = svg.append('g').selectAll('path').data(groupNames).join('path')
    .attr('class', 'hours-mark').attr('data-group', d => d).attr('d', (_, i) => markerPath(i, 34));
  const knob = svg.append('circle').attr('class', 'hours-knob').attr('r', 4.2);
  const slider = field.append('input').attr('class', 'hours-range').attr('type', 'range')
    .attr('min', start).attr('max', end).attr('step', 15).attr('aria-label', 'Move the schedule time');
  const times = root.append('div').attr('class', 'hours-times').attr('role', 'group').attr('aria-label', 'Jump to a time');
  const stops = times.selectAll('button').data(ticks).join('button').attr('type', 'button')
    .style('left', t => 100 * (t - start) / (end - start) + '%')
    .attr('aria-label', t => 'Set time to ' + clock12(t)).text(t => clock12(t).replace(' p.m.', ' pm'));
  const numbers = root.append('dl').attr('class', 'hours-numbers');
  const columns = numbers.selectAll('div').data(groupNames).join('div').attr('data-group', d => d);
  const heading = columns.append('dt');
  const keys = heading.append('svg').attr('width', 18).attr('height', 10).attr('viewBox', '0 0 18 10').attr('aria-hidden', 'true');
  keys.append('line').attr('x1', 0).attr('x2', 18).attr('y1', 5).attr('y2', 5).attr('class', 'hours-line').attr('data-group', d => d);
  keys.append('path').attr('class', 'hours-mark').attr('data-group', d => d).attr('d', (_, i) => markerPath(i, 17))
    .attr('transform', 'translate(9 5)');
  heading.append('span').text(name => name + ' income');
  const values = columns.append('dd');
  const rateValue = values.append('strong');
  const openCount = values.append('span');

  const left = 32, right = 6, top = 7, bottom = 9;
  root.style('--hours-left', left + 'px').style('--hours-right', right + 'px');
  const y = d3.scaleLinear().domain([0, d3.max(model.groups, group => group.branches * 10000 / group.population)]).nice(4);
  const x = d3.scaleLinear().domain([start, end]);
  const line = d3.line().x(d => x(d.minute)).y(d => y(d.rate)).curve(d3.curveStepAfter);
  const narration = document.querySelector('#hours-reading');
  let point = model.at('Fri', start);
  let lastDay = null;
  let width = 0, height = 0;

  function plot(resize = false) {
    const box = field.node().getBoundingClientRect();
    if (box.width < 1 || box.height < 1) return;
    const dayChanged = point.day !== lastDay;
    if (resize || dayChanged || box.width !== width || box.height !== height) {
      width = box.width; height = box.height;
      x.range([left, width - right]); y.range([height - bottom, top]);
      svg.attr('viewBox', [0,0,width,height]);
      const max = y.domain()[1];
      grid.attr('transform', 'translate(' + left + ',0)').call(d3.axisLeft(y).tickValues([0, max / 2, max])
        .tickSize(-(width - left - right)).tickPadding(4).tickFormat(d => d === 0 ? '0' : d3.format('.2f')(d)));
      grid.select('.domain').remove();
      const timeline = model.series(point.day);
      series.attr('d', (_, i) => line(timeline.map(t => ({ minute: t.minute, rate: t.groups[i].rate }))));
      lastDay = point.day;
    }
    const pos = x(point.minute);
    rule.attr('x1', pos).attr('x2', pos).attr('y1', top).attr('y2', height-bottom);
    knob.attr('cx', pos).attr('cy', height-bottom);
    marks.attr('transform', (_, i) => 'translate(' + pos + ' ' + y(point.groups[i].rate) + ')');
  }
  function show(dayKey, minute, fromReader = false) {
    point = model.at(dayKey, minute);
    day.property('value', dayKey);
    slider.property('value', minute).attr('aria-valuetext', point.dayName + ', ' + clock12(minute));
    root.attr('data-day', dayKey).attr('data-time', point.time);
    time.text(clock12(minute));
    totalNumber.text(point.total);
    stops.attr('aria-pressed', t => String(t === minute));
    rateValue.text((_, i) => d3.format('.3f')(point.groups[i].rate));
    openCount.text((_, i) => point.groups[i].count + ' open');
    if (narration) {
      const line = reading(model, point);
      if (narration.textContent !== line) narration.textContent = line;
    }
    plot();
    if (fromReader) {
      manual();
      readerChoice = point;
      host.dispatchEvent(new CustomEvent('city:hours', { bubbles: true, detail: point }));
    }
  }
  day.on('change', event => show(event.currentTarget.value, point.minute, true));
  slider.on('input', event => show(point.day, Number(event.currentTarget.value), true));
  stops.on('click', (_, minute) => show(point.day, minute, true));
  // A deliberate grab of the existing setting also keeps this time while reading.
  slider.on('pointerdown', manual);
  new ResizeObserver(() => plot(true)).observe(field.node());
  show('Fri', start);
  return phase => show('Fri', phase === 1 ? 18 * 60 : start);
}

export function initBranchHours() {
  const host = document.getElementById('hours-inset');
  if (!host) return Promise.resolve();
  if (mounts.has(host)) return mounts.get(host);
  let phase = null, readerChose = false, guide;
  const onRead = event => {
    if (event.detail?.id !== 'door') { phase = null; readerChose = false; return; }
    phase = event.detail.phase;
    if (!readerChose && guide) guide(phase);
  };
  document.addEventListener('city:read', onRead);
  host.setAttribute('aria-busy', 'true');
  const pending = loadBranchHours().then(model => {
    guide = mountChart(host, model, () => { readerChose = true; });
    if (phase != null && !readerChose) guide(phase);
  }).catch(() => {
    document.removeEventListener('city:read', onRead);
    mounts.delete(host);
    const error = d3.select(host).html('');
    error.append('p').attr('role', 'alert').text('The posted branch hours could not be loaded.');
    error.append('button').attr('type', 'button').attr('class', 'text-link').text('Try again').on('click', initBranchHours);
  }).finally(() => host.removeAttribute('aria-busy'));
  mounts.set(host, pending);
  return pending;
}
