const MAGNIFICATION = 1.60;
const LANDMARKS = [
  { x: .758, y: .573, caption: 'Stacks of copper coins fill the windows of the stepped tower.' },
  { x: .799, y: .644, caption: 'Paper bands hold bundles of banknotes together on the counter.' },
  { x: .853, y: .621, caption: 'One tower over, books line the shelves beside a reading desk.' },
];
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const ready = image => image?.complete && image.naturalWidth > 0;
let initialized = false;

// Destination coordinates are in screen pixels. Intersect before drawing so
// a lens at a frame edge still looks through the point under the reader's finger.
function drawRegion(ctx, source, region, left, top, size, clipTop = -Infinity) {
  const span = size / MAGNIFICATION;
  const x1 = Math.max(left, region.x);
  const y1 = Math.max(top, region.y, clipTop);
  const x2 = Math.min(left + span, region.x + region.w);
  const y2 = Math.min(top + span, region.y + region.h);
  if (x2 <= x1 || y2 <= y1) return;
  const sw = source.videoWidth || source.naturalWidth;
  const sh = source.videoHeight || source.naturalHeight;
  if (!sw || !sh) return;
  const scaleX = sw / region.w, scaleY = sh / region.h;
  ctx.drawImage(source, (x1-region.x)*scaleX, (y1-region.y)*scaleY,
    (x2-x1)*scaleX, (y2-y1)*scaleY, (x1-left)*MAGNIFICATION, (y1-top)*MAGNIFICATION,
    (x2-x1)*MAGNIFICATION, (y2-y1)*MAGNIFICATION);
}

