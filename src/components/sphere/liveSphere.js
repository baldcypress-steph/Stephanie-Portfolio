// The small live sphere on the About page: leans gently towards the cursor and opens a little on hover.
// Framed exactly like about-sphere.webp, the Blender render it fades in over.
import * as THREE from "three";
import shape from "./liveSphere.json";

const LEAN = 0.16; // furthest lean, in radians (about 9 degrees)
const OPEN = 0.11; // how far the pieces drift apart on hover
const rad = THREE.MathUtils.degToRad;

const color = (hex) => {
  const c = new THREE.Color(hex);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};

// Pearl: lilac facing you, periwinkle as it curves away, sky blue at the edges
function pearl(open) {
  const m = new THREE.MeshPhysicalMaterial({
    metalness: 0.4,
    roughness: 0.24,
    clearcoat: 0.7,
    clearcoatRoughness: 0.16,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOpen = open;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vL;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvL = position;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vL; uniform float uOpen;")
      .replace(
        "#include <normal_fragment_begin>",
        `#include <normal_fragment_begin>
        float drift = 0.25 * (sin(vL.x * 0.5 + 1.3 * sin(vL.y * 0.37)) + sin(vL.y * 0.43 + vL.z * 0.55 + 1.7));
        float away = clamp(1.0 - abs(dot(normal, normalize(vViewPosition))) + drift * 0.3, 0.0, 1.0);
        vec3 tint = mix(${color(0xafaff0)}, ${color(0x9ba3ef)}, smoothstep(0.0, 0.25, away));
        tint = mix(tint, ${color(0x8f9cf0)}, smoothstep(0.25, 0.48, away));
        tint = mix(tint, ${color(0x94b0f3)}, smoothstep(0.48, 0.72, away));
        tint = mix(tint, ${color(0xb0d6fb)}, smoothstep(0.72, 1.0, away));
        diffuseColor.rgb = tint;`,
      )
      .replace(
        "#include <opaque_fragment>",
        `float seam = smoothstep(5.02, 4.74, length(vL)) * mix(1.0, 0.75, uOpen); // light fades between the pieces
        outgoingLight *= mix(vec3(1.0), vec3(0.13, 0.13, 0.36), seam);
        #include <opaque_fragment>`,
      );
  };
  return m;
}

// The render's lights: a pale room, one big round lamp above left, one tall pink one on the right
function studio(renderer) {
  const W = 512;
  const H = 256;
  const px = new Float32Array(W * H * 4);
  const v = new THREE.Vector3();
  const key = new THREE.Vector3(-10, 18, 14).normalize();
  const side = new THREE.Vector3(15, 2, 4).normalize();
  const across = new THREE.Vector3(0, 1, 0).cross(side).normalize();
  const up = side.clone().cross(across);
  const step = THREE.MathUtils.smoothstep;
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const th = ((j + 0.5) / H - 0.5) * Math.PI;
      const ph = ((i + 0.5) / W - 0.5) * Math.PI * 2;
      v.set(Math.cos(th) * Math.cos(ph), Math.sin(th), Math.cos(th) * Math.sin(ph));
      const k = 10.8 * (1 - step(v.angleTo(key), 0.24, 0.34));
      const s =
        v.dot(side) > 0
          ? 4.5 *
            (1 - step(Math.abs(v.dot(across)), 0.13, 0.25)) *
            (1 - step(Math.abs(v.dot(up)), 0.32, 0.5))
          : 0;
      px.set([0.96 + k + s, 0.98 + k + s * 0.93, 1.1 + k + s * 0.95, 1], (j * W + i) * 4);
    }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.FloatType);
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  const p = new THREE.PMREMGenerator(renderer);
  const out = p.fromEquirectangular(t).texture;
  p.dispose();
  t.dispose();
  return out;
}

async function load(signal) {
  const r = await fetch("/sphere/about-sphere.bin.gz", { signal });
  if (!r.ok) throw new Error(`about-sphere: ${r.status}`);
  const buf = await r.arrayBuffer();
  const [a, b] = new Uint8Array(buf, 0, 2); // some servers unpack .gz files on the way
  if (a !== 0x1f || b !== 0x8b) return buf;
  return new Response(
    new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip")),
  ).arrayBuffer();
}

