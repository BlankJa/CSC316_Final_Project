// music, waterfront, electric rail, reading room. Stations inherit a little
// of the previous space, so the sound opens the next door before the cut.
const STEMS = ['music', 'waterfront', 'tram', 'room'];
const SCENE_LEVELS = {
  water:    [.77, .48, .00, .00],
  glass:    [.66, .21, .10, .11],
  coverage: [.43, .07, .05, .10],
  tracks:   [.58, .06, .64, .00],
  ledger:   [.37, .00, .08, .18],
  net:      [.37, .00, .02, .14],
  atrium:   [.59, .00, .00, .54],
  residents:[.38, .00, .00, .20],
  door:     [.55, .24, .06, .18],
  ending:   [.56, .35, .00, .05],
};

const AUDIO_FILES = {
  music: 'after-dark.mp3',
  waterfront: 'street-air.mp3',
  tram: 'queens-quay.mp3',
  room: 'reading-room.mp3',
  paper: 'paper.mp3',
  pen: 'pencil.mp3',
  reveal: 'reveal.mp3',
  mark: 'mark.mp3',
};

const CUE_LEVELS = { paper: .88, pen: .86, reveal: .78, mark: .80 };
let initialized = false;

export function initAudio() {
  const button = document.getElementById('sound-toggle');
  if (initialized || !button) return;
  initialized = true;

  const label = button.querySelector('[data-sound-label]');
  const musicChoice = document.getElementById('music-enabled');
  const effectsChoice = document.getElementById('effects-enabled');
  const AudioEngine = window.AudioContext || window.webkitAudioContext;

  let enabled = false;
  let inForeground = !document.hidden;
  let fromScene = 'water';
  let toScene = 'water';
  let progress = 0;
  let hasContinuousMix = false;
  let context;
  let buses;
  let suspendTimer;
  let activeCue;
  let lastCueTime = -Infinity;
  const buffers = new Map();
  const loadingLoops = new Set();
  const loops = new Map();
  const targets = new WeakMap();

  function setButton(text) {
    button.setAttribute('aria-pressed', String(enabled));
    if (label) label.textContent = text;
  }

  setButton('Sound off');
  if (!AudioEngine) {
    button.disabled = true;
    setButton('Sound unavailable');
    return;
  }

  const musicOn = () => !musicChoice || musicChoice.checked;
  const effectsOn = () => !effectsChoice || effectsChoice.checked;
  const audible = () => enabled && inForeground && !document.hidden;

  function buildMixer() {
    context = new AudioEngine();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    buses = { master };
    for (const name of [...STEMS, 'effects']) {
      const level = context.createGain();
      level.gain.value = 0;
      level.connect(master);
      buses[name] = level;
    }
  }

  function fade(gainNode, value, seconds) {
    if (Math.abs((targets.get(gainNode) ?? -1) - value) < .0005) return;
    targets.set(gainNode, value);
    gainNode.gain.setTargetAtTime(value, context.currentTime, seconds);
  }

  function mix() {
    if (!context) return;
    const from = SCENE_LEVELS[fromScene], to = SCENE_LEVELS[toScene];
    // The score is one continuous source. The three uncorrelated rooms use
    // equal-power fades to avoid a perceived gap halfway between photographs.
    const music = from[0] + (to[0] - from[0]) * progress;
    fade(buses.music, musicOn() ? music : 0, .15);
    for (let i = 1; i < STEMS.length; i++) {
      let level = Math.sqrt((1 - progress) * from[i] ** 2 + progress * to[i] ** 2);
      if (fromScene === 'net' && toScene === 'atrium') {
        // Air from Yonge Street leaks through the entrance before the interior
        // absorbs it. Retracing the camera route retraces the acoustic space.
        const threshold = Math.exp(-((progress-.57)**2)/.031);
        if (STEMS[i] === 'waterfront') level += .32*threshold;
        if (STEMS[i] === 'room') level *= 1-.65*threshold;
      }
      fade(buses[STEMS[i]], effectsOn() ? level : 0, .13);
    }
    fade(buses.effects, effectsOn() ? 1 : 0, .025);
  }

  function getBuffer(name) {
    if (buffers.has(name)) return buffers.get(name);
    const path = new URL('../assets/audio/' + AUDIO_FILES[name], import.meta.url);
    const pending = fetch(path)
      .then(response => {
        if (!response.ok) throw new Error('Audio response ' + response.status);
        return response.arrayBuffer();
      })
      .then(bytes => context.decodeAudioData(bytes))
      .catch(error => {
        buffers.delete(name);
        throw error;
      });
    buffers.set(name, pending);
    return pending;
  }

  async function ensureLoop(name) {
    if (loops.has(name) || loadingLoops.has(name)) return;
    loadingLoops.add(name);
    try {
      const buffer = await getBuffer(name);
      if (!audible()) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.connect(buses[name]);
      // Each stem starts at its own beginning. A muted or suspended running
      // source keeps its phase when the reader returns to the page.
      source.start();
      loops.set(name, source);
    } catch {
      // A failed asset is retryable on the next explicit sound interaction.
    } finally {
      loadingLoops.delete(name);
    }
  }

  function syncPlayback() {
    clearTimeout(suspendTimer);
    if (!context) return;

    mix();
    if (!audible()) {
      fade(buses.master, 0, .024);
      if (activeCue) {
        try { activeCue.stop(context.currentTime + .16); } catch { /* Already finished. */ }
        activeCue = undefined;
      }
      suspendTimer = setTimeout(() => {
        if (!audible() && context.state === 'running') context.suspend().catch(() => {});
      }, 160);
      return;
    }

    // The first resume happens in the click handler, before any fetch/await.
    context.resume().then(() => {
      if (!audible()) return;
      fade(buses.master, .88, .10);
      if (musicOn()) ensureLoop('music');
      if (effectsOn()) {
        for (const name of STEMS.slice(1)) ensureLoop(name);
        // Decode the short transients now so the first deliberate reveal is
        // synchronised with its visual even on a slow connection.
        for (const name of Object.keys(CUE_LEVELS)) getBuffer(name).catch(() => {});
      }
    }).catch(() => {
      if (enabled && inForeground && !document.hidden) {
        enabled = false;
        setButton('Sound off');
      }
    });
  }

  async function playCue(name,volume = 1) {
    if (!Object.hasOwn(CUE_LEVELS, name) || !context || !audible() || !effectsOn()) return;
    const requestedAt = performance.now();
    if (requestedAt - lastCueTime < 370) return;
    lastCueTime = requestedAt;
    try {
      const buffer = await getBuffer(name);
      if (performance.now() - requestedAt > 340 || !audible() || !effectsOn() ||
          context.state !== 'running') return;
      // Avoid stacking paper and confirmation on fast repeated interactions.
      if (activeCue) return;
      const source = context.createBufferSource();
      const level = context.createGain();
      source.buffer = buffer;
      level.gain.value = CUE_LEVELS[name]*volume;
      source.connect(level);
      level.connect(buses.effects);
      activeCue = source;
      source.onended = () => {
        if (activeCue === source) activeCue = undefined;
        source.disconnect();
        level.disconnect();
      };
      source.start();
    } catch { /* The visual interaction always works without a decoded cue. */ }
  }

  function onChoiceChange() {
    if (!musicOn() && !effectsOn()) {
      enabled = false;
      setButton('Sound off');
    }
    syncPlayback();
  }

  button.addEventListener('click', () => {
    if (!context) {
      try { buildMixer(); } catch {
        button.disabled = true;
        setButton('Sound unavailable');
        return;
      }
    }
    enabled = !enabled;
    if (enabled) {
      inForeground = !document.hidden;
      if (!musicOn() && !effectsOn()) {
        if (musicChoice) musicChoice.checked = true;
        if (effectsChoice) effectsChoice.checked = true;
      }
    }
    setButton(enabled ? 'Sound on' : 'Sound off');
    syncPlayback();
  });
  musicChoice?.addEventListener('change', onChoiceChange);
  effectsChoice?.addEventListener('change', onChoiceChange);

  document.addEventListener('city:mix', event => {
    const { from, to, t } = event.detail || {};
    if (!Object.hasOwn(SCENE_LEVELS, from) || !Object.hasOwn(SCENE_LEVELS, to) ||
        !Number.isFinite(t)) return;
    const phase = Math.max(0, Math.min(1, t));
    // A sound can bring a place into earshot before its first visible frame.
    // The rail motor enters early along Queens Quay; indoor air leads the
    // threshold; the harbour returns before the closing skyline.
    const lead = to === 'tracks' ? .26 : to === 'atrium' ? .17 : to === 'ending' ? .19 : 0;
    const next = phase + lead * Math.sin(Math.PI * phase);
    // The cover clears the shelf in this forward-moving shot. Fast seeks and
    // directly opening a chapter are silent.
    if (from==='atrium' && from===fromScene && to===toScene &&
        progress<.93 && next>=.93 && next-progress<.06) playCue('paper',.27);
    hasContinuousMix = true;
    if (fromScene === from && toScene === to && progress === next) return;
    fromScene = from;
    toScene = to;
    progress = next;
    if (audible()) mix();
  });
  document.addEventListener('city:scene', event => {
    const id = event.detail?.id;
    // The same midpoint can also announce a new chapter to assistive tech.
    // Its discrete announcement must never snap an in-flight acoustic fade.
    if (hasContinuousMix || !Object.hasOwn(SCENE_LEVELS, id)) return;
    fromScene = toScene = id;
    progress = 0;
    if (audible()) mix();
  });
  document.addEventListener('city:cue', event => playCue(event.detail?.name));

  function setForeground(value) {
    if (inForeground === value) return;
    inForeground = value;
    syncPlayback();
  }
  document.addEventListener('visibilitychange', () => setForeground(!document.hidden));
  window.addEventListener('blur', () => setForeground(false));
  window.addEventListener('focus', () => setForeground(!document.hidden));
  window.addEventListener('pagehide', () => setForeground(false));
  window.addEventListener('pageshow', () => setForeground(!document.hidden));
}
