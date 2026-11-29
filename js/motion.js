// The Toronto footage is the camera. This small location survey briefly shares its
// frame when the story asks which side of a boundary counts, and where the tram goes.
import { neighbouringAreas, sharedBoundary, harbourfrontLine } from './route-geometry.js';

const fortYork = [-79.40039, 43.63923];
const cityHall = [-79.38383, 43.65337];
const metresLat = 111132;
const metresLon = 111320 * Math.cos(fortYork[1] * Math.PI / 180);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));
const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};
const local = ([lon, lat]) => [(lon - fortYork[0]) * metresLon, (lat - fortYork[1]) * metresLat];
const hall = local(cityHall);

function measuredLine(coordinates) {
  const points = coordinates.map(local);
  const distance = [0];
  for (let i = 1; i < points.length; i++) {
    distance.push(distance[i - 1] + Math.hypot(points[i][0] - points[i-1][0], points[i][1] - points[i-1][1]));
  }
  return { points, distance, length: distance[distance.length-1] };
}

const districts = neighbouringAreas.map(area => ({ ...area, ring: measuredLine(area.outline) }));
const boundary = measuredLine(sharedBoundary);
const tram = measuredLine(harbourfrontLine);
// Begin at the point on the measured street boundary nearest the branch doorway.
let doorwayDistance = Infinity;
let doorwayFraction = 0;
for (let i = 1; i < boundary.points.length; i++) {
  const [ax,ay] = boundary.points[i - 1], [bx,by] = boundary.points[i];
  const dx = bx - ax, dy = by - ay;
  const t = clamp(-(ax*dx + ay*dy) / Math.max(1, dx*dx + dy*dy));
  const distance = Math.hypot(ax + dx*t, ay + dy*t);
  if (distance < doorwayDistance) {
    doorwayDistance = distance;
    doorwayFraction = mix(boundary.distance[i - 1], boundary.distance[i], t) / boundary.length;
  }
}

function along(line, fraction) {
  if (!line.points.length) return [0,0];
  const distance = clamp(fraction) * line.length;
  let i = 1;
  while (i < line.points.length && line.distance[i] < distance) i++;
  if (i === line.points.length) return line.points[i - 1];
  const t = (distance - line.distance[i - 1]) / Math.max(.0001, line.distance[i] - line.distance[i - 1]);
  return [mix(line.points[i - 1][0], line.points[i][0], t), mix(line.points[i - 1][1], line.points[i][1], t)];
}

function stationReceipt(world) {
  const paper = world.querySelector('[data-prop="receipt"]');
  const face = paper?.querySelector('picture') || paper?.querySelector('img');
  if (!paper || !face || paper.querySelector('.receipt-turn')) return paper;
  const turn = document.createElement('div');
  turn.className = 'receipt-turn';
  const reverse = document.createElement('div');
  reverse.className = 'receipt-reverse';
  reverse.innerHTML = '<small>Toronto · 2025</small><strong>Net operating<br>budget</strong>' +
    '<span>Toronto Public Library<b>$247.1M</b></span>' +
    '<span>Children’s Services<b>$94.8M</b></span><small>CAD · after revenue</small>';
  paper.append(turn);
  turn.append(face, reverse);
  return paper;
}

let stage;

