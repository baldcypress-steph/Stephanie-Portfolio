// Sphere puzzle: take it apart, then rebuild it by hand. Drawing, dragging and motion; the rules live in game.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { makeGame } from './game.js';
import { DIRS } from './rules.js';
import { softGround } from './ground.js';
import { frosting, paleStudio } from './frosting.js';

const get = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`); return r; };
// The shapes are stored already compressed: left to compress them itself, the server takes about 3 seconds per visit.
// Some servers unpack .gz files on the way, so only unpack what still starts with gzip's marker.
const unzip = (buf) => { const [a, b] = new Uint8Array(buf, 0, 2); return a === 0x1f && b === 0x8b ? new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf; };

/** Starts the game inside `root`, which holds the buttons and text (marked with data-part). Stops when `signal` aborts. */
export async function startSphere(root, signal) {
const $ = (part) => root.querySelector(`[data-part="${part}"]`), V = (a) => new THREE.Vector3(...a);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const [puzzle, buf] = await Promise.all([get('/sphere/puzzle.json').then((r) => r.json()), get('/sphere/pieces.bin.gz').then((r) => r.arrayBuffer()).then(unzip)]);
if (signal.aborted) return;
const game = makeGame(puzzle.pieces), { N, BOW, twin } = game;
const NAMES = { hemi: 'hemisphere', D: 'D shape', ND: 'narrow-bar D', E: 'E bracket', normal: 'normal bracket', wide: 'wide-gap bracket', slot: 'narrow-slot stick' };
const TABLE = -5.8;

// ---- scene (z is up, 1 unit = half a block) ----
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const canvas = renderer.domElement; canvas.setAttribute('aria-hidden', 'true'); root.prepend(canvas);
const scene = new THREE.Scene(); scene.environment = paleStudio(renderer); scene.environmentIntensity = 1.22;
const camera = new THREE.PerspectiveCamera(32, 1, 1, 400); camera.up.set(0, 0, 1);
const sun = new THREE.DirectionalLight(0xfff8f0, 1.15); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.04; sun.shadow.radius = 7;
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 }); scene.add(sun);
const ground = softGround(renderer, scene, TABLE, () => [arrow, ...P.map((p) => p.ghost)]);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: !calm, enablePan: false, minDistance: 24, maxDistance: 170, maxPolarAngle: 1.6, rotateSpeed: 0.8 }); controls.target.set(0, 0, -2);
let ring = 16.5, small = 0.6, box = root.getBoundingClientRect();     // the space the game has on the page
function fit() {
  box = root.getBoundingClientRect(); const w = Math.max(1, box.width), h = Math.max(1, box.height); camera.aspect = w / h; [ring, small] = camera.aspect < 0.8 ? [12, 0.44] : [16.5, 0.6];
  camera.setViewOffset(w, h, 0, h < 700 ? 24 : 40, w, h); renderer.setSize(w, h);
}
fit(); camera.position.set(24, -34, 32).setLength(camera.aspect < 0.8 ? Math.min(165, 56 / camera.aspect) : 67 * Math.max(1, 1.2 / camera.aspect));
const watch = new ResizeObserver(() => { fit(); aim(); });

// ---- pieces ----
const raw = new Int16Array(buf, 0, puzzle.vertexCount * 6), idx = new Uint16Array(buf, puzzle.vertexCount * 12), geos = {};
for (const k in puzzle.shapes) geos[k] = puzzle.shapes[k].map((p) => {
  const pos = new Float32Array(p.vn * 3), nor = new Float32Array(p.vn * 3), g = new THREE.BufferGeometry();
  for (let i = 0; i < p.vn; i++) for (let a = 0; a < 3; a++) { pos[i * 3 + a] = (raw[(p.v0 + i) * 6 + a] / 32767) * 6; nor[i * 3 + a] = raw[(p.v0 + i) * 6 + 3 + a] / 32767; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx.slice(p.i0, p.i0 + p.in).map((v) => v - p.v0), 1)); return g;
});
const count = {};
const ghostInk = new THREE.MeshBasicMaterial({ color: 0x421bcf, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false });
const P = puzzle.pieces.map((p, i) => {
  count[p.kind] = (count[p.kind] || 0) + 1;
  const turn = new THREE.Matrix4().set(...[0, 1, 2].flatMap((r) => [0, 1, 2, 3].map((c) => (c === p.perm[r] ? p.sign[r] : 0))), 0, 0, 0, 1);
  const c = V([0, 1, 2].map((a) => p.cells.reduce((s, v) => s + v[a] + 0.5, 0) / p.cells.length));
  const g = new THREE.Group(), ghost = new THREE.Group(), glow = [];
  puzzle.shapes[p.kind].forEach((part, k) => {
    const m = frosting(p.kind, i); glow.push(m);
    for (const [to, mat] of [[g, m], [ghost, ghostInk]]) { const mesh = new THREE.Mesh(geos[p.kind][k], mat); mesh.applyMatrix4(turn); mesh.position.sub(c); mesh.userData.i = i; to.add(mesh); }
  });
  g.children.forEach((m) => { m.castShadow = m.receiveShadow = true; }); ghost.children.forEach((m) => { m.renderOrder = 8; }); ghost.visible = false; scene.add(g, ghost);
  return { i, kind: p.kind, name: NAMES[p.kind], c, g, ghost, glow, q: new THREE.Quaternion().setFromRotationMatrix(turn), seat: i, turn: new THREE.Quaternion(),
    pos: c.clone(), quat: new THREE.Quaternion(), size: 1, vel: new THREE.Vector3(), goal: null, sunk: 0, way: [], lit: 0, stiff: 12 };
});
const meshes = P.flatMap((p) => p.g.children);

// ---- which way round a loose piece is: `turn` is relative to how it sits in the finished sphere ----
const LEVEL = new THREE.Quaternion(), TURNS = [];
for (const x of [0, 1, 2, 3]) for (const y of [0, 1, 2, 3]) for (const z of [0, 1, 2, 3]) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler((x * Math.PI) / 2, (y * Math.PI) / 2, (z * Math.PI) / 2)); if (!TURNS.some((t) => Math.abs(t.dot(q)) > 0.99)) TURNS.push(q);
}
const tidy = (q) => TURNS.reduce((a, b) => (Math.abs(b.dot(q)) > Math.abs(a.dot(q)) ? b : a)).clone();   // nearest exact quarter turn
const outline = (list, q, mid) => list.map((i) => puzzle.pieces[i].cells.map((c) => V(c).addScalar(0.5).sub(mid).applyQuaternion(q).toArray().map((v) => Math.round(v * 8)).join()).sort().join(';')).join('|');
const bowMid = P[BOW[0]].c.clone().add(P[BOW[1]].c).multiplyScalar(0.5), HOME = P.map((p) => outline([p.i], LEVEL, p.c));
const looksLike = (i, j) => outline([i], P[i].turn, P[i].c) === HOME[j];                                  // piece i is turned the way place j needs
const bowReady = () => outline(BOW, P[BOW[0]].turn, bowMid) === outline(BOW, LEVEL, bowMid);
const lows = {};
function lowest(list, q, mid) {                                     // how far the pieces reach below `mid` once turned
  const key = list.join() + q.toArray().map((v) => v.toFixed(1)).join(); if (key in lows) return lows[key];
  let low = 0; const v = new THREE.Vector3();
  for (const i of list) for (const m of P[i].g.children) { const a = m.geometry.attributes.position; for (let k = 0; k < a.count; k += 2) low = Math.min(low, v.fromBufferAttribute(a, k).applyQuaternion(P[i].q).sub(mid).applyQuaternion(q).z); }
  return (lows[key] = low);
}
function rest(i) {
  const bow = S.joined && BOW.includes(i), p = P[i], q = p.turn, mid = bow ? bowMid : p.c, up = chosen === i || (bow && BOW.includes(chosen)), size = up ? Math.min(1, small * 1.35) : small;
  const gap = 1.15, a = 2.19 + gap / 2 + ((P[bow ? BOW[1] : i].seat + 0.5) * (Math.PI * 2 - gap)) / N;      // no seat straight behind the sphere
  const at = V([Math.cos(a) * ring, Math.sin(a) * ring, TABLE - lowest(bow ? BOW : [i], q, mid) * size + (up ? 1.4 : 0)]);
  return { pos: p.c.clone().sub(mid).applyQuaternion(q).multiplyScalar(size).add(at), quat: q, size };
}
function scatter(paired = false) {                                                // random places, random tumbles, never already the right way round
  const seats = P.map((p) => p.i); for (let k = N - 1; k > 0; k--) { const j = (Math.random() * (k + 1)) | 0; [seats[k], seats[j]] = [seats[j], seats[k]]; }
  P.forEach((p) => { p.seat = seats[p.i]; do p.turn = TURNS[(Math.random() * TURNS.length) | 0].clone(); while (looksLike(p.i, p.i) || (twin[p.i] >= 0 && looksLike(p.i, twin[p.i]))); });
  if (paired) P[BOW[0]].turn = P[BOW[1]].turn.clone();
}

// ---- state ----
let S = game.whole(), phase = 'apart', past = [], hint = null, drag = null, hover = -1, moves = 0, hints = 0, spin = 0, chosen = -1, easy = true;
try { easy = localStorage.getItem('sphere-puzzle-mode') !== 'hard'; } catch { /* storage blocked */ }
const startTip = () => (easy ? 'Drag the pieces back in, one at a time. They turn to fit as you pick them up.' : 'Tap a piece to turn it, then drag it into the sphere.');
const say = (t) => { $('say').textContent = t; }, cap = (t) => t[0].toUpperCase() + t.slice(1);
const home = (i) => ({ pos: P[i].c.clone().add(V(S.off[i])), quat: LEVEL, size: 1 }), inBall = (i) => S.work.includes(i);
const target = (i) => (inBall(i) ? home(i) : rest(i));
function around(a, b) {                                             // a point to pass on the way, so nothing flies through the sphere
  const ab = b.clone().sub(a), t = THREE.MathUtils.clamp(-a.dot(ab) / (ab.lengthSq() || 1), 0, 1), near = a.clone().addScaledVector(ab, t);
  if (near.length() > 9) return null; const m = a.clone().add(b).multiplyScalar(0.5); m.z = Math.max(m.z, 0) + 8; return m.setLength(14);
}
function aim(A = [], d = null, leaving = false, fromRail = false) {  // send every piece to its place; A travels along d
  for (const p of P) { p.goal = target(p.i); p.stiff = 12; if (!A.includes(p.i)) p.way = []; }
  if (!A.length || calm) return;
  const mid = A.reduce((s, i) => s.add(P[i].c), new THREE.Vector3()).divideScalar(A.length);
  for (const i of A) {
    const p = P[i], rel = p.c.clone().sub(mid); p.way = [];
    if (d && leaving) { const out = p.from.clone().addScaledVector(V(d), 10.5); p.way.push({ pos: out, quat: LEVEL, size: 1 }); const v = around(out.clone().sub(rel), p.goal.pos.clone().sub(rel)); if (v) p.way.push({ pos: v.add(rel), quat: LEVEL, size: 0.85 }); }
    else if (d && !fromRail) { const gate = p.goal.pos.clone().addScaledVector(V(d), 9), v = around(p.pos.clone().sub(rel), gate.clone().sub(rel)); if (v) p.way.push({ pos: v.add(rel), quat: LEVEL, size: 0.9 }); p.way.push({ pos: gate, quat: LEVEL, size: 1 }); }
  }
}
const TITLES = { apart: 'Take the sphere apart', build: 'Now rebuild the sphere', done: 'You rebuilt the sphere' };
function refresh() {
  $('title').textContent = TITLES[phase];
  $('count').textContent = phase === 'apart' ? `${N - S.work.length} of ${N} pieces out` : phase === 'build' ? `${S.work.length} of ${N} pieces in place` : `${moves} moves, ${hints} ${hints === 1 ? 'hint' : 'hints'}, ${easy ? 'easy' : 'hard'} mode`;
  for (const b of $('modes').children) b.setAttribute('aria-pressed', String((b.dataset.mode === 'easy') === easy));
  $('undo').disabled = !past.length || phase === 'done'; $('hint').disabled = phase === 'done'; $('hint').textContent = hint ? 'Do this move' : 'Hint';
  $('next').textContent = phase === 'apart' ? 'Skip to rebuilding' : phase === 'build' ? 'Start over' : 'Play again';
  for (const b of $('keys').children) { b.disabled = phase === 'done'; b.textContent = `${cap(P[+b.dataset.i].name)}, ${inBall(+b.dataset.i) ? 'in the sphere' : 'on the table'}`; }
  P.forEach((p) => { p.ghost.visible = false; });
  if (hint?.type === 'place') for (const i of hint.A) { P[i].ghost.position.copy(P[i].c).add(V(hint.t)); P[i].ghost.visible = true; }
}
// every change to the puzzle goes through here
function change(next, A, d, leaving, fromRail) {
  chosen = -1;
  past.push({ S, phase, A, d, leaving }); for (const i of A) P[i].from = P[i].c.clone().add(V(S.off[i]));
  S = next; hint = null; moves++;
  if (phase === 'apart' && S.work.length === 1) { phase = 'build'; say(`All apart. ${startTip()}`); }
  else if (phase === 'build' && game.solved(S)) { phase = 'done'; say('Every piece is back where it belongs.'); if (!calm) spin = 0.0001; }
  aim(A, d, leaving, fromRail); refresh();
}
function takeOut(G, d) {
  const A = [...G]; say(A.length > 1 ? `${A.length} pieces came out together: ${A.map((i) => P[i].name).join(' and ')}.` : `The ${P[A[0]].name} is out.`);
  change(game.remove(S, new Set(G), phase !== 'apart'), A, d, true);
}
function shift(G, d, n) {
  const next = game.slide(S, G, d, n);
  say(phase === 'apart' ? 'Something shifted. See what can move now.' : next.work.length === N - 2 && game.isHome(next) ? `Lined up again. ${S.joined ? 'Now push the crossbow in.' : 'Now join the last two pieces to make the crossbow.'}` : 'Shifted. See what fits now.');
  change(next, [], null); nudge();
}
// ten pieces in, but the middle is still pushed to one side: the crossbow can't go in until it slides back, so point that out
const lopsided = () => phase === 'build' && S.work.length === N - 2 && !S.work.some((i) => BOW.includes(i)) && !game.isHome(S);
function nudge(lead = '') {
  const h = lopsided() && game.wayHome(S); if (!h) return false;
  hint = h; say(`${lead}The middle is still pushed to one side. Slide the highlighted pieces back along the arrow.`); refresh(); return true;
}
function putIn(k, fromRail) { for (const i of k.A) if (!fromRail) P[i].turn = LEVEL.clone(); say(`The ${k.A.length > 1 ? 'crossbow' : P[k.A[0]].name} is in.`); change(game.place(S, k), k.A, k.d, false, fromRail); nudge(`The ${P[k.A[0]].name} is in. `); }
function join(auto) { if (auto) for (const k of BOW) P[k].turn = P[BOW[1]].turn.clone(); say('You made the crossbow. It goes in last, as one piece.'); change({ ...S, joined: true }, [], null); nudge('You made the crossbow. '); }
function lift(i) { say(`The ${P[i].name} is back on the table.`); change(game.remove(S, new Set([i]), true), [i], [0, 0, 1], true); }
// twins are the same shape, so either can take the other's place: trade them without anything visibly jumping
function trade(i, j) {
  const a = P[i], b = P[j], keep = (p) => ({ pos: p.pos.clone(), vel: p.vel.clone(), size: p.size, quat: p.quat.clone().multiply(p.q) }), x = keep(a), y = keep(b);
  for (const [p, o] of [[a, y], [b, x]]) { p.pos.copy(o.pos); p.vel.copy(o.vel); p.size = o.size; p.quat.copy(o.quat.multiply(p.q.clone().invert())); p.way = []; }
  const ta = a.turn.clone().multiply(a.q), tb = b.turn.clone().multiply(b.q); a.turn = tidy(tb.multiply(a.q.clone().invert())); b.turn = tidy(ta.multiply(b.q.clone().invert())); [a.seat, b.seat] = [b.seat, a.seat];
}
// the piece already looks right for its place: relabel its turn as `level` so it slides in without spinning
function level(i, fits = true) { const p = P[i]; if (fits) p.quat.multiply(p.turn.clone().invert()); p.turn = LEVEL.clone(); }
const loose = (i) => i >= 0 && !inBall(i) && !(S.joined && BOW.includes(i));
function docksFor(A, anyWay = false) {
  if (A.length > 1) return S.work.length === N - 2 && game.isHome(S) && (anyWay || easy || bowReady()) ? game.docks(A, S) : [];   // the crossbow locks the sphere, so it waits
  return [A[0], twin[A[0]]].filter((j) => loose(j) && !BOW.includes(j) && (anyWay || easy || looksLike(A[0], j))).flatMap((j) => game.docks([j], S));
}
function partner(i) {                                               // the other half of the crossbow, if this piece can be part of it
  if (S.joined) return []; if (i === BOW[1]) return [BOW[0], twin[BOW[0]]].filter(loose);
  return P[i].kind === 'ND' && loose(BOW[1]) ? [BOW[1]] : [];
}
function makeBow(i, j) {                                             // only when the two halves are turned to fit each other
  const nd = P[i].kind === 'ND' ? i : j, st = BOW[1], now = outline([nd], P[nd].turn, P[nd].c), stick = outline([st], P[st].turn, P[st].c);
  const q = TURNS.find((t) => outline([BOW[0]], t, P[BOW[0]].c) === now && outline([st], t, P[st].c) === stick) || (easy ? LEVEL : null); if (!q) return false;
  if (nd !== BOW[0]) { if (!loose(BOW[0])) return false; trade(nd, BOW[0]); }
  for (const k of BOW) { if (!easy) P[k].quat.multiply(P[k].turn.clone().invert()).multiply(q); P[k].turn = q.clone(); } join(); return true;
}
// quarter turns, as seen from where the player is looking
function turned(q, way) {
  let axis = V([0, 0, 1]), sign = way === 'left' ? -1 : 1;
  if (way === 'up' || way === 'down') { const r = V([1, 0, 0]).applyQuaternion(camera.quaternion); axis = Math.abs(r.x) > Math.abs(r.y) ? V([Math.sign(r.x), 0, 0]) : V([0, Math.sign(r.y), 0]); sign = way === 'up' ? -1 : 1; }
  return tidy(new THREE.Quaternion().setFromAxisAngle(axis, (sign * Math.PI) / 2).multiply(q));
}
function turnPiece(i, way) {
  if (easy || inBall(i)) return; const A = S.joined && BOW.includes(i) ? BOW : [i], q = turned(P[i].turn, way); for (const k of A) P[k].turn = q.clone();
  if (drag?.mode === 'carry') { drag.rail = null; drag.docks = docksFor(drag.A); } else { chosen = i; aim(); }
}
const WRONG = "It doesn't go in that way round. Turn it and try again.", NOTYET = "That doesn't fit yet. Something else has to go in or shift first.";

// ---- pointer ----
const ray = new THREE.Raycaster(); let bare = null;
window.addEventListener('pointerup', (e) => { if (bare && Math.hypot(e.clientX - bare[0], e.clientY - bare[1]) < 5 && e.target === canvas && chosen >= 0) { chosen = -1; aim(); } bare = null; }, { signal });
window.addEventListener('pointercancel', () => { bare = null; }, { signal }); window.addEventListener('blur', () => { bare = null; }, { signal });
const cast = (x, y) => ray.setFromCamera(new THREE.Vector2(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1), camera);
const screen = (p) => { const v = p.clone().project(camera); return new THREE.Vector2(box.left + ((v.x + 1) * box.width) / 2, box.top + ((1 - v.y) * box.height) / 2); };
function pick(e) {
  if (phase === 'done') return null; cast(e.clientX, e.clientY); const h = ray.intersectObjects(meshes)[0]; if (h) return { i: h.object.userData.i, point: h.point };
  const at = new THREE.Vector2(e.clientX, e.clientY), near = P.filter((p) => !inBall(p.i)).map((p) => ({ i: p.i, point: p.pos.clone(), far: screen(p.g.position).distanceTo(at) })).sort((a, b) => a.far - b.far)[0];
  return near && near.far < (e.pointerType === 'touch' ? 34 : 16) ? near : null;
}
function along(origin, d) {                                         // the pointer's position measured along a line in space
  const o = ray.ray.origin, r = ray.ray.direction, w = origin.clone().sub(o), b = d.dot(r), k = 1 - b * b;
  return k < 0.02 ? 0 : (b * w.dot(r) - w.dot(d)) / k;
}
canvas.addEventListener('pointerdown', (e) => {
  box = root.getBoundingClientRect();
  if (drag || bare || e.button) return; const h = pick(e);          // one thing at a time: turning the view, or holding a piece
  if (!h) { bare = [e.clientX, e.clientY]; return; }
  controls.enabled = false; try { canvas.setPointerCapture(e.pointerId); } catch { /* scripted pointer */ }
  if (hint?.type !== 'place' && hint?.type !== 'join') hint = null; refresh(); canvas.style.cursor = 'grabbing';
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, i: h.i, point: h.point, t: 0, m: null, rail: null };
  if (inBall(h.i) && S.work.length > 1) { drag.mode = 'slide'; return; }
  drag.mode = 'carry'; drag.base = inBall(h.i); drag.A = S.joined && BOW.includes(h.i) ? [...BOW] : [h.i];
  drag.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), h.point.clone().lerp(new THREE.Vector3(), 0.25));
  drag.docks = drag.base ? [] : docksFor(drag.A); drag.pals = drag.A.length > 1 ? [] : partner(h.i); drag.at = null;
}, true);
canvas.addEventListener('pointermove', (e) => {
  if (!drag) { if (e.pointerType !== 'touch') { const h = pick(e); hover = h ? h.i : -1; canvas.style.cursor = h ? 'grab' : ''; } return; }
  if (e.pointerId !== drag.id) return; const at = new THREE.Vector2(e.clientX, e.clientY), pull = new THREE.Vector2(e.clientX - drag.x, e.clientY - drag.y);
  if (drag.mode === 'slide') {
    if (pull.length() < 6) { drag.t = 0; return; }
    if (!drag.m || drag.t < 0.3) {                                  // still at the start: follow whichever way they pull
      const o = screen(drag.point), ways = DIRS.map((d) => { const s = screen(drag.point.clone().add(V(d))).sub(o); return { d, fit: s.length() < 3 ? -1 : pull.dot(s) / pull.length() / s.length(), m: game.pull(S, drag.i, d) }; }).sort((a, b) => b.fit - a.fit);
      drag.m = ways.find((w) => w.m && w.fit > 0.6)?.m || null; drag.lean = drag.m ? null : ways[0].d;
      if (!drag.m) { if (pull.length() > 14 && !drag.told) { drag.told = true; say('That piece is held in place. Try another one, or another direction.'); } return; }
    }
    const v = V(drag.m.d); cast(drag.x, drag.y); const from = along(drag.point, v); cast(e.clientX, e.clientY);
    drag.t = THREE.MathUtils.clamp(along(drag.point, v) - from, 0, drag.m.room); return;
  }
  if (!drag.at && pull.length() < 4) return;
  cast(e.clientX, e.clientY); drag.at = ray.ray.intersectPlane(drag.plane, new THREE.Vector3()) || drag.at;
  if (drag.base) return;
  if (easy) for (const k of drag.A) P[k].turn = LEVEL.clone();       // easy: it turns to fit as you pick it up
  const mid = (A) => (A.length > 1 ? bowMid.clone() : P[A[0]].c.clone()); let best = null;
  for (const k of drag.docks) {
    const h = mid(k.A).add(V(k.t)), d = k.d ? V(k.d) : null, s = d ? THREE.MathUtils.clamp(along(h, d), 0, 8) : 0;
    let far = screen(d ? h.clone().addScaledVector(d, s) : h).distanceTo(at); if (drag.rail && drag.rail.key === `${k.A}${k.d}`) far -= 20;
    if (!best || far < best.far) best = { k, h, d, s, far };
  }
  if (best && best.far < (easy ? 64 : 46)) {
    best.key = `${best.k.A}${best.k.d}`;
    if (drag.rail?.key === best.key) best.show = drag.rail.show;
    else { best.show = 8; const j = best.k.A[0]; if (best.k.A.length === 1) { const fits = looksLike(drag.A[0], j); if (j !== drag.A[0]) { trade(drag.A[0], j); if (drag.i === drag.A[0]) drag.i = j; } level(j, fits); drag.A = [j]; } else { const fits = bowReady(); BOW.forEach((k) => level(k, fits)); } drag.docks = docksFor(drag.A); }
    drag.rail = best;
  } else drag.rail = null;
  drag.pal = drag.rail ? -1 : drag.pals.find((j) => screen(P[j].g.position).distanceTo(at) < 60) ?? -1;
});
function drop(e) {
  if (!drag || e.pointerId !== drag.id) return; const g = drag; drag = null; controls.enabled = true; canvas.style.cursor = '';
  if (e.type === 'pointercancel') { aim(); return; }
  if (g.mode === 'slide') { if (g.m?.room === 12 && g.t > 2.2) takeOut(g.m.G, g.m.d); else if (g.m && Math.round(g.t) > 0) shift(g.m.G, g.m.d, Math.round(g.t)); else aim(); return; }
  if (g.base) { if (g.at && screen(g.at).distanceTo(screen(new THREE.Vector3())) > 90) lift(g.i); else aim(); return; }
  if (!g.at) { chosen = g.i; say(`${cap(g.A.length > 1 ? 'crossbow' : P[g.i].name)}. ${easy ? 'Drag it to the sphere.' : 'Turn it with the arrows, then drag it to the sphere.'}`); aim(); return; }
  if (g.rail) { if (!g.rail.d || easy || g.rail.s < 3.5) { putIn(g.rail.k, !easy || g.rail.show < 7.5); return; } say('It lines up. Push it all the way in.'); chosen = g.A[0]; aim(); return; }
  if (g.pal >= 0) { if (makeBow(g.A[0], g.pal)) return; say('Those two belong together, but not that way round. Turn one to match the other.'); chosen = g.A[0]; aim(); return; }
  chosen = g.A[0];
  const over = new THREE.Vector2(e.clientX, e.clientY).distanceTo(screen(new THREE.Vector3())) < screen(new THREE.Vector3()).distanceTo(screen(V([0, 0, 7])));
  if (over) {
    if (easy && g.docks.length) {                                     // easy: letting go anywhere on the sphere is enough
      const k = g.docks[0], j = k.A[0]; if (k.A.length === 1 && j !== g.A[0]) trade(g.A[0], j); for (const i of k.A) level(i); putIn(k); return;
    }
    if (g.docks.length) say('Right way round. Now find the side it slides in from.');
    else if (g.A.length > 1) { if (!nudge("The crossbow doesn't fit yet. ")) say(S.work.length === N - 2 && game.isHome(S) ? WRONG : 'The crossbow goes in last, once the other ten pieces are in and lined up.'); }
    else if (BOW.includes(g.A[0]) && !loose(twin[g.A[0]] ?? -1)) say('That one goes in last, as half of the crossbow. Join it to its partner on the table first.');
    else say(docksFor(g.A, true).length ? WRONG : NOTYET);
  }
  aim();
}
canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);

// ---- buttons ----
function act(h) {
  if (h.type === 'place') putIn(h); else if (h.type === 'join') join(true); else if (h.type === 'lift') lift(h.A[0]); else if (h.out) takeOut(h.G, h.d); else shift(h.G, h.d, 1);
}
$('hint').onclick = () => {
  if (hint) { act(hint); return; }
  const h = phase === 'apart' ? game.takeOut(S) : game.buildHint(S); hint = h; hints++; const many = (h.G?.size || h.A?.length) > 1;
  if (h.type === 'place') say(`${easy ? 'Bring' : 'Turn'} the highlighted ${h.A.length > 1 ? 'crossbow' : P[h.A[0]].name} ${easy ? 'in along the arrow.' : 'to match the outline, then slide it in along the arrow.'}`);
  else if (h.type === 'join') say(`${easy ? 'Drag' : 'Turn these two to fit each other, then drag'} one ${easy ? 'highlighted piece ' : ''}onto the other to make the crossbow.`);
  else if (h.type === 'lift') say('This one goes in later. Move it back to the table.');
  else if (h.wrong) say(`${h.out ? 'Take out' : 'Shift'} the highlighted ${many ? 'pieces' : 'piece'}. Something is blocking the rest.`);
  else say(`${h.out ? 'Slide out' : 'Shift'} the highlighted ${many ? 'pieces' : 'piece'} along the arrow.`);
  refresh();
};
$('undo').onclick = () => {
  const b = past.pop(); if (!b) return; for (const i of b.A) P[i].from = P[i].c.clone().add(V(S.off[i]));
  ({ S, phase } = b); hint = null; aim(b.A, b.d, !b.leaving); say('Undone.'); refresh();
};
$('next').onclick = () => {
  const rebuild = phase === 'apart'; hint = null; past = []; moves = hints = 0;
  S = rebuild ? { ...game.loose(), work: [game.BASE] } : game.whole(); phase = rebuild ? 'build' : 'apart'; chosen = -1; scatter(); aim();
  if (!calm) P.forEach((p) => { if (rebuild && !inBall(p.i)) p.way = [{ pos: p.c.clone().setLength(13).add(V([0, 0, 3])), quat: LEVEL, size: 0.85 }]; });
  say(rebuild ? startTip() : 'Drag a piece to slide it. Drag the background to turn the sphere.'); refresh();
};

for (const b of $('modes').children) b.onclick = () => {
  const want = b.dataset.mode === 'easy'; if (want === easy) return; easy = want; chosen = -1; hint = null; try { localStorage.setItem('sphere-puzzle-mode', b.dataset.mode); } catch { /* storage blocked */ }
  if (!easy && phase !== 'done') { const seats = P.map((p) => p.seat); scatter(S.joined); P.forEach((p, i) => { p.seat = seats[i]; }); }   // hard: tumble whatever is still on the table
  say(easy ? 'Easy. Pieces turn themselves to fit.' : 'Hard. You turn each piece the right way yourself.'); aim(); refresh();
};

// ---- keyboard ----
P.forEach((p, i) => {
  const b = document.createElement('button'); b.dataset.i = i; $('keys').append(b);
  b.onfocus = () => { if (b.matches(':focus-visible')) { p.focus = true; say(inBall(i) ? `${cap(p.name)}. Arrow keys, Page Up and Page Down slide it.` : `${cap(p.name)}. ${easy ? '' : 'Arrow keys turn it. '}Enter puts it in the sphere.`); if (!inBall(i)) { chosen = i; aim(); } } }; b.onblur = () => { p.focus = false; };
  b.onclick = () => {
    if (inBall(i)) { if (S.work.length === 1) lift(i); return; }
    const A = S.joined && BOW.includes(i) ? [...BOW] : [i], k = docksFor(A)[0], pal = A.length > 1 ? undefined : partner(i)[0];
    if (k) { if (A.length === 1) { const fits = looksLike(i, k.A[0]); if (k.A[0] !== i) trade(i, k.A[0]); level(k.A[0], fits); } else { const fits = bowReady(); BOW.forEach((j) => level(j, fits)); } putIn(k); }
    else if (pal !== undefined && makeBow(i, pal)) return; else if (A.length > 1 && nudge("The crossbow doesn't fit yet. ")) return; else if (A.length > 1 && S.work.length < N - 2) say('The crossbow goes in last, once the other ten pieces are in and lined up.');
    else say(docksFor(A, true).length || pal !== undefined ? WRONG : NOTYET);
  };
  b.onkeydown = (e) => {
    if (!inBall(i)) return; if (S.work.length < 2) return; const o = screen(new THREE.Vector3());
    const flat = DIRS.slice(0, 4).map((d) => ({ d, s: screen(V(d)).sub(o) })).sort((a, z) => z.s.x - a.s.x), near = flat.slice(1, 3).sort((a, z) => a.s.y - z.s.y);
    const d = { ArrowRight: flat[0].d, ArrowLeft: flat[3].d, ArrowUp: DIRS[4], ArrowDown: DIRS[5], PageUp: near[0].d, PageDown: near[1].d }[e.key]; if (!d) return;
    e.preventDefault(); const m = game.pull(S, i, d); if (!m) { say('That piece is held in place. Try another one, or another direction.'); return; }
    if (m.room === 12) takeOut(m.G, m.d); else shift(m.G, m.d, 1);
  };
});

// ---- turning: buttons by the chosen piece, or the arrow keys, also while holding a piece ----
const WAYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
window.addEventListener('keydown', (e) => { const i = drag?.mode === 'carry' && !drag.base ? drag.A[0] : chosen; if (!WAYS[e.key] || i < 0 || inBall(i)) return; e.preventDefault(); turnPiece(i, WAYS[e.key]); }, { signal });
for (const b of $('turns').children) b.onclick = () => { if (chosen >= 0) turnPiece(chosen, b.dataset.way); };
function placeTurns() {
  const on = !easy && chosen >= 0 && !drag && phase !== 'done' && !inBall(chosen), el = $('turns'); el.hidden = !on; if (!on) return;
  const s = screen(P[chosen].g.position).sub(new THREE.Vector2(box.left, box.top)), w = el.offsetWidth / 2 + 10; el.style.transform = `translate(${Math.min(box.width - w, Math.max(w, s.x)) - w + 10}px, ${Math.max(96, s.y - 128)}px)`;
}

// ---- hint arrow ----
const arrow = new THREE.Group(), ink = new THREE.MeshBasicMaterial({ color: 0x1a1a1a, depthTest: false, transparent: true });
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 3), ink), tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 24), ink);
shaft.position.y = 1.5; tip.position.y = 3.4; shaft.renderOrder = tip.renderOrder = 9; arrow.add(shaft, tip); scene.add(arrow);
function pointArrow() {
  arrow.visible = !!hint?.d && !drag; if (!arrow.visible) return;
  const d = V(hint.d), A = hint.type === 'place' ? hint.A : [...hint.G], off = (i) => (hint.type === 'place' ? hint.t : S.off[i]), c = new THREE.Vector3(); let far = -99;
  for (const i of A) { c.add(P[i].c).add(V(off(i))); for (const q of puzzle.pieces[i].cells) far = Math.max(far, V(q).addScalar(0.5).add(V(off(i))).dot(d)); }
  c.divideScalar(A.length); const base = c.addScaledVector(d, far + 0.9 - c.dot(d)); if (hint.type === 'place') { base.addScaledVector(d, 4.2); d.negate(); }
  arrow.position.copy(base); arrow.quaternion.setFromUnitVectors(V([0, 1, 0]), d);
}

// ---- motion: a critically damped spring, so pieces follow closely and settle without wobble ----
function spring(p, to, w, dt) { const e = Math.exp(-w * dt), x = p.pos.clone().sub(to), k = p.vel.clone().addScaledVector(x, w).multiplyScalar(dt); p.vel.addScaledVector(k, -w).multiplyScalar(e); p.pos.copy(to).addScaledVector(x.add(k), e); }
let last = performance.now(), sink = 0;                              // how far the table has moved down to make room
function step(now) {
  const dt = Math.min(0.04, (now - last) / 1000); last = now;
  if (drag?.rail) drag.rail.show += (drag.rail.s - drag.rail.show) * (calm ? 1 : 1 - Math.exp(-dt * 9));
  let need = 0; for (const p of P) if (inBall(p.i)) need = Math.min(need, p.pos.z + lowest([p.i], LEVEL, p.c) - 0.7 - TABLE);
  sink += (Math.max(need, -9) - sink) * (calm ? 1 : 1 - Math.exp(-dt * 14));
  for (const p of P) {
    let to = p.way[0] || p.goal, w = p.way.length ? 11 : p.stiff;
    if (drag?.mode === 'slide') {
      if (drag.m?.G.has(p.i)) { to = { ...p.goal, pos: p.goal.pos.clone().addScaledVector(V(drag.m.d), drag.t) }; w = 38; p.way = []; }
      else if (!drag.m && drag.lean && p.i === drag.i) { to = { ...p.goal, pos: p.goal.pos.clone().addScaledVector(V(drag.lean), 0.1) }; w = 30; }
    } else if (drag?.at && drag.A.includes(p.i)) {
      const mid = drag.A.length > 1 ? bowMid : p.c, rel = p.c.clone().sub(mid).applyQuaternion(p.turn); p.way = [];
      to = { pos: (drag.rail ? (drag.rail.d ? drag.rail.h.clone().addScaledVector(drag.rail.d, drag.rail.show) : drag.rail.h.clone()) : drag.at.clone()).add(rel), quat: p.turn, size: 1 }; w = drag.rail ? 20 : 30;
    }
    if (calm) { p.pos.copy(to.pos); p.quat.copy(to.quat); p.size = to.size; }
    else { spring(p, to.pos, w, dt); const k = 1 - Math.exp(-dt * 11); p.quat.slerp(to.quat, k); p.size += (to.size - p.size) * k; }
    if (p.way.length && p.pos.distanceTo(p.way[0].pos) < (p.way.length === 1 && inBall(p.i) ? 0.7 : 2.2)) p.way.shift();
    const down = inBall(p.i) || (drag?.at && drag.A.includes(p.i)) ? 0 : sink; p.sunk += (down - p.sunk) * (calm ? 1 : 1 - Math.exp(-dt * 14)); p.g.position.copy(p.pos); p.g.position.z += p.sunk; p.g.quaternion.copy(p.quat); p.g.scale.setScalar(p.size);
    const hinted = hint && (hint.G?.has(p.i) || hint.A?.includes(p.i)), held = drag && (drag.mode === 'slide' ? drag.m?.G.has(p.i) || p.i === drag.i : drag.A.includes(p.i) || drag.pal === p.i);
    const lit = hinted ? 0.62 + (calm ? 0 : 0.14 * Math.sin(now / 260)) : held ? 0.34 : chosen === p.i || (S.joined && BOW.includes(chosen) && BOW.includes(p.i)) ? 0.58 : p.focus ? 0.58 : !drag && hover === p.i ? 0.2 : 0;
    p.lit += (lit - p.lit) * (calm ? 1 : 0.2); for (const m of p.glow) { m.userData.lit.value = p.lit; const shut = inBall(p.i) ? Math.max(0, S.work.length / N - 0.3) / 0.7 : 0; m.userData.shut.value += (shut - m.userData.shut.value) * 0.1; }
  }
  if (spin) { const a = Math.min(1, spin + dt / 2.4), ease = (x) => x * x * (3 - 2 * x); camera.position.applyAxisAngle(V([0, 0, 1]), (ease(a) - ease(spin)) * Math.PI * 2); spin = a === 1 ? 0 : a; }
  pointArrow(); controls.update(); placeTurns(); ground(TABLE + sink);
  const az = Math.atan2(camera.position.y, camera.position.x) + 0.62; scene.environmentRotation.set(Math.PI / 2, 0, az); sun.position.set(-9, -11, 30).applyAxisAngle(V([0, 0, 1]), az);
  renderer.render(scene, camera);
}
scatter(); aim(); say('Drag a piece to slide it. Drag the background to turn the sphere.'); refresh(); renderer.setAnimationLoop(step);
watch.observe(root); if (import.meta.env.DEV) window.__lab = { turned, turnPiece, looksLike, docksFor, bowReady, outline, scatter, chosen: () => chosen, easy: () => easy, THREE, scene, camera, pick, P, game, V, screen, canvas, state: () => ({ S, phase, hint, drag, past: past.length }), step };
signal.addEventListener('abort', () => {
  renderer.setAnimationLoop(null); watch.disconnect(); controls.dispose(); $('keys').replaceChildren();
  scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
});
}
