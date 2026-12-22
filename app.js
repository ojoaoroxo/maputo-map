// Maputo a pé, 2D: a flat street map, a live GPS dot, and monuments that open when you reach them.
{
const $ = id => document.getElementById(id), planner = document.body.classList.contains('planner'), framed = (() => { try { return self.top !== self; } catch { return true; } })();
const el = (t, c, s) => { const e = document.createElement(t); if (c) e.className = c; if (s != null) e.textContent = s; return e; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const TYPES = {
  baobab: { name: 'Baobab of light', size: '12 m tall', note: 'A violet tree with a lamp at the tip of every branch.' },
  smallbaobab: { name: 'Small baobab', size: '4 m tall', note: 'The baobab of light at garden size, lamps and all.' },
  capulana: { name: 'Capulana sail', size: '12 m tall', note: 'A sheet of capulana cloth, filled by the wind off the bay.' },
  timbila: { name: 'Timbila arch', size: '10 m tall', note: 'The keys of a giant timbila, bent into a gateway.' },
};
const ANIMA = ['smallbaobab', -25.972552, 32.589674, 40, 'Anima baobab']; // studio backyard, measured on site
const SAMPLE = [ANIMA, ['baobab', -25.96828, 32.59466, 30], ['capulana', -25.97413, 32.56991, 30], ['timbila', -25.98012, 32.59388, 30]];
const LAND = [['Conselho Municipal', -25.96804, 32.57381], ['Catedral', -25.96885, 32.57446], ['Estação dos CFM', -25.9711, 32.56455], ['Fortaleza', -25.97504, 32.57071], ['Museu de História Natural', -25.97718, 32.58696], ['Jardim Tunduru', -25.97148, 32.57386], ['Polana Serena', -25.96951, 32.59819], ['Mercado Central', -25.97068, 32.56895], ['Praça da OMM', -25.95279, 32.58874], ['Museu Mafalala', -25.95185, 32.5717], ['Mercado Janet', -25.96142, 32.58406]];
const LIM = 50; // a position fix worse than this many metres cannot open a monument

// ---------- monuments: from the link, then this browser, then the samples ----------
const make = ([type, lat, lon, r, name]) => ({ type, lat: +lat, lon: +lon, r: clamp(+r || 30, 10, 150), name: name || TYPES[type].name });
const valid = m => TYPES[m.type] && isFinite(m.lat) && isFinite(m.lon) && Math.abs(m.lat) <= 90 && Math.abs(m.lon) <= 180;
const code = a => a.map(m => [m.type, m.lat.toFixed(6), m.lon.toFixed(6), Math.round(m.r), encodeURIComponent(m.name).replace(/[~!]/g, '')].join('~')).join('!');
const decode = s => { try { return s.split('!').map(x => x.split('~')).filter(a => TYPES[a[0]]).map(a => make([a[0], a[1], a[2], a[3], a[4] && decodeURIComponent(a[4]).slice(0, 60)])).filter(valid); } catch { return []; } };
const get = k => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };
const sent = decode(new URLSearchParams(location.search).get('m') || ''); let mons = sent.length ? sent : (planner && decode(get('walk-plan') || '')) || []; if (!mons.length) mons = SAMPLE.map(make);
if (planner && get('walk-anima') !== '2') { mons = mons.filter(m => !(m.type === 'smallbaobab' && m.lat.toFixed(6) === '-25.972543')); if (!mons.some(m => m.type === 'smallbaobab')) mons.unshift(make(ANIMA)); put('walk-anima', '2'); } // joins plans saved before it existed
const vkey = m => `${m.type}~${m.lat.toFixed(5)}~${m.lon.toFixed(5)}`; let seen = new Set(JSON.parse(get('walk-seen') || '[]'));

// ---------- state ----------
let D = null, me = null, head = null, sim = false, watch = null, follow = false, sel = null, inside = null, wake = null, dirty = true, walkTo = null;
let W = 1, H = 1, dpr = 1; const view = { x: 1000, z: 300, s: .2 };
const cv = $('map'), c = cv.getContext('2d');
const xz = (lat, lon) => [(lon - D.origin[1]) * D.k[0], -(lat - D.origin[0]) * D.k[1]], ll = (x, z) => [D.origin[0] - z / D.k[1], D.origin[1] + x / D.k[0]];
const scr = (x, z) => [(x - view.x) * view.s + W / 2, (z - view.z) * view.s + H / 2], inv = (X, Y) => [(X - W / 2) / view.s + view.x, (Y - H / 2) / view.s + view.z];
const gap = m => { if (!me) return null; const [a, b] = xz(m.lat, m.lon), [x, z] = xz(me.lat, me.lon); return { d: Math.hypot(a - x, b - z), b: (Math.atan2(a - x, z - b) * 180 / Math.PI + 360) % 360 }; };
const far = d => d < 1000 ? Math.round(d) + '\u00a0m' : (d / 1000).toFixed(1) + '\u00a0km', DIR = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
const P = { light: { water: '#8ed0d6', land: '#f1eaf6', road: '#ffffff', main: '#ffd984', edge: '#d9cbe5', park: '#b9dba4', ink: '#1d1036', soft: '#6b5a80', me: '#1668e3', open: '#d9301c', lock: '#6a35b5', halo: 'rgba(22,104,227,.16)' }, dark: { water: '#0f3447', land: '#251b42', road: '#46386c', main: '#8d6d3c', edge: '#1a1232', park: '#2b5145', ink: '#fbf7ff', soft: '#b9a9d2', me: '#6cabff', open: '#ff5a43', lock: '#a77bea', halo: 'rgba(108,171,255,.2)' } };
const mq = matchMedia('(prefers-color-scheme:dark)'), pal = () => { const t = document.documentElement.dataset.theme; return P[t === 'dark' || (t !== 'light' && mq.matches) ? 'dark' : 'light']; }; mq.addEventListener('change', () => dirty = true); new MutationObserver(() => dirty = true).observe(document.documentElement, { attributes: true });

// ---------- drawing ----------
let paths; const poly = ps => { const p = new Path2D(); for (const a of ps) { p.moveTo(a[0] / 10, a[1] / 10); for (let i = 2; i < a.length; i += 2) p.lineTo(a[i] / 10, a[i + 1] / 10); p.closePath(); } return p; };
const glyph = { get smallbaobab() { return this.baobab; }, // drawn in a box from -1 to 1
  baobab(g) { g.lineWidth = .42; g.beginPath(); g.moveTo(0, .85); g.lineTo(0, -.05); g.stroke(); g.lineWidth = .2; g.beginPath(); for (const [x, y] of [[-.75, -.4], [-.35, -.75], [.35, -.75], [.75, -.4]]) { g.moveTo(0, .05); g.lineTo(x, y); } g.stroke(); for (const [x, y] of [[-.78, -.45], [-.36, -.82], [.36, -.82], [.78, -.45]]) { g.beginPath(); g.arc(x, y, .2, 0, 7); g.fill(); } },
  capulana(g) { g.lineWidth = .16; g.beginPath(); g.moveTo(-.8, -.85); g.lineTo(-.8, .85); g.moveTo(.8, -.85); g.lineTo(.8, .85); g.stroke(); g.beginPath(); g.moveTo(-.8, -.7); g.quadraticCurveTo(0, -.35, .8, -.7); g.lineTo(.8, .35); g.quadraticCurveTo(0, .7, -.8, .35); g.fill(); },
  timbila(g) { g.lineWidth = .4; g.lineCap = 'butt'; g.setLineDash([.24, .1]); g.beginPath(); g.moveTo(-.62, .8); g.lineTo(-.62, 0); g.arc(0, 0, .62, Math.PI, 0); g.lineTo(.62, .8); g.stroke(); g.setLineDash([]); },
};
function pin(m, k, t) { const [x, z] = xz(m.lat, m.lon), [X, Y] = scr(x, z), g = gap(m), on = inside === m, R = (m === sel || on) ? 23 : 18, col = on ? k.open : k.lock;
  const rr = m.r * view.s; if (rr > 5) { c.beginPath(); c.arc(X, Y, rr, 0, 7); c.globalAlpha = on ? .28 : .14; c.fillStyle = col; c.fill(); c.globalAlpha = 1; c.setLineDash(on ? [] : [6, 5]); c.lineWidth = 2; c.strokeStyle = col; c.stroke(); c.setLineDash([]); }
  if (on && !calm) { const f = t / 1400 % 1; c.beginPath(); c.arc(X, Y, R + f * 34, 0, 7); c.globalAlpha = 1 - f; c.lineWidth = 4; c.strokeStyle = col; c.stroke(); c.globalAlpha = 1; dirty = true; }
  c.beginPath(); c.arc(X, Y, R, 0, 7); const done = seen.has(vkey(m)); c.fillStyle = on || done || planner ? col : k.land; c.fill(); c.lineWidth = 3; c.strokeStyle = on || done || planner ? '#fff' : col; c.stroke();
  c.save(); c.translate(X, Y); c.scale(R * .6, R * .6); c.fillStyle = c.strokeStyle = on || done || planner ? '#fff' : col; c.lineCap = 'round'; glyph[m.type](c); c.restore();
  c.font = '700 15px "Familjen Grotesk",system-ui,sans-serif'; label(m.name, X, Y + R + 17, k.ink, k.land); }
let boxes = []; function label(s, X, Y, ink, halo, avoid) { const w = c.measureText(s).width, b = [X - w / 2 - 5, Y - 14, X + w / 2 + 5, Y + 6]; if (avoid && (b[0] < 0 || b[2] > W || boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]))) return false; boxes.push(b); c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = halo; c.strokeText(s, X, Y); c.fillStyle = ink; c.fillText(s, X, Y); return true; }
function draw(t) { const k = pal(), v = view; boxes = []; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = k.water; c.fillRect(0, 0, W, H); c.save(); c.translate(W / 2, H / 2); c.scale(v.s, v.s); c.translate(-v.x, -v.z);
  c.fillStyle = k.land; c.fill(paths.land); c.fillStyle = k.park; c.fill(paths.park); if (v.s > .25) { c.strokeStyle = k.edge; c.lineWidth = Math.min(3, 2 / v.s); c.lineJoin = 'round'; c.stroke(paths.minor); c.stroke(paths.main); }
  c.fillStyle = k.road; c.strokeStyle = k.road; c.lineWidth = v.s < .25 ? 1 : 0; c.fill(paths.minor); c.fillStyle = k.main; c.fill(paths.main); if (v.s < .3) { c.strokeStyle = k.main; c.lineWidth = 1.5 / v.s; c.stroke(paths.main); } c.restore();
  for (const m of mons) { const [X, Y] = scr(...xz(m.lat, m.lon)); boxes.push([X - 60, Y - 26, X + 60, Y + 48]); } if (me) { const [X, Y] = scr(...xz(me.lat, me.lon)); boxes.push([X - 18, Y - 18, X + 18, Y + 18]); }
  if (v.s > .11) { c.font = '600 14px "Familjen Grotesk",system-ui,sans-serif'; for (const [n, x, z] of paths.names) { const [X, Y] = scr(x, z); if (X > 0 && X < W && Y > 0 && Y < H && label(n, X, Y - 7, k.ink, k.land, true)) { c.beginPath(); c.arc(X, Y, 3.5, 0, 7); c.fillStyle = k.ink; c.fill(); } } }
  if (v.s > .9) { c.font = '400 13px "Familjen Grotesk",system-ui,sans-serif'; let n = 0; for (const p of D.places) { const [X, Y] = scr(p[0], p[1]); if (X < 0 || X > W || Y < 0 || Y > H) continue; if (label(p[2], X, Y - 6, k.soft, k.land, true)) { c.beginPath(); c.arc(X, Y, 2.5, 0, 7); c.fillStyle = k.soft; c.fill(); if (++n > 45) break; } } }
  if (me && sel && inside !== sel) { const a = scr(...xz(me.lat, me.lon)), b = scr(...xz(sel.lat, sel.lon)); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.setLineDash([2, 9]); c.lineCap = 'round'; c.lineWidth = 4; c.strokeStyle = k.me; c.stroke(); c.setLineDash([]); }
  for (const m of mons) if (m !== sel) pin(m, k, t); if (sel) pin(sel, k, t);
  if (me) { const [X, Y] = scr(...xz(me.lat, me.lon)); c.beginPath(); c.arc(X, Y, Math.max(20, me.acc * v.s), 0, 7); c.fillStyle = k.halo; c.fill(); if (head != null) { c.save(); c.translate(X, Y); c.rotate(head * Math.PI / 180); c.beginPath(); c.moveTo(0, -27); c.lineTo(9, -11); c.lineTo(-9, -11); c.fillStyle = k.me; c.fill(); c.restore(); } c.beginPath(); c.arc(X, Y, 10, 0, 7); c.fillStyle = k.me; c.fill(); c.lineWidth = 3.5; c.strokeStyle = '#fff'; c.stroke(); }
  const px = [20, 50, 100, 200, 500, 1000].find(n => n * v.s > 48) || 2000; $('scale').style.width = px * v.s + 'px'; $('scale').textContent = far(px); }