function init() {
  const world = document.getElementById('world');
  if (!world) return;
  const canvas = world.querySelector('#city-route');
  let ctx;
  try { ctx = canvas?.getContext('2d', { alpha: true }); } catch { /* Reading and the film continue. */ }
  const surface = { world, canvas, ctx, paper: stationReceipt(world), w: 0, h: 0, pixel: 0,
    last: -1, reduced: false, hadMap: false, choice: '', paperOpacity: null };
  try { surface.choice = sessionStorage.getItem('city-xray.fort-york-choice') || ''; } catch { /* Optional recollection. */ }
  function invalidate() {
    if (stage !== surface || surface.last < 0) return;
    const p = surface.last;
    surface.last = -1;
    paintWorld(p, surface.reduced);
  }
  function resize(width, height) {
    if (!canvas || !ctx || !width || !height) return;
    const pixel = Math.min(window.devicePixelRatio || 1, 2);
    if (surface.w === width && surface.h === height && surface.pixel === pixel) return;
    surface.w = width;
    surface.h = height;
    surface.pixel = pixel;
    canvas.width = Math.round(width * pixel);
    canvas.height = Math.round(height * pixel);
    invalidate();
  }
  const measure = () => { if (canvas) resize(canvas.clientWidth, canvas.clientHeight); };
  const observer = canvas && typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
    if (entries[0]) resize(entries[0].contentRect.width, entries[0].contentRect.height);
  }) : null;
  if (observer) observer.observe(canvas);
  else window.addEventListener?.('resize', measure);
  measure();
  function choice(event) {
    if (event.target?.name !== 'fort-york-neighbourhood') return;
    surface.choice = event.target.value;
    invalidate();
  }
  document.addEventListener('change', choice);
  surface.dispose = () => {
    observer?.disconnect();
    if (!observer) window.removeEventListener?.('resize', measure);
    document.removeEventListener('change', choice);
  };
  return surface;
}

function camera(p, w, h) {
  // The same camera keeps both districts in geographic registration as it moves
  // down Bathurst to the waterfront. North stays towards the top of the film.
  const wide = smooth(1.55, 2.49, p);
  const transit = smooth(2.47, 3.58, p);
  const civic = smooth(3.40, 3.92, p);
  const onLine = along(tram, smooth(2.63, 3.60, p));
  const cx = mix(mix(-35, onLine[0], transit * .72), hall[0], civic * .58);
  const cy = mix(mix(10, onLine[1], transit * .72), hall[1], civic * .58);
  const angle = mix(-.105, .045, transit);
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const span = mix(mix(630, 1780, wide), 2800, transit);
  const px = Math.min(w, h * 1.7) / span;
  return {
    px,
    project([x, y]) {
      const dx = x - cx, dy = y - cy;
      return [w * .49 + (dx * cosine - dy * sine) * px,
        h * .51 - (dx * sine + dy * cosine) * px * mix(.88, .82, transit)];
    }
  };
}

function linePath(ctx, line, project, start = 0, end = 1) {
  if (line.points.length < 2 || end <= start) return;
  const from = clamp(start) * line.length, until = clamp(end) * line.length;
  ctx.beginPath();
  ctx.moveTo(...project(along(line, start)));
  for (let i = 1; i < line.points.length; i++) {
    if (line.distance[i] <= from) continue;
    if (line.distance[i] >= until) break;
    ctx.lineTo(...project(line.points[i]));
  }
  ctx.lineTo(...project(along(line, end)));
  ctx.stroke();
}

// Light linework over a bright photograph needs the same dark casing as the scale bar.
function casedPath(ctx, line, project, width, colour, alpha, start = 0, end = 1) {
  if (alpha < .01) return;
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(22,19,17,.78)';
  ctx.lineWidth = width + 2.6;
  linePath(ctx, line, project, start, end);
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  linePath(ctx, line, project, start, end);
}

function label(ctx, words, x, y, align, opacity, compact) {
  if (opacity < .01) return;
  ctx.globalAlpha = opacity;
  ctx.textAlign = align;
  ctx.font = '600 ' + (compact ? 12 : 14) + 'px system-ui, sans-serif';
  ctx.lineWidth = compact ? 4 : 4.6;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(18,15,13,.94)';
  ctx.fillStyle = '#fbf6ef';
  words.forEach((s, i) => {
    const baseline = y + i * (compact ? 14 : 16);
    ctx.strokeText(s, x, baseline);
    ctx.fillText(s, x, baseline);
  });
}

