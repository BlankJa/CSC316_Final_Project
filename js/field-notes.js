import { initLocalStory } from './local-story.js';

let initialized = false;

function creditLink(title, url) {
  let target;
  try { target = new URL(url); } catch { /* Render the attribution as text. */ }
  if (!target || !['https:', 'http:'].includes(target.protocol)) {
    return document.createTextNode(title);
  }
  const link = document.createElement('a');
  link.href = target.href;
  link.textContent = title;
  return link;
}

async function loadCredits(id, files) {
  const mount = document.getElementById(id);
  if (!mount) return;
  const groups = await Promise.all(files.map(async file => {
    try {
      const response = await fetch(new URL(file, import.meta.url));
      return response.ok ? await response.json() : [];
    } catch { return []; }
  }));
  const fragment = document.createDocumentFragment();
  const sources = new Map(groups.flat().map(credit => [credit.source || credit.title,credit]));
  for (const credit of sources.values()) {
    if (id === 'photo-credits' && !credit.files?.some(name =>
      name === 'fort-york.webp' || name === 'fort-york-dusk.webp')) continue;
    const line = document.createElement('p');
    const year = String(credit.date || '').slice(0, 4);
    line.append(creditLink(credit.title, credit.source), ' · ', credit.photographer,
      year ? ' (' + year + ') · ' : ' · ', creditLink(credit.license, credit.licenseUrl));
    if (credit.changes) line.append('. ', credit.changes);
    fragment.append(line);
  }
  if (!fragment.childNodes.length) fragment.append('The source credits could not load.');
  mount.replaceChildren(fragment);
}

export function initFieldNotes() {
  if (initialized) return;
  initialized = true;
  initLocalStory();
  loadCredits('photo-credits', ['../assets/photos/credits.json']);
  loadCredits('film-credits', ['../assets/film/outdoor-sources.json',
    '../assets/film/interior-sources.json',
    '../assets/film/library-approach-sources.json']);
}
