// Shared story state: the reader's guess at the door and the answers they uncover.
// Charts call announce() when a reveal happens; main.js writes it onto the bookmark.

const state = {
  guess: null,
  notes: new Set(),
};
const resetHandlers = new Set();

export function getGuess() {
  return state.guess;
}

export function setGuess(value) {
  state.guess = value;
  document.dispatchEvent(new CustomEvent('story:guess', { detail: { value } }));
}

export function announce(note) {
  if (state.notes.has(note)) return;
  state.notes.add(note);
  document.dispatchEvent(new CustomEvent('story:note', { detail: { note } }));
}

export function onReset(handler) {
  resetHandlers.add(handler);
}

export function resetStory() {
  state.guess = null;
  state.notes.clear();
  resetHandlers.forEach((handler) => handler());
  document.dispatchEvent(new CustomEvent('story:reset'));
}
