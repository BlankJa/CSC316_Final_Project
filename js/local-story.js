// Both neighbourhood counts refer to physical branches within the 158-model boundaries.
const FORT_YORK = [
  { id: '163', name: 'Fort York–Liberty Village' },
  { id: '165', name: 'Harbourfront-CityPlace' },
];
const BRANCH_DIRECTORY = 'https://tpl.ca/locations/';
const NEIGHBOURHOOD_MAP = 'https://www.toronto.ca/city-government/data-research-maps/neighbourhoods-communities/neighbourhood-profiles/find-your-neighbourhood/';
const INVENTORY = 'https://open.toronto.ca/dataset/library-branch-general-information/';
const CHOICE_STORAGE = 'city-xray.fort-york-choice';
const LOOKUP_STORAGE = 'city-xray.lookup-neighbourhood';

function playCue(name) {
  document.dispatchEvent(new CustomEvent('city:cue', { detail: { name }, bubbles: true }));
}

function priorChoice() {
  try {
    return FORT_YORK.find(({ id }) => id === sessionStorage.getItem(CHOICE_STORAGE))?.id;
  } catch {
    return undefined;
  }
}

function markDoor(mount, revisit, memory) {
  if (!mount && !revisit && !memory) return;

  let choice = priorChoice();
  let retrospective;
  let choiceStatus;

  function showChoice() {
    const name = FORT_YORK.find((place) => place.id === choice)?.name;
    if (choiceStatus) choiceStatus.textContent = name ? 'Marked. We’ll come back to this door.' : '';
    if (memory) {
      const district = 'Harbourfront-CityPlace';
      const result = `Toronto counts this door in ${district}.`;
      memory.textContent = name === district ? `Your mark was right. ${result}`
        : name ? `You marked ${name}. ${result}` : result;
      memory.hidden = false;
    }
    if (retrospective) {
      retrospective.textContent = name ? `You marked ${name} at the first door.` : '';
      retrospective.hidden = !name;
    }
  }

  if (mount) {
    mount.innerHTML = `
      <fieldset class="local-vote"><legend class="local-sr">Which neighbourhood counts Fort York branch?</legend></fieldset>
      <p class="local-vote-status" role="status"></p>`;
    const fieldset = mount.querySelector('fieldset');
    choiceStatus = mount.querySelector('[role="status"]');
    for (const { id, name } of FORT_YORK) {
      const label = document.createElement('label');
      label.className = 'local-vote-option';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'fort-york-neighbourhood';
      radio.value = id;
      radio.checked = id === choice;
      radio.addEventListener('change', () => {
        choice = id;
        try { sessionStorage.setItem(CHOICE_STORAGE, id); } catch { /* In-page choice remains available. */ }
        showChoice();
        playCue('pen');
      });
      label.append(radio, document.createTextNode(name));
      fieldset.append(label);
    }
  }

  if (revisit) {
    revisit.innerHTML = `
      <details class="local-reveal">
        <summary class="local-reveal-summary"><span>Open the address record</span><span class="local-reveal-plus" aria-hidden="true">+</span></summary>
        <div class="local-record">
          <p class="local-personal"></p>
          <p class="local-address">190 Fort York Boulevard</p>
          <p class="local-explanation">Fort York branch is counted in <strong>Harbourfront-CityPlace</strong>. The October 2026 inventory records one physical branch inside that neighbourhood and zero inside Fort York–Liberty Village.</p>
          <p class="local-record-links"><a href="https://tpl.ca/locations/FO/">Branch address</a><span aria-hidden="true"> / </span><a href="${INVENTORY}">Branch inventory</a></p>
        </div>
      </details>`;
    retrospective = revisit.querySelector('.local-personal');
    const details = revisit.querySelector('details');
    details.addEventListener('toggle', () => {
      if (details.open) playCue('reveal');
    });
  }
  showChoice();
}

async function populateLookup(mount) {
  mount.innerHTML = `
    <label class="local-prompt" for="community-select">Check your neighbourhood</label>
    <select id="community-select" class="local-select" disabled>
      <option value="">Choose a Toronto neighbourhood</option>
    </select>
    <div class="local-lookup-result" role="status" aria-atomic="true"></div>
    <button type="button" class="local-compare" aria-haspopup="dialog" aria-controls="rates-lab" hidden>Compare this income group <span aria-hidden="true">↗</span></button>
    <p class="local-lookup-links"><a href="${NEIGHBOURHOOD_MAP}">Find your neighbourhood</a><a href="${BRANCH_DIRECTORY}">Find a library near you</a></p>`;

  const selector = mount.querySelector('select');
  const result = mount.querySelector('[role="status"]');
  const compare = mount.querySelector('.local-compare');
  try {
    const url = new URL('../data/neighbourhood_branch_counts.csv', import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const rows = window.d3.csvParse(await response.text())
      .map((row) => ({
        id: row.neighbourhood_id,
        name: row.neighbourhood_name,
        count: Number(row.physical_branches),
        group: row.income_group,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'en-CA'));
    const byId = new Map(rows.map((row) => [row.id, row]));
    selector.append(...rows.map((row) => new Option(row.name, row.id)));
    selector.disabled = false;

    function renderSelection() {
      const place = byId.get(selector.value);
      result.replaceChildren();
      compare.hidden = !place?.group;
      if (!place) return;
      const count = document.createElement('strong');
      count.className = 'local-branch-count';
      count.textContent = `${place.count} ${place.count === 1 ? 'branch' : 'branches'}`;
      const summary = document.createElement('p');
      summary.className = 'local-lookup-summary';
      summary.append(count, document.createTextNode(` inside ${place.name}.`));
      const method = document.createElement('p');
      method.className = 'local-lookup-note';
      method.textContent = 'October 2026 physical branch inventory. A branch across the boundary may be closer.';
      result.append(summary);
      if (place.group) {
        const classification = document.createElement('p');
        classification.className = 'local-lookup-group';
        classification.textContent = `${place.group} income group by 2020 median household income.`;
        result.append(classification);
      }
      result.append(method);
    }

    // Native dialog navigation preserves the DOM; restore the same choice after a reload as well.
    try {
      const saved = sessionStorage.getItem(LOOKUP_STORAGE);
      if (byId.has(saved)) selector.value = saved;
    } catch { /* The active page retains its selection without storage. */ }
    renderSelection();

    selector.addEventListener('change', () => {
      renderSelection();
      try { sessionStorage.setItem(LOOKUP_STORAGE, selector.value); } catch { /* Optional storage. */ }
      playCue('mark');
    });
    compare.addEventListener('click', () => {
      const group = byId.get(selector.value)?.group;
      if (group) document.dispatchEvent(new CustomEvent('city:open-rates-lab', { detail: { group, trigger: compare } }));
    });
  } catch {
    selector.hidden = true;
    result.textContent = 'The neighbourhood counts could not load. You can still explore the official neighbourhood map and library directory below.';
  }
}

export function initLocalStory() {
  markDoor(document.querySelector('#door-choice'), document.querySelector('#door-result'),
    document.querySelector('#door-memory'));
  const lookup = document.querySelector('#local-lookup');
  if (lookup) return populateLookup(lookup);
}