const tick = t => { if (walkTo && me) { const [x, z] = xz(me.lat, me.lon), dx = walkTo[0] - x, dz = walkTo[1] - z, d = Math.hypot(dx, dz), st = Math.min(d, walkTo[2]); if (d < .5) walkTo = null; else { const [la, lo] = ll(x + dx / d * st, z + dz / d * st); head = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360; fix(la, lo, 6); } } if (dirty) { dirty = false; draw(t); } requestAnimationFrame(tick); };

// ---------- where am I ----------
function fix(lat, lon, acc) { me = { lat, lon, acc }; let near = null, best = 1e9; if (acc <= LIM) { for (const m of mons) { const { d } = gap(m), lim = m.r + (m === inside ? 12 : 0); if (d <= lim && d < best) { best = d; near = m; } } } else near = inside; // 12 m of slack stops GPS wobble closing it again
  if (near !== inside) { inside = near; if (near) { sel = near; try { navigator.vibrate?.([120, 60, 220]); } catch { /* not allowed */ } warm(near); } }
  if (follow) { const [x, z] = xz(lat, lon); view.x = x; view.z = z; } dirty = true; card(); }
const say = s => { $('msg').textContent = s || ''; $('msg').hidden = !s; };
function gps() { if (sim) return; if (!navigator.geolocation) return simulate('This browser has no GPS.'); say('Finding you…'); follow = true;
  if (watch != null) navigator.geolocation.clearWatch(watch); let first = true;
  watch = navigator.geolocation.watchPosition(p => { if (sim) return; const q = p.coords; if (first) { first = false; say(''); if (!sel) sel = mons.map(m => [gapFrom(q, m), m]).sort((a, b) => a[0] - b[0])[0]?.[1]; fix(q.latitude, q.longitude, q.accuracy); frame(sel); return; } fix(q.latitude, q.longitude, q.accuracy); },
    e => { if (sim) return; if (e.code === 1) { if (framed || !isSecureContext) simulate('Live GPS works once this page has its own https address.'); else say('Location is blocked. Allow it for this site in your browser settings, then tap Find me.'); } else if (first) say('No GPS yet. Step into the open; it can take a minute.'); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 30000 });
  awake(); }
