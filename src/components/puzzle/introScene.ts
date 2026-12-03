/**
 * The homepage intro, as approved in the lab:
 * idle (breathing, soft press under the cursor, lean towards the cursor, drifting light, floating piece that reacts to hover)
 * → click the floating piece → magnet snap → ripple → erratic burst (slow motion) → pieces fall off the screen.
 * In the burst a few pieces are thrown high (never past the top), and the placed piece is thrown out of the top
 * of the screen; it drops back in beside "problem solver" once the site appears (HeadlinePiece).
 */
import {
  DirectionalLight, Group, MathUtils, Mesh, PerspectiveCamera, Plane, Raycaster,
  Scene, Vector2, Vector3, WebGLRenderer, ACESFilmicToneMapping, Euler, Quaternion,
} from "three";
import { COLS, MISSING, ROWS, type PieceBuffers } from "./geometry";
import { pearlMaterial, studioEnvironment, toGeometry } from "./materials";
import type { PieceHandoff } from "./shared";

const D = 10; // camera distance
const SPACE = 0.18; // white space around the puzzle (share of the screen on each side)
const SIDE = 1.3; // gap from the puzzle's right edge to the floating piece
const BURST_SPEED = 0.6; // 1 = original pace; lower = the same burst in slow motion
const G = -24;

type Piece = Mesh & {
  userData: {
    r: number; c: number; s: number; v: number; rx: number; ry: number;
    p0?: Vector3; vel?: Vector3; w?: Vector3; launch?: number; flying?: boolean;
    wob?: number; wobA?: number; g?: number; drag?: number;
  };
};

export type IntroCallbacks = {
  onPlaced?: () => void;
  onBurst?: () => void;
  onDone?: () => void;
  /** Where the placed piece will end up (the slot beside "problem solver"), so it is thrown out towards it. */
  target?: () => DOMRect | null;
  /** The placed piece has left through the top of the screen. */
  onFlungOut?: (h: PieceHandoff) => void;
};