function marker(ctx, point, radius, alpha, fill) {
  if (alpha < .01) return;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(point[0], point[1], radius, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#282520';
  ctx.lineWidth = 1.4;
  ctx.fill();
  ctx.stroke();
}

function drawSurvey(s, p, reduced) {
  const { ctx, canvas, w, h, pixel } = s;
  if (!ctx || !w || !h) return;
  const approach = reduced ? (Math.round(p) === 2 || Math.round(p) === 3 || (s.choice && Math.round(p) === 1) ? 1 : 0) :
    smooth(s.choice ? .77 : 1.26, s.choice ? 1.01 : 1.68, p) * (1 - smooth(3.56, 3.90, p));
  if (approach < .003) {
    if (s.hadMap) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.style.visibility = 'hidden';
      s.hadMap = false;
    }
    return;
  }
  if (!s.hadMap) canvas.style.visibility = 'visible';
  s.hadMap = true;
  const scene = reduced ? Math.round(p) : p;
  const { px, project } = camera(scene, w, h);
  const rail = smooth(2.49, 3.30, scene);
  const localAlpha = 1 - smooth(2.50, 3.14, scene);
  const compact = w < 440;
  ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(18,15,13,.78)';
  ctx.shadowBlur = 2.5 * pixel;

  // A soft shade around the survey separates it from the glass and paint behind it.
  const pin = project([0,0]);
  const shade = approach * mix(1, .7, rail);
  if (shade > .01) {
    const reach = Math.min(w, h) * mix(.55, .8, rail);
    const field = ctx.createRadialGradient(pin[0], pin[1], 0, pin[0], pin[1], reach);
    field.addColorStop(0, 'rgba(18,15,13,.56)');
    field.addColorStop(.4, 'rgba(18,15,13,.38)');
    field.addColorStop(.75, 'rgba(18,15,13,.12)');
    field.addColorStop(1, 'rgba(18,15,13,0)');
    ctx.globalAlpha = shade;
    ctx.fillStyle = field;
    ctx.fillRect(pin[0] - reach, pin[1] - reach, reach * 2, reach * 2);
  }
  for (const area of districts) {
    const selected = s.choice === area.id;
    casedPath(ctx, area.ring, project, selected ? 2 : 1.4, selected ? '#e0ad72' : '#ece5dc',
      approach * localAlpha * (selected ? .95 : .62));
  }
  // Trace only the real shared boundary. The reader decides where the branch belongs.
  const first = smooth(1.28, 1.98, scene);
  casedPath(ctx, boundary, project, 2.4, '#ecccab', approach * localAlpha,
    mix(doorwayFraction, 0, first), mix(doorwayFraction, 1, first));
  marker(ctx, pin, 5, approach * localAlpha, '#f1d7b6');
  const boundaryNames = smooth(1.76, 1.99, scene) * localAlpha * approach;
  label(ctx, ['Fort York–', 'Liberty Village'], pin[0] - 16, pin[1] + 10, 'right', boundaryNames, compact);
  label(ctx, ['Harbourfront–', 'CityPlace'], pin[0] + 16, pin[1] + 24, 'left', boundaryNames, compact);
  label(ctx, ['Fort York Branch'], pin[0], pin[1] - 14, 'center', approach * localAlpha, compact);

  if (tram.points.length > 1 && rail > .003) {
    casedPath(ctx, tram, project, 1.4, '#e6ded5', approach * rail * .7);
    const travelled = smooth(2.62, 3.61, scene);
    casedPath(ctx, tram, project, 2.8, '#dcaa85', approach * rail, 0, travelled);
    const tracking = project(along(tram, travelled));
    marker(ctx, tracking, 3.6, approach * rail, '#f0e1d2');
    label(ctx, ['509 Harbourfront'], tracking[0] - 5, tracking[1] - 13, 'right', approach * rail, compact);
    const terminal = project(tram.points.at(-1));
    const atUnion = smooth(3.43,3.68,scene)*approach;
    marker(ctx, terminal, 3.2, atUnion, '#f0e1d2');
    label(ctx, ['Union Station'], terminal[0]-5,terminal[1]+17,'right',atUnion,compact);
    const civic = smooth(3.38, 3.64, scene) * approach;
    const centre = project(hall);
    marker(ctx, centre, 3.3, civic, '#f4efe7');
    label(ctx, ['City Hall'], centre[0] + 8, centre[1] - 4, 'left', civic, compact);
  }
  // A single measured scale distinguishes the map from the photographed view.
  const bar = px * (rail > .65 ? 500 : 200);
  const x = w * .23, y = h * .77;
  ctx.globalAlpha = approach;
  ctx.beginPath(); ctx.moveTo(x, y - 4); ctx.lineTo(x, y); ctx.lineTo(x + bar, y); ctx.lineTo(x + bar, y - 4);
  ctx.strokeStyle = '#282520';
  ctx.lineWidth = 3.3;
  ctx.stroke();
  ctx.strokeStyle = '#eee6dd';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  label(ctx, [rail > .65 ? '500 m' : '200 m'], x + bar / 2, y - 5, 'center', approach, compact);
  ctx.globalAlpha = 1;
}