function frame(m) { // show the walker and the monument together, clear of the card and buttons
  if (!m || gap(m).d > 9000) { view.s = Math.max(view.s, .8); fix(me.lat, me.lon, me.acc); return; } follow = false; const [a, b] = xz(me.lat, me.lon), [x, z] = xz(m.lat, m.lon), top = planner ? 90 : 230, low = planner ? 190 : 250; view.s = clamp(Math.min((W - 130) / (Math.abs(a - x) + 1), (H - top - low) / (Math.abs(b - z) + 1)), .05, 1.6); view.x = (a + x) / 2; view.z = (b + z) / 2 + (low - top) / 2 / view.s; dirty = true; }
const gapFrom = (q, m) => { const [a, b] = xz(m.lat, m.lon), [x, z] = xz(q.latitude, q.longitude); return Math.hypot(a - x, b - z); };
async function awake() { try { wake = await navigator.wakeLock?.request('screen'); } catch { /* optional */ } } document.addEventListener('visibilitychange', () => { if (!document.hidden && watch != null) awake(); });
const turn = e => { const h = e.webkitCompassHeading ?? (e.absolute && e.alpha != null ? 360 - e.alpha : null); if (h != null && !sim && (head == null || Math.abs(h - head) > 2)) { head = h; dirty = true; } };
async function compass() { try { if (window.DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch { /* arrow stays hidden */ } addEventListener('ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation', turn); }
function simulate(why) { sim = true; walkTo = null; if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; document.body.classList.add('sim'); say((why ? why + ' ' : '') + 'Practice walk: tap the map to walk there.'); const m = sel || mons[0]; if (!m) return; const [x, z] = xz(m.lat, m.lon), [la, lo] = ll(x - 210, z + 120); sel = m;  $('sim').textContent = planner ? 'Stop practice' : 'Use real GPS'; $('sim').setAttribute('aria-pressed', 'true'); fix(la, lo, 6); frame(m); }
function stopSim() { sim = false; walkTo = null; me = null; inside = null; head = null; document.body.classList.remove('sim'); $('sim').textContent = 'Practice walk'; $('sim').setAttribute('aria-pressed', 'false'); say(''); dirty = true; card(); if (!planner) gps(); }

// ---------- card and activation ----------
function pick(m, go) { sel = m; if (go) { const [x, z] = xz(m.lat, m.lon); view.x = x; view.z = z; view.s = Math.max(view.s, .8); follow = false; } dirty = true; card(); if (planner) panel(); }
function card() { const m = inside || sel; $('card').hidden = !m; if (!m) return; const g = gap(m), on = inside === m, b = $('go'); $('name').textContent = m.name; document.body.classList.toggle('open', on); b.disabled = !on;
  $('dist').textContent = on ? 'You are here' : g ? far(g.d) : ''; $('info').textContent = on ? `${TYPES[m.type].note} ${TYPES[m.type].size}.` : !g ? (planner ? `Opens within ${Math.round(m.r)} m. Use Practice walk to try it.` : 'Tap Find me to see how far it is.') : me.acc > LIM ? `GPS is only accurate to ${Math.round(me.acc)} m. Move away from tall buildings.` : `Walk ${DIR[Math.round(g.b / 45) % 8]}. It opens within ${Math.round(m.r)} m.`; b.textContent = on ? 'Activate monument' : 'Locked until you arrive'; }
let mv; function warm(m) { // fetch the model as soon as the visitor arrives, so AR opens without a wait
  if (!mv) { mv = document.createElement('model-viewer'); for (const [k, v] of Object.entries({ ar: '', 'ar-modes': 'scene-viewer webxr quick-look', 'ar-scale': 'fixed', 'ar-placement': 'floor', 'camera-controls': '', 'auto-rotate': '', 'shadow-intensity': '1', 'camera-orbit': '25deg 82deg 105%', 'interaction-prompt': 'none', loading: 'eager', reveal: 'auto' })) mv.setAttribute(k, v); const s = el('span'); s.slot = 'ar-button'; mv.append(s); $('model').append(mv);
    mv.addEventListener('ar-status', e => { if (e.detail.status === 'failed') $('arnote').textContent = 'AR did not start on this phone. Use the camera view instead.'; }); mv.addEventListener('load', arState); mv.addEventListener('error', () => $('arnote').textContent = 'The monument did not load. Check your connection and open it again.');
    if (!customElements.get('model-viewer')) import('./model-viewer.min.js').catch(() => $('arnote').textContent = 'The 3D viewer did not load. Check your connection.'); }
  if (mv.dataset.t !== m.type) { mv.dataset.t = m.type; mv.setAttribute('src', m.type + '.glb'); mv.setAttribute('ios-src', m.type + '.usdz'); mv.setAttribute('alt', TYPES[m.type].name + '. ' + TYPES[m.type].note); } }
const arState = () => { const ok = !!mv?.canActivateAR; $('arbtn').hidden = !ok; $('arnote').textContent = ok ? 'If AR opens but nothing appears, come back here and use the camera view.' : 'This phone or browser has no built-in AR. The camera view works without it.'; };
$('go').onclick = () => { const m = inside; if (!m) return; warm(m); seen.add(vkey(m)); put('walk-seen', JSON.stringify([...seen])); $('vname').textContent = m.name; $('vnote').textContent = `${TYPES[m.type].note} ${TYPES[m.type].size}.`; $('view').hidden = false; $('close').focus(); arState(); if (mv.canActivateAR) mv.activateAR(); dirty = true; };
$('arbtn').onclick = () => mv.activateAR(); const shut = () => { camOff(); $('view').hidden = true; dirty = true; };
let live = null, opening = 0; const START = { smallbaobab: 7 }; function camOff() { opening++; live?.stop(); live = null; $('cam').hidden = true; }
$('camgo').onclick = async () => { const m = TYPES[mv?.dataset.t] ? mv.dataset.t : 'smallbaobab', id = ++opening, d = START[m] || 18; $('cam').hidden = false; $('camsay').textContent = 'Opening the camera…'; $('far').value = d; $('farv').textContent = d + ' m'; $('spin').value = 0;
  try { if (window.DeviceOrientationEvent?.requestPermission) await DeviceOrientationEvent.requestPermission().catch(() => {}); const { openCamera } = await import('./camera.js'), v = await openCamera({ src: m + '.glb', box: $('cam'), video: $('feed'), canvas: $('layer'), start: d, onstate: s => $('camsay').textContent = s === 'still' ? 'No motion sensor here, so the monument stays in the middle of the picture.' : 'Hold the phone upright, look where you want it, and tap Place it here.' }); if (id !== opening) return v?.stop(); live = v; }
  catch (e) { console.error(e); camOff(); $('arnote').textContent = e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your browser settings, then try again.' : 'The camera view did not open. Try Chrome on Android or Safari on iPhone.'; } };
$('put').onclick = () => { live?.place(); $('camsay').textContent = 'Placed. Turn around and look back at it.'; }; $('far').oninput = e => { live?.far(+e.target.value); $('farv').textContent = e.target.value + ' m'; }; $('spin').oninput = e => live?.turn(e.target.value * Math.PI / 180); $('camoff').onclick = camOff; $('close').onclick = shut;
$('find').onclick = () => { if (sim && me) { follow = true; fix(me.lat, me.lon, me.acc); return; } if (watch != null && me) { follow = true; view.s = Math.max(view.s, .8); fix(me.lat, me.lon, me.acc); } else { compass(); gps(); } }; $('sim').onclick = () => sim ? stopSim() : simulate();
$('all').onclick = () => fit(); const zoom = (f, X = W / 2, Y = H / 2) => { const a = inv(X, Y); view.s = clamp(view.s * f, .05, 8); const b = inv(X, Y); if (!follow) { view.x += a[0] - b[0]; view.z += a[1] - b[1]; } dirty = true; }; $('zin').onclick = () => zoom(1.6); $('zout').onclick = () => zoom(1 / 1.6);
if ($('start')) $('start').onclick = () => { $('intro').remove(); compass(); gps(); };
if ($('try')) $('try').onclick = () => { $('intro').remove(); simulate(); };
function fit() { follow = false; const p = mons.map(m => xz(m.lat, m.lon)); if (me && Math.hypot(...xz(me.lat, me.lon)) < 8000) p.push(xz(me.lat, me.lon)); if (!p.length) p.push([0, 0]); const X = p.map(q => q[0]), Z = p.map(q => q[1]), a = Math.min(...X), b = Math.max(...X), e = Math.min(...Z), f = Math.max(...Z), pad = planner ? 160 : 90; view.x = (a + b) / 2; view.s = clamp(Math.min((W - pad) / (b - a + 200), (H - (planner ? 160 : 330)) / (f - e + 200)), .05, 2); view.z = (e + f) / 2 + (planner ? 0 : 60 / view.s); dirty = true; }

// ---------- touch and mouse ----------
const pt = new Map(); let moved = 0, drag = null, last = null; const hit = (X, Y) => mons.map(m => { const [a, b] = scr(...xz(m.lat, m.lon)); return [Math.hypot(a - X, b - Y), m]; }).filter(q => q[0] < 28).sort((a, b) => a[0] - b[0])[0]?.[1];
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); pt.set(e.pointerId, at(e)); if (pt.size === 1) { moved = 0; if (planner && !sim) drag = hit(...at(e)) || null; } else { moved = 99; drag = null; } last = null; };
cv.onpointermove = e => { if (!pt.has(e.pointerId)) { if (planner) cv.style.cursor = hit(...at(e)) ? 'grab' : ''; return; } const o = pt.get(e.pointerId), n = at(e); pt.set(e.pointerId, n); const a = [...pt.values()];
  if (a.length === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved < 6) return; if (drag) { [drag.lat, drag.lon] = ll(...inv(...n)); sel = drag; keep(); } else { follow = false; view.x -= (n[0] - o[0]) / view.s; view.z -= (n[1] - o[1]) / view.s; } dirty = true; }
  else { const d = Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]), m = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; if (last) { zoom(d / last.d, ...m); if (!follow) { view.x -= (m[0] - last.m[0]) / view.s; view.z -= (m[1] - last.m[1]) / view.s; } } last = { d, m }; } };