export function initOpeningOptic() {
  const lens = document.getElementById('opening-optic');
  const field = document.getElementById('harbour-field');
  const view = document.getElementById('city-film');
  const screen = document.getElementById('screen');
  const city = document.getElementById('harbour-city');
  const water = document.getElementById('harbour-motion');
  const button = document.getElementById('hero-inspect');
  const caption = document.getElementById('optic-discovery');
  const canvas = lens?.querySelector('canvas');
  if (initialized || !field || !view || !screen || !city || !canvas) return;
  let ctx;
  try { ctx = canvas.getContext('2d'); } catch { return; }
  if (!ctx) return;
  initialized = true;
  const art = new Image();
  art.decoding = 'async';
  const xrayURL = new URL('../assets/art/waterfront-xray.webp', import.meta.url);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width:730px) and (orientation:portrait)');
  const harbour = field.parentElement;
  const waterline = Number(field.dataset.waterline || .71);
  let point = LANDMARKS[0], selected = -1, free = false;
  let metrics, pan = 0, opacity = 1, ticking = 0, liveFrame = 0, touch;
  let visible = !document.hidden, dirty = true, overWater = false;
  let lastX = NaN, lastY = NaN, artFailedAt = 0;

  button?.setAttribute('aria-keyshortcuts','ArrowRight ArrowLeft ArrowDown ArrowUp');
  caption?.setAttribute('aria-atomic','true');

  function requestPaint() {
    if (visible && !ticking) ticking = requestAnimationFrame(paint);
  }

  function invalidate() {
    dirty = true;
    requestPaint();
  }

  function measure() {
    if (!dirty && metrics) return metrics;
    const v = view.getBoundingClientRect();
    const f = field.getBoundingClientRect();
    const m = water?.getBoundingClientRect();
    const size = lens.offsetWidth;
    if (!v.width || !f.width || !f.height || !size) return null;
    // The CSS pan is a translation shared by every plate, including the water.
    metrics = {
      left:v.left, top:v.top, w:v.width, h:v.height, size,
      field:{x:f.left-v.left-pan, y:f.top-v.top, w:f.width, h:f.height},
      sea:m ? {x:m.left-f.left, y:m.top-f.top, w:m.width, h:m.height} : null,
      copy:[...screen.querySelectorAll('.opening .locator,.opening h1,.opening .line,.opening-actions,#optic-discovery')]
        .filter(el => el.textContent.trim()).map(el => el.getBoundingClientRect()),
    };
    dirty = false;
    return metrics;
  }

  function setPan(value) {
    if (Math.abs(value-pan) < .05) return;
    pan = value;
    harbour.style.setProperty('--optic-pan', value.toFixed(2)+'px');
  }

  function frameLandmark(m) {
    if (free || !phone.matches || m.field.w <= m.w) return;
    const x = m.field.x + point.x*m.field.w;
    const margin = Math.min(m.w*.28,m.size*.65+12);
    // Respect the art director's original framing whenever the room is visible.
    // Crossing to an offscreen room moves the entire printed panorama under the glass.
    const place = clamp(x,margin,m.w-margin);
    setPan(clamp(place-x, m.w-m.field.x-m.field.w, -m.field.x));
  }

  function publish(x, y) {
    if (Math.abs(x-lastX)<.1 && Math.abs(y-lastY)<.1) return;
    lastX=x; lastY=y;
    view.style.setProperty('--lens-x',x.toFixed(2)+'px');
    view.style.setProperty('--lens-y',y.toFixed(2)+'px');
    document.dispatchEvent(new CustomEvent('city:optic-position',{detail:{x,y}}));
  }

  function stopWater() {
    if (liveFrame) water?.cancelVideoFrameCallback?.(liveFrame);
    liveFrame = 0;
  }

  function followWater() {
    if (!visible || !overWater || reduced.matches || !water || water.paused || water.ended) {
      stopWater();
      return;
    }
    if (!liveFrame && water.requestVideoFrameCallback) {
      liveFrame = water.requestVideoFrameCallback(() => { liveFrame=0; requestPaint(); });
    }
  }

  function paint() {
    ticking=0;
    if (!visible) return;
    const m=measure();
    if (!m) return;
    frameLandmark(m);
    const plane = {...m.field, x:m.field.x+pan};
    const x=plane.x+point.x*plane.w, y=plane.y+point.y*plane.h;
    const r=m.size/2, half=r/MAGNIFICATION;
    publish(x,y);
    const source=ready(art) ? art : ready(city) ? city : null;
    if (!source) { lens.removeAttribute('data-visible'); return; }
    const dpr=Math.min(2.5, window.devicePixelRatio || 1);
    const pixels=Math.round(m.size*dpr);
    if (canvas.width!==pixels || canvas.height!==pixels) canvas.width=canvas.height=pixels;
    ctx.setTransform(pixels/m.size,0,0,pixels/m.size,0,0);
    ctx.clearRect(0,0,m.size,m.size);
    ctx.imageSmoothingEnabled=true;
    ctx.imageSmoothingQuality='high';
    drawRegion(ctx,source,plane,x-half,y-half,m.size);
    const shore=plane.y+waterline*plane.h;
    const sea=m.sea && {x:plane.x+m.sea.x,y:plane.y+m.sea.y,w:m.sea.w,h:m.sea.h};
    overWater=Boolean(sea && y+half>Math.max(shore,sea.y) && y-half<sea.y+sea.h &&
                      x+half>sea.x && x-half<sea.x+sea.w);
    if (overWater && !reduced.matches && water.readyState>=2 && water.videoWidth) {
      const mix=Number(water.style.getPropertyValue('--harbour') || 1);
      if (mix>0) {
        ctx.globalAlpha=clamp(mix,0,1);
        drawRegion(ctx,water,sea,x-half,y-half,m.size,shore);
        ctx.globalAlpha=1;
      }
    }
    lens.style.transform='translate3d('+(x-r).toFixed(2)+'px,'+(y-r).toFixed(2)+'px,0)';
    lens.style.setProperty('--optic-opacity',String(opacity));
    lens.setAttribute('data-visible','');
    followWater();
  }

  function announce(index) {
    if (!caption) return;
    const next=LANDMARKS[index]?.caption || '';
    if (next!==caption.textContent) { caption.textContent=next; invalidate(); }
  }

  function select(index) {
    if (!visible) return;
    selected=(index+LANDMARKS.length)%LANDMARKS.length;
    free=false;
    point=LANDMARKS[selected];
    announce(selected);
    retryArt();
    requestPaint();
  }

  function interactiveArea(event,m) {
    return event.target.closest?.('a,button,input,select,textarea,dialog,[role="button"]') ||
      m.copy.some(box => event.clientX>=box.left && event.clientX<=box.right &&
                         event.clientY>=box.top && event.clientY<=box.bottom);
  }

  function pointAt(event,explicit) {
    if (!visible || opacity < .98) return;
    const m=measure();
    if (!m || interactiveArea(event,m)) return;
    const u=(event.clientX-m.left-m.field.x-pan)/m.field.w;
    const v=(event.clientY-m.top-m.field.y)/m.field.h;
    if (u<0 || u>1 || v<0 || v>1) return;
    point={x:u,y:v};
    free=true;
    if (explicit) {
      const distances=LANDMARKS.map(a => Math.hypot((a.x-u)*m.field.w,(a.y-v)*m.field.h));
      const min=Math.min(...distances);
      selected=min<=m.size*.55 ? distances.indexOf(min) : -1;
      announce(selected);
      retryArt();
    } else if (selected>=0 && Math.hypot((LANDMARKS[selected].x-u)*m.field.w,
                                          (LANDMARKS[selected].y-v)*m.field.h)>m.size*.7) {
      selected=-1;
      announce(-1);
    }
    requestPaint();
  }

  function retryArt() {
    if (artFailedAt && Date.now()-artFailedAt>3000) {
      artFailedAt=0;
      art.src=xrayURL.href;
    }
  }

  button?.addEventListener('click',() => select(selected+1));
  button?.addEventListener('keydown',event => {
    const step={ArrowLeft:-1,ArrowUp:-1,ArrowRight:1,ArrowDown:1}[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    select(selected<0 && step<0 ? LANDMARKS.length-1 : selected+step);
  });
  screen.addEventListener('pointermove', event => {
    if ((event.pointerType==='mouse' || event.pointerType==='pen') && !event.buttons) pointAt(event,false);
  },{passive:true});
  screen.addEventListener('pointerdown',event => {
    if (visible && event.isPrimary && event.button===0) touch={id:event.pointerId,x:event.clientX,y:event.clientY};
  },{passive:true});
  screen.addEventListener('pointerup',event => {
    const start=touch;
    touch=null;
    if (start && start.id===event.pointerId && Math.hypot(event.clientX-start.x,event.clientY-start.y)<8)
      pointAt(event,true);
  },{passive:true});
  screen.addEventListener('pointercancel',() => { touch=null; },{passive:true});

  function changeVisibility() {
    const next=opacity>0 && !document.hidden;
    if (next!==visible) {
      visible=next;
      if (!next) {
        lens.removeAttribute('data-visible');
        stopWater();
        if (ticking) cancelAnimationFrame(ticking);
        ticking=0; touch=null;
      } else {
        dirty=true;
      }
    }
    requestPaint();
  }
  document.addEventListener('city:mix',event => {
    const state=event.detail;
    const p=state?.from==='water' ? state.t : 1;
    const amount=clamp((p-.025)/.20,0,1);
    opacity=1-amount*amount*(3-2*amount);
    changeVisibility();
    if (p>=.6 && pan) { setPan(0); free=false; point=LANDMARKS[Math.max(0,selected)]; dirty=true; }
  });
  document.addEventListener('visibilitychange',changeVisibility);
  reduced.addEventListener('change',invalidate);
  phone.addEventListener('change',() => { setPan(0); invalidate(); });
  window.addEventListener('resize',invalidate,{passive:true});
  const observer=typeof ResizeObserver==='function' && new ResizeObserver(invalidate);
  if (observer) for (const el of [field,view,lens,water,button,caption]) if (el) observer.observe(el);
  new MutationObserver(invalidate).observe(field,{attributes:true,attributeFilter:['style']});
  document.fonts?.ready.then(invalidate);
  art.addEventListener('load',requestPaint);
  art.addEventListener('error',() => { artFailedAt=Date.now(); requestPaint(); });
  city.addEventListener('load',invalidate);
  if (water) {
    for (const type of ['loadeddata','loadedmetadata','resize']) water.addEventListener(type,invalidate);
    for (const type of ['playing','pause','seeked','timeupdate']) water.addEventListener(type,() => {
      if (overWater) requestPaint();
    });
  }
  art.src=xrayURL.href;
  requestPaint();
}
