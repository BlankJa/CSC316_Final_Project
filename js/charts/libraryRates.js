// The same three income groups stay in the same positions when the denominator changes.
const groupNames = ['Lower', 'Middle', 'Higher'];
const rate = d3.format('.3f');
const count = d3.format(',');
const income = value => 'CAD ' + count(value);

function incomeRange(group) {
  if (group.income_above == null) return 'up to ' + income(group.income_up_to);
  if (group.income_up_to == null) return 'over ' + income(group.income_above);
  return 'over ' + income(group.income_above) + ' through ' + income(group.income_up_to);
}

function groupFigures(group) {
  return count(group.branches) + ' branches for ' + count(group.population) + ' residents ('
    + rate(group.branches_per_10k) + ' per 10,000). Of ' + group.neighbourhoods + ' neighbourhoods, '
    + group.neighbourhoods_without_branch + ' have no branch within their boundary. In October 2026, '
    + count(group.branches_open) + ' branches were open (' + rate(group.branches_open_per_10k) + ' per 10,000).';
}

function groupHeading(group) {
  return group.income_group + ' income · ' + incomeRange(group);
}

function details(group) {
  return groupHeading(group) + '. ' + groupFigures(group);
}

export function libraryGroups(data) {
  return groupNames.map(name => {
    const group = data.find(row => row.income_group === name);
    const fields = ['population', 'branches', 'branches_open', 'branches_per_10k', 'branches_open_per_10k'];
    if (!group || !fields.every(key => Number.isFinite(group[key]))) {
      throw new Error('Missing library figures for ' + name);
    }
    return group;
  });
}