export function createIntro(canvas: HTMLCanvasElement, pieces: PieceBuffers[], cb: IntroCallbacks) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio * 1.25, 2.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const scene = new Scene();
  scene.environment = studioEnvironment(renderer);
  const key = new DirectionalLight(0xffffff, 1);
  key.position.set(3, 4, 5);
  scene.add(key);
  const soft = new DirectionalLight(0xffffff, 0);
  scene.add(soft);
  const cam = new PerspectiveCamera(35, 1, 0.1, 100);
  cam.position.set(0, 0, D);

  const mat = pearlMaterial();
  const wall = new Group();
  scene.add(wall);
  const tiles: Piece[] = [];
  let spare!: Piece;
  const home = new Vector3();
  for (const p of pieces) {
    const m = new Mesh(toGeometry(p), mat) as unknown as Piece;
    m.position.set(p.c + 0.5 - COLS / 2, p.r + 0.5 - ROWS / 2, 0);
    m.userData = { r: p.r, c: p.c, s: 1, v: 0, rx: 0, ry: 0 };
    wall.add(m);
    if (p.r === MISSING.r && p.c === MISSING.c) {
      home.copy(m.position);
      m.position.set(COLS / 2 + SIDE, home.y, 0.25);
      m.rotation.set(0.12, -0.25, 0.15);
      spare = m;
    } else tiles.push(m);
  }
  const spareY = spare.position.y;

  let vh = 0;
  const fit = () => {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    vh = 2 * D * Math.tan(MathUtils.degToRad(17.5));
    const vw = vh * cam.aspect;
    const k = Math.min((vw * (1 - 2 * SPACE)) / (COLS + 2 * (SIDE + 0.7)), (vh * (1 - 2 * SPACE)) / ROWS);
    wall.scale.setScalar(k); // square pieces, never stretched
  };
  fit();
  window.addEventListener("resize", fit);

  // pointer
  const wp = new Vector3();
  const mouse = new Vector2(), ray = new Raycaster(), plane = new Plane(), hitP = new Vector3(), local = new Vector3();
  let inside = false;
  const onMove = (e: PointerEvent) => { mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1); inside = true; };
  const onLeave = () => { inside = false; };
  const overSpare = () => { ray.setFromCamera(mouse, cam); return ray.intersectObject(spare).length > 0; };
  let phase: "idle" | "snap" | "ripple" | "burst" | "done" = "idle";
  let t0 = 0, landT = 0, rippleEnd = 0;
  const from = new Vector3(), rot0 = new Euler();
  const onClick = (e: MouseEvent) => {
    if (phase !== "idle") return;
    onMove(e as PointerEvent);
    if (!overSpare()) return;
    phase = "snap"; t0 = clock(); from.copy(spare.position); rot0.copy(spare.rotation);
    canvas.style.cursor = "";
  };
  window.addEventListener("pointermove", onMove);
  document.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("click", onClick);

  const start = performance.now();
  const clock = () => (performance.now() - start) / 1000;
  let last = 0, lx = 0, ly = 0, press = 0, spareHover = 0, raf = 0;
  const wander = (t: number, seed: number) => Math.sin(t * 0.071 + seed) * 0.5 + Math.sin(t * 0.113 + seed * 2.3) * 0.3 + Math.sin(t * 0.049 + seed * 4.1) * 0.2;
  const smooth = (e0: number, e1: number, x: number) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
  const rand = (a: number, b: number) => a + Math.random() * (b - a);

  let spareOut = true, dir = -1;
  const q = new Quaternion(), eul = new Euler();

  /** Simulates a piece's flight (same physics as the burst) and returns the highest point its centre reaches on screen (1 = top edge). */
  function peakOf(m: Piece, vel: Vector3, stopAt = Infinity) {
    const u = m.userData, p = m.position.clone(), v = vel.clone(), h = 1 / 60;
    let best = -9;
    for (let i = 0; i < 900; i++) {
      v.y += G * u.g! * h;
      v.multiplyScalar(Math.exp(-h * u.drag!));
      p.addScaledVector(v, h);
      best = Math.max(best, wall.localToWorld(p.clone()).project(cam).y);
      if (best > stopAt || v.y < 0) break;
    }
    return best;
  }

  // a handful of pieces are thrown high, peaking near the top of the screen but never past it, so the one that
  // does fly out (the placed piece) is simply the one thrown hardest. Their timing, tumbling, drag and gravity are unchanged.
  function throwSomeHigh() {
    const pool = tiles.slice().sort(() => Math.random() - 0.5).slice(0, 7);
    for (const m of pool) {
      const u = m.userData, ang = Math.PI / 2 + rand(-0.55, 0.55), target = rand(0.66, 0.86);
      const vel = (sp: number) => new Vector3(Math.cos(ang) * sp, Math.sin(ang) * sp, u.vel!.z);
      let lo = 1, hi = 80;
      for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (peakOf(m, vel(mid)) < target) lo = mid; else hi = mid; }
      u.vel = vel(lo);
    }
  }

  // the placed piece flies like any other burst piece, just thrown upwards (leaning towards the headline) hard enough to clear the top
  function flingSpare() {
    const i = tiles.indexOf(spare);
    if (i >= 0) tiles.splice(i, 1);
    const slot = cb.target?.();
    spare.getWorldPosition(wp).project(cam);
    const sx = ((wp.x + 1) / 2) * window.innerWidth;
    dir = slot ? (slot.left + slot.width / 2 < sx ? -1 : 1) : -1;
    const u = spare.userData;
    u.g = rand(0.8, 1.1); u.drag = rand(0.2, 0.5); u.wob = rand(2, 5); u.wobA = rand(1, 3);
    u.w = new Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(5, 9));
    u.launch = rand(0, 0.14); u.flying = false;
    const ang = Math.PI / 2 - dir * rand(0.22, 0.4), vz = rand(2.5, 4);
    const vel = (sp: number) => new Vector3(Math.cos(ang) * sp, Math.sin(ang) * sp, vz);
    let sp = 2;
    while (peakOf(spare, vel(sp), 1.25) <= 1.25 && sp < 120) sp += 0.4;
    u.vel = vel(sp * 1.12); // a little to spare, so it doesn't stall at the edge
    spareOut = false;
  }

  function fly(m: Piece, te: number, bdt: number) {
    const u = m.userData;
    if (te < u.launch!) return false;
    if (!u.flying) { u.flying = true; m.scale.z = 1; }
    u.vel!.y += G * u.g! * bdt;
    u.vel!.multiplyScalar(Math.exp(-bdt * u.drag!));
    m.position.addScaledVector(u.vel!, bdt);
    const fl = Math.sin((te - u.launch!) * u.wob!) * u.wobA!;
    m.rotation.x += (u.w!.x + fl) * bdt;
    m.rotation.y += (u.w!.y - fl * 0.6) * bdt;
    m.rotation.z += u.w!.z * bdt;
    return true;
  }

  function startBurst(now: number) {
    phase = "burst"; t0 = now;
    flingSpare();
    for (const m of tiles) {
      const u = m.userData;
      const off = new Vector2(m.position.x - home.x, m.position.y - home.y), d = off.length();
      const dir = d ? off.divideScalar(d) : new Vector2(rand(-1, 1), rand(-1, 1)).normalize();
      // erratic: uneven timing, scattered directions, the odd piece flung harder, uneven tumbling
      u.launch = rand(0, 0.14) + d * 0.012;
      const ang = Math.atan2(dir.y, dir.x) + rand(-0.7, 0.7), wild = Math.random() < 0.18 ? rand(1.5, 2.1) : 1, sp = rand(3.5, 8.5) * wild;
      u.vel = new Vector3(Math.cos(ang) * sp, Math.sin(ang) * sp + rand(3, 8), rand(2.5, 7.5) * (d < 1.6 ? 1.4 : 1));
      u.w = new Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(4, 13));
      u.wob = rand(2, 7); u.wobA = rand(1, 4); u.g = rand(0.8, 1.3); u.drag = rand(0.2, 0.7);
      u.p0 = m.position.clone(); u.flying = false;
    }
    throwSomeHigh();
    cb.onBurst?.();
  }

  function frame() {
    raf = requestAnimationFrame(frame);
    const now = clock(), dt = Math.min(now - last, 0.05);
    last = now;
    const ease = 1 - Math.exp(-dt * 5);

    // lean towards the cursor
    const tx = inside ? -mouse.y * 0.16 : 0, ty = inside ? mouse.x * 0.22 : 0;
    wall.rotation.x += (tx - wall.rotation.x) * 0.05;
    wall.rotation.y += (ty - wall.rotation.y) * 0.05;

    if (phase === "burst") {
      const te = (now - t0) * BURST_SPEED, bdt = dt * BURST_SPEED;
      let gone = 0;
      for (const m of tiles) {
        if (!fly(m, te, bdt)) continue;
        // a piece counts as gone only once all of it is below the bottom edge of the screen (or behind the camera)
        m.getWorldPosition(wp);
        const depth = cam.position.z - wp.z;
        const r = (0.85 * wall.scale.x) / (depth * Math.tan(MathUtils.degToRad(cam.fov / 2)));
        wp.project(cam);
        if (depth <= 0.1 || wp.y + r < -1) gone++;
      }
      if (!spareOut && fly(spare, te, bdt)) {
        spare.getWorldPosition(wp).project(cam);
        if (wp.y > 1.25) { // it has left through the top of the screen
          spareOut = true;
          spare.visible = false;
          eul.setFromQuaternion(spare.getWorldQuaternion(q));
          cb.onFlungOut?.({ rot: [eul.x, eul.y, eul.z], dir });
        }
      }
      if (gone === tiles.length && spareOut) { phase = "done"; cb.onDone?.(); }
      renderer.render(scene, cam);
      return;
    }
    if (phase === "done") return;

    if (phase === "snap") {
      // magnet: starts slow, speeds up as it nears the hole
      const p = Math.min(1, (now - t0) / 0.7), e = Math.pow(p, 2.4);
      spare.position.lerpVectors(from, home, e);
      spare.rotation.set(rot0.x * (1 - e), rot0.y * (1 - e), rot0.z * (1 - e));
      spare.scale.setScalar(1 + spareHover * 0.08 * (1 - e));
      if (p >= 1) {
        phase = "ripple"; landT = now;
        spare.position.copy(home); spare.rotation.set(0, 0, 0); spare.scale.setScalar(1);
        spare.userData.s = 0.6; spare.userData.v = 0;
        tiles.push(spare);
        rippleEnd = Math.max(...tiles.map((m) => m.position.distanceTo(home))) * 0.09 + 0.6;
        cb.onPlaced?.();
      }
    }

    // soft press: where the cursor meets the flat wall (not the pieces, so it can't flicker between them)
    let px = 1e9, py = 1e9;
    const pressOn = inside && phase === "idle";
    press += ((pressOn ? 1 : 0) - press) * (1 - Math.exp(-dt * 4));
    if (pressOn) {
      wall.updateMatrixWorld();
      plane.setFromNormalAndCoplanarPoint(new Vector3(0, 0, 1).applyQuaternion(wall.quaternion), wall.position);
      ray.setFromCamera(mouse, cam);
      if (ray.ray.intersectPlane(plane, hitP)) { local.copy(hitP); wall.worldToLocal(local); px = local.x; py = local.y; }
    }

    for (const m of tiles) {
      const u = m.userData;
      let target = 1 + Math.sin(now * 1.1 + u.c * 0.6 + u.r * 0.45) * 0.05; // breathing
      const d = Math.hypot(m.position.x - px, m.position.y - py);
      target -= 0.45 * press * (1 - smooth(0.3, 1.6, d));
      if (phase === "ripple") {
        const tau = now - landT - m.position.distanceTo(home) * 0.09;
        if (tau > 0 && tau < 0.6) target += 0.4 * Math.sin((Math.PI * tau) / 0.6);
      }
      u.s += (target - u.s) * (phase === "ripple" ? 1 - Math.exp(-dt * 14) : ease);
      if (m === spare && phase === "ripple") { u.v = u.v * 0.8 + (target - u.s) * 0.25; u.s += u.v; } // landing bounce
      m.scale.z = u.s;
      // pieces around the cursor tip gently inwards, like a cushion being pressed
      const dx = m.position.x - px, dy = m.position.y - py;
      const ring = press * smooth(0.2, 0.9, d) * (1 - smooth(0.9, 2.2, d)) * 0.09;
      const trx = d < 50 ? (dy / (d || 1)) * ring : 0, try_ = d < 50 ? (-dx / (d || 1)) * ring : 0;
      u.rx += (trx - u.rx) * ease; u.ry += (try_ - u.ry) * ease;
      m.rotation.x = u.rx; m.rotation.y = u.ry;
    }

    if (phase === "idle") {
      // the floating piece bobs, and lifts and turns towards you on hover
      const over = inside && overSpare();
      canvas.style.cursor = over ? "pointer" : "";
      spareHover += ((over ? 1 : 0) - spareHover) * (1 - Math.exp(-dt * 8));
      spare.position.y = spareY + Math.sin(now * 1.6) * 0.1;
      spare.position.z = 0.25 + spareHover * 0.5;
      spare.rotation.set(
        0.12 - spareHover * 0.1 - mouse.y * 0.15 * spareHover,
        -0.25 + spareHover * 0.15 + mouse.x * 0.2 * spareHover,
        0.15 + Math.sin(now * 0.9) * 0.05,
      );
      spare.scale.setScalar(1 + spareHover * 0.08);
    }
    if (phase === "ripple" && now - landT > rippleEnd + 0.35) startBurst(now);

    // drifting light that also follows the cursor; broad and angled, never a visible spot
    lx += ((inside ? mouse.x : 0) - lx) * ease * 0.6;
    ly += ((inside ? mouse.y : 0) - ly) * ease * 0.6;
    scene.environmentRotation.y = wander(now * 1.8, 0) * 1.4 + lx * 0.9;
    scene.environmentRotation.x = wander(now * 1.8, 1.7) * 0.4 - ly * 0.4;
    soft.position.set(wander(now, 3.1) * 6, wander(now, 5.3) * 5, 3);
    soft.intensity = 0.6 + (wander(now * 1.8, 7.7) + 1) * 0.45;

    renderer.render(scene, cam);
  }
  frame();

  return {
    dispose() {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("click", onClick);
      wall.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); });
      mat.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
