// Linked data views keep their source selection, scroll position and opener.
const trail = [];
const defaultCloseLabels = new WeakMap();
let beforeOpen;

function mount(frame) {
  const { dialog, returnLabel } = frame;
  const close = dialog.querySelector('[data-close]');
  if (close) {
    if (!defaultCloseLabels.has(close)) defaultCloseLabels.set(close, close.getAttribute('aria-label'));
    close.setAttribute('aria-label', returnLabel || defaultCloseLabels.get(close) || 'Close');
  }
  dialog.showModal();
  document.querySelectorAll('[data-open="' + dialog.id + '"]').forEach(button => button.setAttribute('aria-expanded', 'true'));
}

// An ordinary drawer link replaces the current drawer. A linked chart can
// return to the exact row or lookup result that opened the next view.
export function showStoryDialog(dialog, trigger = document.activeElement, returnLabel = '') {
  if (!dialog || dialog.open) return;
  beforeOpen?.();
  const previous = trail.at(-1);
  if (previous?.dialog.open) {
    previous.scrollTop = previous.dialog.scrollTop;
    previous.dialog.close();
    if (!returnLabel) {
      trigger = trail[0].trigger;
      trail.length = 0;
    }
  } else {
    trail.length = 0;
  }
  const frame = { dialog, trigger, returnLabel, scrollTop: 0 };
  trail.push(frame);
  mount(frame);
  dialog.querySelector('[data-close]')?.focus({ preventScroll: true });
}

// Browser Back can leave a deep link while its lookup or a linked chart is open.
export function closeStoryDialogs() {
  trail.length = 0;
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
}

export function initDialogs(stopJourney) {
  beforeOpen = stopJourney;
  document.addEventListener('click', event => {
    const close = event.target.closest('[data-close]');
    if (close) { close.closest('dialog')?.close(); return; }
    const trigger = event.target.closest('[data-open]');
    if (trigger) showStoryDialog(document.getElementById(trigger.dataset.open), trigger);
  });

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      // Native close events are queued. Switching views can reopen a dialog
      // before its previous close event is delivered.
      if (dialog.open) return;
      document.querySelectorAll('[data-open="' + dialog.id + '"]').forEach(button => button.setAttribute('aria-expanded', 'false'));
      if (trail.at(-1)?.dialog !== dialog) return;
      const { trigger } = trail.pop();
      const previous = trail.at(-1);
      if (previous) {
        mount(previous);
        previous.dialog.scrollTop = previous.scrollTop;
      }
      if (trigger?.isConnected && !trigger.closest('[inert], dialog:not([open])')) trigger.focus({ preventScroll: true });
    });
  }
}