export function renderLibraryRates(selector, data) {
  const groups = libraryGroups(data);
  const [lower, , higher] = groups;
  const gap = Math.round((higher.branches_per_10k / lower.branches_per_10k - 1) * 100);
  const modes = [
    { id: 'count', label: 'Total branches', field: 'branches', axis: 'Number of physical branches', format: count,
      summary: 'The lower-income group has ' + count(lower.branches) + ' branches and the higher-income group has '
        + count(higher.branches) + '. Their populations differ by ' + count(lower.population - higher.population) + ' people.' },
    { id: 'rate', label: 'Per 10,000 people', field: 'branches_per_10k', axis: 'Branches per 10,000 residents', format: rate,
      summary: 'The higher-income group has ' + rate(higher.branches_per_10k)
        + ' branches per 10,000 residents, about ' + gap + '% above the lower-income group’s ' + rate(lower.branches_per_10k) + '.' },
  ];

  const host = d3.select(selector);
  host.selectAll('*').remove();
  const panel = host.append('div').attr('class', 'library-compare');
  const tools = panel.append('div').attr('class', 'library-toolbar');
  const measure = tools.append('div').attr('class', 'library-switch').attr('role', 'group').attr('aria-label', 'Comparison measure');
  const buttons = measure.selectAll('button').data(modes).join('button').attr('type', 'button').text(d => d.label);
  tools.append('p').attr('class', 'library-help').text('Select a group to keep its figures below.');
  const plot = panel.append('svg').attr('role', 'group').attr('class', 'library-bars');
  const axis = plot.append('g').attr('class', 'library-axis').attr('aria-hidden', 'true');
  const axisLabel = plot.append('text').attr('class', 'library-axis-label').attr('aria-hidden', 'true');
  const bars = plot.selectAll('g.library-bar').data(groups).join('g')
    .attr('class', 'library-bar').attr('data-group', d => d.income_group.toLowerCase())
    .attr('tabindex', 0).attr('role', 'button').attr('aria-pressed', 'false');
  const hitTargets = bars.append('rect').attr('class', 'library-hit');
  const marks = bars.append('rect').attr('class', 'library-bar-fill');
  const names = bars.append('text').attr('class', 'library-bar-name').text(d => d.income_group + ' income');
  const populations = bars.append('text').attr('class', 'library-bar-pop')
    .text(d => count(d.population) + ' residents');
  const values = bars.append('text').attr('class', 'library-bar-value').attr('aria-hidden', 'true');
  // One caption stays anchored below the plot for pointer, touch and keyboard input.
  const readout = panel.append('div').attr('class', 'library-readout').attr('role', 'status').attr('aria-atomic', 'true');
  const readoutHeading = readout.append('strong');
  const readoutDetail = readout.append('span');

  let mode = modes[0];
  let pinned = null;
  let previousWidth = 0;

  function showDetails(group) {
    bars.classed('is-active', d => d === group).classed('is-pinned', d => d === pinned)
      .attr('aria-pressed', d => String(d === pinned));
    readoutHeading.text(group ? groupHeading(group) : '');
    readoutDetail.text(group ? groupFigures(group) : mode.summary);
  }
  // The dialog is centred, so a readout that changes height moves the bars under a
  // resting pointer. Reserve the tallest readout for the current mode and width.
  function reserveReadout() {
    const node = readout.node();
    const probe = node.cloneNode(true);
    probe.removeAttribute('role');
    probe.setAttribute('aria-hidden', 'true');
    Object.assign(probe.style, { position: 'absolute', visibility: 'hidden', minHeight: '', width: node.getBoundingClientRect().width + 'px' });
    node.after(probe);
    const [heading, detail] = probe.children;
    let tallest = 0;
    for (const group of [null, ...groups]) {
      heading.textContent = group ? groupHeading(group) : '';
      detail.textContent = group ? groupFigures(group) : mode.summary;
      tallest = Math.max(tallest, probe.getBoundingClientRect().height);
    }
    probe.remove();
    node.style.minHeight = Math.ceil(tallest) + 'px';
  }
  function togglePin(group) {
    pinned = pinned === group ? null : group;
    showDetails(pinned);
  }

  bars.on('pointerenter', (event, group) => {
    if (event.pointerType !== 'touch') showDetails(group);
  }).on('pointerleave', () => showDetails(pinned))
    .on('focus', function (_, group) {
      if (this.matches(':focus-visible')) showDetails(group);
    }).on('blur', () => showDetails(pinned))
    .on('click', (_, group) => togglePin(group))
    .on('keydown', (event, group) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        togglePin(group);
      } else if (event.key === 'Escape' && pinned) {
        pinned = null;
        showDetails(null);
      }
    });

  function draw(animate) {
    const width = Math.round(plot.node().getBoundingClientRect().width);
    if (width <= 0) return;
    previousWidth = width;
    const narrow = width < 500;
    const left = narrow ? 3 : Math.min(165, Math.round(width * .255));
    const right = width - (narrow ? 52 : 62);
    const rowHeight = narrow ? 70 : 63;
    const top = 12;
    const baseline = top + rowHeight * groups.length;
    const height = baseline + 47;
    const markHeight = narrow ? 14 : 18;
    const barTop = narrow ? 32 : 16;
    const x = d3.scaleLinear().domain([0, d3.max(groups, d => d[mode.field])]).nice(4).range([left, right]);
    plot.attr('viewBox', [0, 0, width, height]).style('height', height + 'px').attr('aria-label', mode.summary);
    axis.attr('transform', 'translate(0,' + baseline + ')').call(d3.axisBottom(x)
      .ticks(narrow ? 4 : 5).tickSize(-(baseline - top)).tickPadding(8)
      .tickFormat(mode.id === 'count' ? d3.format('d') : d3.format('.1f')));
    axis.select('.domain').remove();
    axisLabel.attr('x', left).attr('y', height - 3).text(mode.axis);
    bars.attr('transform', (_, i) => 'translate(0,' + (top + i * rowHeight) + ')')
      .attr('aria-label', details);
    // Rows touch, so a pointer between two bars always belongs to one of them.
    hitTargets.attr('width', width).attr('height', rowHeight);
    names.attr('x', narrow ? left : 0).attr('y', narrow ? 16 : barTop + 3);
    populations.attr('x', narrow ? width - 2 : 0).attr('y', narrow ? 16 : barTop + 22)
      .attr('text-anchor', narrow ? 'end' : 'start');
    marks.interrupt().attr('x', left).attr('height', markHeight).attr('y', barTop);
    values.interrupt().attr('y', barTop + markHeight / 2).attr('dy', '.34em').text(d => mode.format(d[mode.field]));
    const duration = animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 420 : 0;
    const update = selection => duration ? selection.transition().duration(duration).ease(d3.easeCubicInOut) : selection;
    update(marks).attr('width', d => x(d[mode.field]) - left);
    update(values).attr('x', d => x(d[mode.field]) + 7);
    reserveReadout();
  }

  function setMode(next, animate) {
    mode = next;
    buttons.attr('aria-pressed', d => String(d.id === mode.id));
    draw(animate);
    showDetails(pinned);
  }
  buttons.on('click', (_, next) => {
    if (next === mode) return;
    setMode(next, true);
    document.dispatchEvent(new CustomEvent('city:rate', { bubbles: true, detail: { normalized: next.id === 'rate' } }));
  });
  document.addEventListener('city:rate', event => {
    const next = modes[event.detail?.normalized ? 1 : 0];
    if (mode !== next) setMode(next, false);
  });
  setMode(mode, false);
  new ResizeObserver(entries => {
    if (Math.round(entries[0].contentRect.width) !== previousWidth) draw(false);
  }).observe(plot.node());
  return {
    setMeasure(id) {
      const next = modes.find(item => item.id === id);
      if (next) setMode(next, false);
    },
    pinGroup(name) {
      const row = groups.find(item => item.income_group === name);
      if (!row) return;
      pinned = row; showDetails(row);
      bars.filter(item => item === row).node().focus({ preventScroll: true });
    },
  };
}
