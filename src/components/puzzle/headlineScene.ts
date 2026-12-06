/**
 * The puzzle piece that sits at the end of "problem solver" in the homepage headline.
 * After the intro it drops in from above (it was thrown out of the top of the screen in the burst):
 * it falls still turning, lands on one edge and rocks flat. Once seated it has the intro's idle life, quieter:
 * gentle breathing, its face turning to follow the cursor and slowly drifting light.
 *
 * The canvas is larger than the slot (it reaches up to the top of the hero) so the piece can fall into view.
 * The camera renders just that part of a full-screen view, so the piece looks exactly as it did in the intro.
 */
import {
  ACESFilmicToneMapping, DirectionalLight, MathUtils, Mesh, PerspectiveCamera, Scene, Vector3, WebGLRenderer,
} from "three";
import { MISSING, type PieceBuffers } from "./geometry";
import { pearlMaterial, studioEnvironment, toGeometry } from "./materials";
import type { PieceHandoff } from "./shared";

const D = 10; // same camera as the intro
const FOV = 35;
const BURST_SPEED = 0.6; // the drop plays in the same slow motion as the burst
const DROP_DELAY = 0.55; // seconds after the site starts to appear
const REST = [0.06, -0.18, 0.1] as const; // how it sits: turned a touch so the knobs and rim catch the light
const SIZE = 1.2; // piece size relative to the slot height
const AIM_DEPTH = 420; // px: how far in front of the screen the piece "looks" from; smaller = sharper turn
const AIM_MAX = 0.75; // radians: the most it turns towards the cursor

