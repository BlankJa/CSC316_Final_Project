// The in-scene chart is immediately usable. Its larger view is created on first open.
import { showStoryDialog } from './dialogs.js';
import { renderGrossNet } from './charts/grossNet.js';
import { renderBudgetInset, renderRateInset } from './insets.js';
import { renderTreemap } from './charts/treemap.js';
import { libraryGroups, renderLibraryRates } from './charts/libraryRates.js';

function status(host, message, retry) {
  const wrapper = document.createElement('div');
  wrapper.className = 'lab-status';
  const text = document.createElement('p');
  text.setAttribute('role', retry ? 'alert' : 'status');
  text.textContent = message;
  wrapper.append(text);
  if (retry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Try again';
    button.addEventListener('click', retry, { once: true });
    wrapper.append(button);
  }
  host.replaceChildren(wrapper);
}

// Both budget views share one verified set of service totals. A network failure
// releases the cached request so the visible retry can fetch it again.
const csvRequests = new Map();
function loadRows(file) {
  if (!csvRequests.has(file)) {
    csvRequests.set(file, d3.csv(file, d3.autoType).catch(error => {
      csvRequests.delete(file);
      throw error;
    }));
  }
  return csvRequests.get(file);
}

function connectLab({ inset, dialogId, hostId, csv, topic, renderInset, renderFull, activate, loaded }) {
  const stage = inset ? document.getElementById(inset) : null;
  const dialog = document.getElementById(dialogId);
  const full = document.getElementById(hostId);
  if (!dialog || !full || (inset && !stage)) return;

  let chartPromise;
  let openVersion = 0;

  function chart() {
    if (!chartPromise) {
      status(full, 'Loading ' + topic + '…');
      chartPromise = loadRows(csv).then(data => renderFull(full, data)).catch(error => {
        chartPromise = null;
        throw error;
      });
    }
    return chartPromise;
  }

  async function show(detail = {}, trigger, returnLabel) {
    const version = ++openVersion;
    if (!dialog.open) {
      showStoryDialog(dialog, trigger, returnLabel);
      document.dispatchEvent(new CustomEvent('city:cue', { bubbles: true, detail: { name: 'paper' } }));
    }
    try {
      const controls = await chart();
      if (dialog.open && version === openVersion) activate(controls, detail);
    } catch (error) {
      if (dialog.open && version === openVersion) {
        chartPromise = null;
        status(full, 'The ' + topic + ' could not be loaded.', () => show(detail, trigger, returnLabel));
      }
      console.error('Chart detail could not load:', topic, error);
    }
  }

  async function loadInset() {
    status(stage, 'Loading ' + topic + '…');
    try {
      const data = await loadRows(csv);
      renderInset(stage, data, show);
      loaded?.(data);
    } catch (error) {
      status(stage, 'The ' + topic + ' could not be loaded.', loadInset);
      console.error('Chart inset could not load:', topic, error);
    }
  }

  dialog.addEventListener('close', () => { if (!dialog.open) ++openVersion; });
  return { show, ready: stage ? loadInset() : undefined };
}

export function initLabs() {
  const reading = document.getElementById('rate-reading');
  let normalized = false;
  let residentPhase = null;
  let readerChose = false;
  let groups;
  function readRate() {
    if (!reading || !groups) return;
    const [lower, , higher] = groups;
    const gap = Math.round((higher.branches_per_10k / lower.branches_per_10k - 1) * 100);
    reading.textContent = normalized
      ? 'Per resident, the order flips. The higher-income group has about ' + gap
        + '% more branches per 10,000 people than the lower-income group.'
      : 'By branch count, the lower-income group leads, ' + lower.branches + ' to ' + higher.branches + '.';
  }
  function followScroll() {
    if (!groups || residentPhase === null || readerChose || document.querySelector('dialog[open]')) return;
    const next = residentPhase === 1;
    if (next !== normalized) {
      document.dispatchEvent(new CustomEvent('city:rate', {
        bubbles: true, detail: { normalized: next, origin: 'scroll' },
      }));
    }
  }
  document.addEventListener('city:read', event => {
    const step = event.detail;
    residentPhase = step?.id === 'residents' ? step.phase : null;
    if (residentPhase === null) readerChose = false;
    else followScroll();
  });
  document.addEventListener('city:rate', event => {
    normalized = Boolean(event.detail?.normalized);
    if (event.detail?.origin !== 'scroll' && residentPhase !== null) readerChose = true;
    readRate();
  });
  // Selecting an already active button also means "keep this measure".
  document.addEventListener('click', event => {
    if (residentPhase !== null && event.target.closest?.('.inset-switch button, .library-switch button')) {
      readerChose = true;
    }
  }, true);
  // Native close events do not bubble. Catch them after the modal leaves the top layer.
  document.addEventListener('close', followScroll, true);
  const budget = connectLab({
    inset: 'budget-inset', dialogId: 'budget-lab', hostId: 'treemap-chart',
    csv: 'data/operating_budget_2025.csv', topic: 'budget chart',
    renderInset: renderBudgetInset, renderFull: renderTreemap,
    activate(controls, detail) { if (detail.service) controls.openReceipt(detail.service, false); },
  });
  const grossNet = connectLab({
    dialogId: 'gross-net-lab', hostId: 'gross-net-chart',
    csv: 'data/operating_budget_2025.csv', topic: 'gross and net budget',
    renderFull: renderGrossNet, activate(controls) { controls.setScope('all'); },
  });
  document.getElementById('compare-budget-net')?.addEventListener('click', event => {
    grossNet?.show({}, event.currentTarget, 'Return to the budget ledger');
  });
  const rates = connectLab({
    inset: 'rate-inset', dialogId: 'rates-lab', hostId: 'library-chart',
    csv: 'data/library_rates.csv', topic: 'branch comparison',
    renderInset: renderRateInset, renderFull: renderLibraryRates,
    loaded(data) { groups = libraryGroups(data); readRate(); followScroll(); },
    activate(controls, detail) {
      controls.setMeasure(detail.mode);
      if (detail.group) controls.pinGroup(detail.group);
    },
  });
  document.addEventListener('city:open-budget-receipt', event => {
    const source = document.querySelector('#gross-net-lab[open]');
    if (source && event.detail?.service) {
      const service = event.detail.service;
      // The ledger is already the parent of this comparison. Restore it once,
      // then open the matching expense receipt in that same ledger.
      source.addEventListener('close', () => {
        if (document.getElementById('budget-lab')?.open) budget?.show({ service });
      }, { once: true });
      source.close();
    }
  });
  document.addEventListener('city:open-rates-lab', event => {
    if (document.querySelector('#neighbourhood[open]')) {
      rates?.show({ group: event.detail?.group, mode: normalized ? 'rate' : 'count' },
        event.detail?.trigger || document.activeElement, 'Return to neighbourhood lookup');
    }
  });
  return Promise.all([budget?.ready, rates?.ready]);
}