/** Draws the sphere inside `root` until `signal` aborts. Calls `onReady` after the first picture. */
export async function startAboutSphere(root, signal, onReady) {
  const buf = await load(signal);
  if (signal.aborted) return;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, 1.5), 2));
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  root.append(canvas);

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  const camera = new THREE.PerspectiveCamera(23.91, 1, 1, 100);
  camera.position.z = 30;
  const open = { value: 0 };
  const material = pearl(open);

  // Blender's up is z, the browser's is y; then the turn chosen for the picture
  const base = new THREE.Group();
  base.matrixAutoUpdate = false;
  base.matrix
    .makeRotationX(rad(-90))
    .multiply(new THREE.Matrix4().makeRotationY(rad(10)))
    .multiply(new THREE.Matrix4().makeRotationX(rad(46)))
    .multiply(new THREE.Matrix4().makeRotationZ(rad(-12)));
  const lean = new THREE.Group();
  lean.add(base);
  scene.add(lean);

  const n = shape.vertices;
  const pos = new Int16Array(buf, 0, n * 3);
  const nor = new Int8Array(buf, n * 6, n * 4);
  const idx = new Uint16Array(buf, n * 10);
  const pieces = shape.parts.map((p) => {
    const g = new THREE.BufferGeometry();
    const at = Float32Array.from(pos.subarray(p.v0 * 3, (p.v0 + p.vn) * 3), (x) => (x / 32767) * 6);
    g.setAttribute("position", new THREE.BufferAttribute(at, 3));
    g.setAttribute(
      "normal",
      new THREE.BufferAttribute(nor.slice(p.v0 * 4, (p.v0 + p.vn) * 4), 4, true),
    );
    g.setIndex(new THREE.BufferAttribute(idx.slice(p.i0, p.i0 + p.in), 1));
    const mesh = new THREE.Mesh(g, material);
    base.add(mesh);
    return {
      mesh,
      out: new THREE.Vector3(...p.c).multiplyScalar(p.name.startsWith("hemi") ? 1.3 : 1),
    };
  });

  const touch = matchMedia("(hover: none)").matches;
  const goal = { x: 0, y: 0, open: 0 };
  const now = { x: 0, y: 0, open: 0 };
  let seen = false;
  let raf = 0;
  let last = 0;
  let dirty = true;

  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    if (touch) {
      goal.x = Math.sin(t / 3400) * 0.06;
      goal.y = Math.sin(t / 4600) * LEAN;
    }
    const ease = 1 - Math.exp(-dt * 3.2);
    let moving = touch;
    for (const k of ["x", "y", "open"]) {
      const d = goal[k] - now[k];
      if (Math.abs(d) > 0.0004) {
        now[k] += d * ease;
        moving = true;
      }
    }
    if (moving || dirty) {
      dirty = false;
      lean.rotation.set(now.x, now.y, 0);
      open.value = now.open;
      for (const p of pieces) p.mesh.position.copy(p.out).multiplyScalar(now.open * OPEN);
      renderer.render(scene, camera);
    }
    if (moving) wake();
  };
  const wake = () => {
    if (raf || !seen || document.hidden) return;
    raf = requestAnimationFrame(frame);
  };

  const resize = new ResizeObserver(() => {
    renderer.setSize(root.clientWidth, root.clientHeight);
    dirty = true;
    renderer.render(scene, camera);
  });
  resize.observe(root);
  const view = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    last = performance.now();
    wake();
  });
  view.observe(root);

  const listen = { signal, passive: true };
  if (!touch) {
    addEventListener(
      "pointermove",
      (e) => {
        if (!seen) return;
        const b = root.getBoundingClientRect();
        const dx = e.clientX - b.left - b.width / 2;
        const dy = e.clientY - b.top - b.height / 2;
        const far = Math.hypot(dx, dy);
        const pull = far ? Math.tanh(far / 320) / far : 0; // eases off with distance, so it never snaps
        goal.y = dx * pull * LEAN;
        goal.x = dy * pull * LEAN;
        goal.open = far < b.width * 0.42 ? 1 : 0;
        if (!raf) last = performance.now();
        wake();
      },
      listen,
    );
    document.documentElement.addEventListener(
      "pointerleave",
      () => {
        goal.x = goal.y = goal.open = 0;
        wake();
      },
      listen,
    );
  }
  document.addEventListener("visibilitychange", wake, listen);

  signal.addEventListener("abort", () => {
    cancelAnimationFrame(raf);
    resize.disconnect();
    view.disconnect();
    for (const p of pieces) p.mesh.geometry.dispose();
    scene.environment.dispose();
    material.dispose();
    renderer.dispose();
    canvas.remove();
  });
  renderer.setSize(root.clientWidth, root.clientHeight);
  renderer.render(scene, camera);
  onReady();
}