export function createHeadlinePiece(canvas: HTMLCanvasElement, slot: HTMLElement, pieces: PieceBuffers[], still: boolean) {
  // the same piece the visitor clicks in during the intro
  const piece = pieces.find((p) => p.r === MISSING.r && p.c === MISSING.c);
  if (!piece) return null;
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
  const cam = new PerspectiveCamera(FOV, 1, 0.1, 100);
  cam.position.set(0, 0, D);

  const geo = toGeometry(piece);
  geo.computeBoundingBox();
  const c = new Vector3();
  geo.boundingBox!.getCenter(c);
  geo.translate(-c.x, -c.y, -c.z);
  geo.computeBoundingBox();
  const b = geo.boundingBox!;
  const span = Math.max(b.max.x - b.min.x, b.max.y - b.min.y);
  const mat = pearlMaterial();
  const mesh = new Mesh(geo, mat);
  mesh.visible = false;
  scene.add(mesh);

  // the canvas covers the slot plus room to the sides, and reaches up to the top of the hero section
  const section = slot.closest("section") ?? document.body;
  const layout = () => {
    const s = slot.getBoundingClientRect(), top = section.getBoundingClientRect().top;
    const padX = s.width * 1.4, padB = s.height * 0.7, up = s.top - top;
    Object.assign(canvas.style, {
      left: `${-padX}px`, top: `${-up}px`, width: `${s.width + 2 * padX}px`, height: `${up + s.height + padB}px`,
    });
    renderer.setSize(s.width + 2 * padX, up + s.height + padB, false);
  };
  layout();
  window.addEventListener("resize", layout);

  const vh = 2 * D * Math.tan(MathUtils.degToRad(FOV / 2)); // world height of the full screen at z = 0
  const pxw = () => vh / window.innerHeight;
  const toWorld = (x: number, y: number) =>
    new Vector3((x - window.innerWidth / 2) * pxw(), (window.innerHeight / 2 - y) * pxw(), 0);

  // cursor position in px (aim) and as -1..1 across the screen (light)
  let px = 0, py = 0, mx = 0, my = 0, lx = 0, ly = 0, ax = 0, ay = 0, inside = false;
  const onMove = (e: PointerEvent) => {
    px = e.clientX; py = e.clientY;
    mx = (px / window.innerWidth) * 2 - 1; my = -(py / window.innerHeight) * 2 + 1; inside = true;
  };
  const onLeave = () => { inside = false; };
  window.addEventListener("pointermove", onMove);
  document.addEventListener("pointerleave", onLeave);

  const wander = (t: number, seed: number) => Math.sin(t * 0.071 + seed) * 0.5 + Math.sin(t * 0.113 + seed * 2.3) * 0.3 + Math.sin(t * 0.049 + seed * 4.1) * 0.2;
  const near = (a: number, to: number) => to + ((((a - to) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
  const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);

  let mode: "hidden" | "drop" | "seated" = "hidden";
  let dropAt = 0, dir = -1;
  let fromRot: readonly [number, number, number] = [0, 0, 0.6];
  const start = performance.now();
  const clock = () => (performance.now() - start) / 1000;

  let raf = 0, last = 0, onScreen = true;
  function frame() {
    raf = 0;
    const now = clock(), dt = Math.min(now - last, 0.05);
    last = now;
    if (mode === "hidden") return;

    // render only this canvas's part of a full-screen view
    const r = canvas.getBoundingClientRect();
    cam.aspect = window.innerWidth / window.innerHeight;
    cam.setViewOffset(window.innerWidth, window.innerHeight, r.left, r.top, r.width, r.height);
    cam.updateProjectionMatrix();

    const s = slot.getBoundingClientRect();
    const home = toWorld(s.left + s.width / 2, s.top + s.height / 2), size = (s.height * SIZE * pxw()) / span;
    let rx: number = REST[0], ry: number = REST[1], rz: number = REST[2], arrived = 1;
    const pos = home.clone();

    if (mode === "drop") {
      const t = (now - dropAt) * BURST_SPEED;
      const g = 16, v0 = 2, fromY = toWorld(0, -60).y, hgt = fromY - home.y;
      const tf = (-v0 + Math.sqrt(v0 * v0 + 2 * g * hgt)) / g;
      const tilt = [0.32 * dir, -0.22 * dir]; // comes down slightly on one edge
      mesh.visible = t > 0;
      if (t < tf) {
        // falls under gravity (already moving as it comes into view), still turning, the spin slowing as it falls
        const tt = Math.max(t, 0), p = tt / tf, e = 1 - (1 - p) * (1 - p);
        pos.y = fromY - v0 * tt - 0.5 * g * tt * tt;
        pos.x = home.x - dir * 0.5 * (1 - p); // still drifting the way it was thrown
        rx += (near(fromRot[0], rx) - rx) * (1 - e) + tilt[0]! * e;
        ry += (near(fromRot[1], ry) - ry) * (1 - e);
        rz += (near(fromRot[2], rz) - rz) * (1 - e) + tilt[1]! * e;
        arrived = 0;
      } else {
        const k = t - tf, rock = Math.exp(-5 * k) * Math.cos(k * 12); // rocks down onto its face, smaller each time
        rx += tilt[0]! * rock;
        rz += tilt[1]! * rock;
        pos.y += Math.max(0, Math.sin(k * 11)) * Math.exp(-8 * k) * 0.12; // the tiniest hop as it lands
        arrived = clamp01(k / 0.6);
        if (k > 3) mode = "seated";
      }
    }

    // seated: the intro's idle life, quieter
    if (!still) {
      const life = clamp01(arrived * 1.5), e = 1 - Math.exp(-dt * 3);
      lx += ((inside ? mx : 0) - lx) * e; ly += ((inside ? my : 0) - ly) * e;
      // turn the face towards the cursor: the angle from the piece's centre to the pointer
      const dx = inside ? px - (s.left + s.width / 2) : 0, dy = inside ? py - (s.top + s.height / 2) : 0;
      const tx = Math.max(-AIM_MAX, Math.min(AIM_MAX, Math.atan2(dx, AIM_DEPTH)));
      const ty = Math.max(-AIM_MAX, Math.min(AIM_MAX, Math.atan2(dy, AIM_DEPTH)));
      const ea = 1 - Math.exp(-dt * 6);
      ax += (tx - ax) * ea; ay += (ty - ay) * ea;
      rx += ay * life;
      ry += ax * life;
      scene.environmentRotation.y = wander(now * 1.8, 0) * 1.4 + lx * 0.9;
      scene.environmentRotation.x = wander(now * 1.8, 1.7) * 0.4 - ly * 0.4;
      soft.position.set(wander(now, 3.1) * 6, wander(now, 5.3) * 5, 3);
      soft.intensity = 0.6 + (wander(now * 1.8, 7.7) + 1) * 0.45;
      mesh.scale.setScalar(size * (1 + Math.sin(now * 1.6) * 0.03 * life));
    } else {
      soft.intensity = 1;
      soft.position.set(-3, 3, 3);
      mesh.scale.setScalar(size);
    }
    mesh.position.copy(pos);
    mesh.rotation.set(rx, ry, rz);
    renderer.render(scene, cam);

    // keep animating while it's on screen; a still piece only needs a redraw when something moves
    if (onScreen && (!still || mode === "drop")) raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

  const io = new IntersectionObserver(([e]) => { onScreen = !!e?.isIntersecting; if (onScreen) kick(); });
  io.observe(canvas);
  const onScroll = () => { if (still) kick(); };
  window.addEventListener("scroll", onScroll, { passive: true });
  const ro2 = new ResizeObserver(() => { layout(); kick(); });
  ro2.observe(section);

  return {
    /** Drop in from above, shortly after the site starts to appear. */
    drop(h: PieceHandoff | null) {
      if (h) { fromRot = h.rot; dir = h.dir; }
      mode = "drop";
      dropAt = clock() + DROP_DELAY;
      kick();
    },
    /** Straight into place: no intro, or Skip intro. */
    seat() {
      mode = "seated";
      mesh.visible = true;
      kick();
    },
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro2.disconnect();
      window.removeEventListener("resize", layout);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
      geo.dispose();
      mat.dispose();
      scene.environment?.dispose();
      renderer.dispose();
    },
  };
}
