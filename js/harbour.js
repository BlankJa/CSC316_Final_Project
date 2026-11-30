// Both exposures share one 16:9 waterfront. The lens and the moving water
// inherit its crop, including when the reader pans across it on a phone.
const media = new URL('../assets/film/',import.meta.url);
const clamp = (v,low=0,high=1) => Math.min(high,Math.max(low,v));
const ease = t => { t = clamp(t); return t*t*(3-2*t); };
let stage, field, city, motion, projection;
let width = 0, height = 0, position = 0, ending, reduced = false, portrait = false;
let origin, lens, phase = 'harbour', clip = '', blocked = false, playPending = false;

function frameWorld() {
  width = stage.clientWidth;
  height = stage.clientHeight;
  const w = Math.max(width,height*16/9);
  const h = w*9/16;
  const viewCentre = width<=730 && height>width ? .718 : .69;
  const left = clamp(width*.5-w*viewCentre,width-w,0);
  field.style.width = w+'px';
  field.style.height = h+'px';
  field.style.left = left+'px';
  field.style.top = ((height-h)*.51)+'px';
  origin = null;
  compose();
}

function cameraOrigin() {
  if (position<1 && lens) return {x:clamp(lens.x,0,width),y:clamp(lens.y,0,height)};
  const rect = field.getBoundingClientRect();
  return {x:clamp(rect.left+rect.width*.755,0,width),y:clamp(rect.top+rect.height*.57,0,height)};
}

function compose() {
  if (!width || !height) return;
  const amount = position < 1 ? ease((position-.025)/.43) : 1-ease((position-(ending-.35))/.32);
  const nextPhase = amount === 0 ? 'harbour' : amount === 1 ? 'documentary' : 'iris';
  if (nextPhase === 'iris' && (!origin || phase !== 'iris')) origin = cameraOrigin();
  phase = nextPhase;
  let value = 'none';
  if (nextPhase === 'harbour') value = 'circle(0px at 50% 50%)';
  if (nextPhase === 'iris') {
    const {x,y} = origin;
    const radius = Math.hypot(Math.max(x,width-x),Math.max(y,height-y)) + 2;
    value = 'circle('+(radius*amount).toFixed(1)+'px at '+x.toFixed(1)+'px '+y.toFixed(1)+'px)';
  }
  if (stage.hasAttribute('data-art-missing')) value = 'none';
  if (clip === value) return;
  clip = value;
  projection.style.clipPath = value;
  field.parentElement.style.visibility = nextPhase === 'documentary' ? 'hidden' : 'visible';
}

function playWater() {
  if (reduced || phase === 'documentary' || document.hidden) {
    if (!motion.paused) motion.pause();
    blocked = false;
    return;
  }
  const edition = portrait ? 'mobile' : 'wide';
  if (motion.dataset.edition !== edition) {
    motion.dataset.edition = edition;
    motion.removeAttribute('data-has-frame');
    motion.src = new URL('harbour-night-'+edition+'.mp4',media);
    blocked = false;
  }
  if (!motion.paused || playPending || blocked || motion.error) return;
  playPending = true;
  motion.play().catch(e => { if (e.name !== 'AbortError') blocked = true; }).finally(() => {
    playPending = false;
    if (phase === 'documentary' || document.hidden || reduced) motion.pause();
  });
}

export function positionHarbour(p,still,mobile) {
  if (!stage) return;
  position = p;
  reduced = still;
  portrait = mobile;
  compose();
  playWater();
}

export function initHarbour(endingPosition) {
  ending = endingPosition;
  stage = document.getElementById('city-film');
  field = document.getElementById('harbour-field');
  city = document.getElementById('harbour-city');
  motion = document.getElementById('harbour-motion');
  projection = document.getElementById('journey-projection');
  const checkArt = () => {
    stage.toggleAttribute('data-art-missing', !city.naturalWidth);
    compose();
  };
  city.addEventListener('error',checkArt);
  city.addEventListener('load',checkArt);
  if (city.complete) checkArt();
  motion.addEventListener('loadeddata',() => motion.setAttribute('data-has-frame',''));
  motion.addEventListener('error',() => motion.removeAttribute('data-has-frame'));
  document.addEventListener('city:optic-position',e => {
    const {x,y} = e.detail || {};
    if (Number.isFinite(x) && Number.isFinite(y)) lens = {x,y};
  });
  window.addEventListener('pointerdown',() => { blocked = false; playWater(); },{passive:true});
  document.addEventListener('visibilitychange',playWater);
  frameWorld();
  new ResizeObserver(frameWorld).observe(stage);
}