cv.onpointerup = e => { const n = at(e); if (pt.size === 1 && moved < 6) { const m = hit(...n); if (m) pick(m); if (sim) { const [x, z] = m ? xz(m.lat, m.lon) : inv(...n), [a, b] = xz(me.lat, me.lon); walkTo = [x, z, Math.max(.8, Math.hypot(a - x, b - z) / 130)]; follow = false; } else if (!m && !planner) { sel = null; card(); dirty = true; } } if (drag && moved >= 6) panel(); pt.delete(e.pointerId); last = null; drag = null; }; cv.onpointercancel = e => { pt.delete(e.pointerId); drag = null; last = null; };
cv.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0016), ...at(e)); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('view').hidden) return shut(); if (/INPUT/.test(e.target.tagName)) return; const s = 60 / view.s, k = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key]; if (k) { follow = false; view.x += k[0]; view.z += k[1]; dirty = true; e.preventDefault(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); });

// ---------- planner ----------
let keep = () => {}, panel = () => {};
function plan() { const base = $('base'); base.value = get('walk-base') || (framed ? '' : location.href.replace(/[^/]*([?#].*)?$/, ''));
  const link = () => { const b = base.value.trim(); return b ? b.replace(/\/?(index\.html)?([?#].*)?$/, '/') + '?m=' + code(mons) : ''; }, show = () => { $('link').textContent = link() || 'Type the web address of your phone page to get its link.'; $('copy').disabled = !link() || !mons.length; };
  keep = () => { put('walk-plan', code(mons)); show(); if (me) fix(me.lat, me.lon, me.acc); dirty = true; };
  panel = () => { const u = $('list'); u.replaceChildren(); mons.forEach(m => { const li = el('li', m === sel ? 'on' : ''), b = el('button', 'row', m.name); b.append(el('small', '', `opens within ${Math.round(m.r)} m`)); b.onclick = () => pick(m === sel ? m : m, true); li.append(b); if (m === sel) li.append(form(m, b)); u.append(li); }); if (!mons.length) u.append(el('li', 'none', 'No monuments yet. Add one below; it lands in the middle of the map.')); };
  const form = (m, row) => { const f = el('div', 'form'), field = (t, id, v, a) => { const l = el('label', '', t), i = el('input'); i.id = id; i.value = v; Object.assign(i, a); l.append(i); f.append(l); return i; };
    field('Name', 'fn', m.name, { maxLength: 60 }).oninput = e => { m.name = e.target.value.trim() || TYPES[m.type].name; row.firstChild.textContent = m.name; keep(); card(); };
    field('Position (latitude, longitude)', 'fp', `${m.lat.toFixed(6)}, ${m.lon.toFixed(6)}`, {}).onchange = e => { const a = e.target.value.split(/[,\s]+/).filter(Boolean).map(Number); if (a.length === 2 && valid({ type: m.type, lat: a[0], lon: a[1] })) { [m.lat, m.lon] = a; keep(); pick(m, true); } else { e.target.value = `${m.lat.toFixed(6)}, ${m.lon.toFixed(6)}`; say('Write the position as two numbers, such as -25.968280, 32.594660.'); } };
    const r = field('Opens within', 'fr', m.r, {}); r.type = 'range'; r.min = 10; r.max = 150; r.step = 5; r.value = m.r; r.oninput = e => { m.r = +e.target.value; row.lastChild.textContent = `opens within ${m.r} m`; keep(); card(); };
    const d = el('button', 'btn', 'Remove'); d.onclick = () => { mons = mons.filter(q => q !== m); sel = null; if (inside === m) inside = null; keep(); panel(); card(); }; f.append(d); return f; };
  document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => { let X = view.x; while (mons.some(q => { const [a, z] = xz(q.lat, q.lon); return Math.hypot(a - X, z - view.z) < 75; })) X += 80; const m = make([b.dataset.add, ...ll(X, view.z), 30]); mons.push(m); pick(m); keep(); });
  $('reset').onclick = () => { mons = SAMPLE.map(make); sel = null; inside = null; keep(); panel(); card(); fit(); }; base.oninput = () => { put('walk-base', base.value); show(); };
  $('copy').onclick = async () => { try { await navigator.clipboard.writeText(link()); say('Link copied. Open it on a phone to walk this route.'); } catch { say('Copying is blocked here. Select the link and copy it by hand.'); } }; panel(); show(); }

// ---------- start ----------
fetch('map.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => { D = d; const disc = (x, z, r) => { const a = []; for (let i = 0; i < 24; i++) a.push((x + Math.cos(i / 12 * Math.PI) * r) * 10, (z + Math.sin(i / 12 * Math.PI) * r) * 10); return a; };
  paths = { land: poly(d.land), minor: poly(d.roads.filter((_, i) => d.rank[i] < 2)), main: poly(d.roads.filter((_, i) => d.rank[i] >= 2)), park: poly([...d.places.filter(p => p[3] === 'park').map(p => disc(p[0], p[1], 24)), disc(...xz(-25.97148, 32.57386), 86), disc(...xz(-25.96828, 32.59466), 72)]), names: LAND.map(([n, a, b]) => [n, ...xz(a, b)]) };
  const ro = new ResizeObserver(() => { const f = W === 1; dpr = Math.min(devicePixelRatio, 2.5); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; if (f) fit(); draw(performance.now()); }); ro.observe(cv); document.fonts?.ready.then(() => dirty = true);
  if (planner) plan(); card(); requestAnimationFrame(tick); document.body.classList.add('ready'); }).catch(e => { console.error(e); say('The map did not load. Check your connection and reload the page.'); });
}
