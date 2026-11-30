// Numbered stops address the same picture in the landscape and portrait edits.
import { initHarbour, positionHarbour } from './harbour.js';
import { ReelPlayer } from './reel-player.js';

const root = new URL('../assets/film/',import.meta.url);
const ids = [...document.querySelectorAll('[data-beat]')].map(section => section.dataset.beat);
const portrait = matchMedia('(max-width:730px) and (orientation:portrait)');
const clamp = (n,min,max) => Math.min(max,Math.max(min,n));
let stage, player, edit, poster, posterSource, render;
let requested = 0, pace = 1, reduced = false, stillId = null, stamp = '', lastFocus = '';

function address(file) {
  const url = new URL(file,root);
  if (stamp) url.searchParams.set('edit',stamp);
  return url.href;
}

function setFocus(focus) {
  if (focus === lastFocus) return;
  stage.style.setProperty('--film-subject',focus);
  lastFocus = focus;
}

function showStill(id) {
  const key = edit?.stops[ids.indexOf(id)];
  setFocus(!portrait.matches && key ? (key.focus*100).toFixed(2)+'%' : '50%');
  if (id === stillId) return;
  stillId = id;
  posterSource.srcset = address('stills/'+id+'-mobile.webp');
  poster.src = address('stills/'+id+'-wide.webp');
}

function frameAt(p) {
  const i = Math.floor(p), a = edit.stops[i], b = edit.stops[Math.min(i+1,ids.length-1)];
  return a.time+(b.time-a.time)*(p-i);
}

export function travelSeconds(from,to) {
  return edit ? Math.abs(frameAt(to)-frameAt(from)) : 0;
}

function interval(keys,time) {
  let i = 0;
  while (i<keys.length-2 && time>=keys[i+1].time) i++;
  const a = keys[i], b = keys[i+1];
  return {i,a,b,t:clamp((time-a.time)/(b.time-a.time),0,1)};
}

function present(time,failed=false,arrived=false) {
  const {i,t} = interval(edit.stops,time);
  const p = i+t;
  if (failed) showStill(ids[Math.round(p)]);
  let focus = '50%';
  if (!portrait.matches && edit.focusKeys?.length>1) {
    const {a,b,t} = interval(edit.focusKeys,time);
    focus = (100*(a.x+(b.x-a.x)*t*t*(3-2*t))).toFixed(2)+'%';
  }
  setFocus(focus);
  positionHarbour(p,failed || reduced,portrait.matches);
  // Captions, geographic ink and sound follow the presented film. A slow
  // decoder can never leave the next headline hanging over the previous shot.
  render(p,{arrived,failed});
}

function loadEdition() {
  const name = portrait.matches ? 'toronto-journey-mobile' : 'toronto-journey';
  player.load(address(name+'-48.mp4'),address(name+'-48-reverse.mp4'),
    address(name+'.mp4'),edit.duration,portrait.matches);
}

export function canPlayJourney() {
  return !!edit && !!player?.available();
}

export function brakeFilm() {
  if (!canPlayJourney()) return false;
  const {i,t} = interval(edit.stops,player.brake());
  requested = i+t;
  return true;
}

export function positionFilm(value,still,mode='play',speed=1) {
  requested = clamp(value,0,ids.length-1);
  reduced = still;
  pace = speed;
  if (!player || !edit) {
    if (poster && posterSource) showStill(ids[Math.round(requested)]);
    positionHarbour(requested,still,portrait.matches);
    return false;
  }
  if (still) {
    player.sleep();
    delete stage.dataset.ready;
    showStill(ids[Math.round(requested)]);
    positionHarbour(requested,true,portrait.matches);
    return false;
  }
  loadEdition();
  if (mode==='jump') {
    positionHarbour(requested,reduced,portrait.matches);
    showStill(ids[Math.round(requested)]);
    delete stage.dataset.ready;
  }
  player.setTarget(frameAt(requested),mode!=='play',pace);
  return mode!=='jump' && stage.hasAttribute('data-ready');
}

export async function initFilm(presentStory) {
  stage = document.getElementById('city-film');
  poster = document.getElementById('waterfront-poster');
  posterSource = stage?.querySelector('picture source');
  const forward = document.getElementById('travel-film');
  const reverse = document.getElementById('return-film');
  if (!forward || !reverse || !posterSource) return;
  render = presentStory;
  initHarbour(ids.length - 1);
  try {
    const response = await fetch(new URL('edit.json',root));
    if (!response.ok) return;
    const modified = response.headers.get('last-modified');
    const sequence = await response.json();
    if (sequence.stops?.length!==ids.length || !Number.isFinite(sequence.duration)
      || sequence.stops.some((stop,i)=>stop.id!==ids[i] || !Number.isFinite(stop.time)
      || (i>0 && stop.time<=sequence.stops[i-1].time))) return;
    stamp = modified ? String(Date.parse(modified)) : '';
    // Enter the documentary on an illuminated tower window. The illustrated
    // harbour already supplies the establishing view at both ends of the trip.
    const tower = sequence.cuts?.find(shot => shot.source === 'waterfront-tower-deck.mp4');
    const waterfront = sequence.cuts?.find(shot => shot.shot === 'Return to the waterfront');
    if (tower && waterfront && sequence.fps > 0) {
      sequence.stops[0].time = (tower.firstFrame + 9) / sequence.fps;
      sequence.stops.at(-1).time = (waterfront.firstFrame + 5) / sequence.fps;
    }
    edit = sequence;
  } catch { return; }
  player = new ReelPlayer(stage,forward,reverse,present);
  portrait.addEventListener('change',() => {
    if (reduced || player.lastPresentation < 0) {
      positionFilm(requested,reduced,'jump',pace);
      return;
    }
    // Register the new crop on the frame actually seen before rotating.
    const from = player.lastPresentation;
    const {i,t} = interval(edit.stops,from);
    showStill(ids[Math.round(i+t)]);
    loadEdition();
    player.setTarget(from,true,pace);
    player.setTarget(frameAt(requested),false,pace);
  });
  positionFilm(requested,reduced);
}