// A library receipt starts at the library's own rectangle in the ledger.
// Both ends are measured in the current layout, including the portrait edition.
function receiptHandoff(s,p,reduced) {
  const paper=s.paper;
  if (reduced || p<4.10 || p>=4.91) {
    if (s.flight) {
      paper.style.removeProperty('--slip-x');
      paper.style.removeProperty('--slip-y');
      paper.style.removeProperty('--slip-scale');
      paper.style.removeProperty('--slip-angle');
      s.flight=null;
    }
    return;
  }
  if (!s.flight || s.flight.width!==innerWidth || s.flight.height!==innerHeight) {
    const tile=document.querySelector('#budget-inset [data-rank="8"]');
    if (!tile || !paper.offsetWidth) return;
    const cell=tile.getBoundingClientRect();
    if (cell.width<1 || cell.height<1) return;
    s.flight={
      width:innerWidth, height:innerHeight,
      dx: cell.left+cell.width/2-paper.offsetLeft,
      dy: cell.top+cell.height/2-paper.offsetTop,
      scale:clamp(Math.min(cell.width/paper.offsetWidth,cell.height/Math.max(1,paper.offsetHeight)),.055,.33),
    };
  }
  const t=smooth(4.14,4.85,p), rest=1-t;
  paper.style.setProperty('--slip-x',(s.flight.dx*rest).toFixed(2)+'px');
  paper.style.setProperty('--slip-y',(s.flight.dy*rest).toFixed(2)+'px');
  paper.style.setProperty('--slip-scale',mix(s.flight.scale,1,t).toFixed(4));
  paper.style.setProperty('--slip-angle',(3*t).toFixed(2)+'deg');
}

/** Paint an absolute story position. The native film has its own playback clock;
 * nothing here cuts, replaces, crops or moves its images. */
export function paintWorld(progress = 0, reduced = false) {
  if (!stage?.world.isConnected) {
    stage?.dispose();
    stage = init();
  }
  if (!stage) return;
  const p = clamp(Number.isFinite(progress) ? progress : 0, 0, 9);
  if (stage.last === p && stage.reduced === reduced) return;
  stage.last = p;
  if (reduced !== stage.reduced) stage.world.dataset.still = String(Boolean(reduced));
  stage.reduced = reduced;
  drawSurvey(stage, p, reduced);
  if (stage.paper) {
    receiptHandoff(stage,p,reduced);
    const opacity = reduced ? Number(Math.round(p) === 5) :
      smooth(4.15, 4.36, p) * (1 - smooth(5.22, 5.54, p));
    if (opacity !== stage.paperOpacity) {
      stage.paper.style.opacity = opacity.toFixed(3);
      stage.paper.style.visibility = opacity > .002 ? 'visible' : 'hidden';
      stage.paperOpacity = opacity;
    }
  }
}
