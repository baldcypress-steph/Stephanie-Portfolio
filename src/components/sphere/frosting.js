// Pearly frosting: one material for every piece. Lilac facing you, periwinkle as it curves away, sky blue at the edges.
// Rounded edges and seams are worked out per pixel from each piece's exact shape.
import * as THREE from 'three';

// each piece's exact shape: a block, then up to three blocks cut out of it, all trimmed to the sphere
const S = [-6, 6, -1, 1, -2, 0], D = [-6, 6, -1, 1, 2, 6], notch = [-1, 1, -3, 3, 3, 9];
const FORMS = {
  hemi: [[-6, 6, -6, 6, 1, 6], [-1, 1, -9, 9, -3, 9], [-9, 9, -1, 1, -3, 3]], bar: [[-6, 6, -1, 1, 2, 3]],
  D: [D, notch], ND: [D, notch, [-1, 1, 0, 3, 0, 4]],
  E: [S, [-3, -1, -3, 3, -1, 3], [1, 3, -3, 3, -1, 3], [-1, 1, 0, 3, -5, 3]],
  normal: [S, [-3, 3, -3, 3, -1, 3]], wide: [S, [-3, 2, -3, 3, -1, 3]], slot: [S, [-3, -2, -3, 3, -1, 3]],
};
const HEMI = [FORMS.hemi[0], FORMS.hemi[1], [-9, 9, -1, 1, -3, 2]];          // the bar is moulded into the dome, with no seam between them
const lin = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
export function frosting(kind, seed = 0) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.17 });
  const b = kind === 'hemi' ? HEMI : FORMS[kind], mid = [], half = [];
  for (let i = 0; i < 4; i++) { const q = b[i] || [90, 91, 90, 91, 90, 91]; mid.push(new THREE.Vector3((q[0] + q[1]) / 2, (q[2] + q[3]) / 2, (q[4] + q[5]) / 2)); half.push(new THREE.Vector3((q[1] - q[0]) / 2, (q[3] - q[2]) / 2, (q[5] - q[4]) / 2)); }
  m.userData.lit = { value: 0 }; m.userData.shut = { value: 0 };
  m.customProgramCacheKey = () => 'frosting';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uMid: { value: mid }, uHalf: { value: half }, uBar: { value: kind === 'hemi' ? 1 : 0 }, uSeed: { value: new THREE.Vector3(seed * 3.7, seed * 1.9, seed * 5.3) }, uLit: m.userData.lit, uShut: m.userData.shut });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vL; uniform vec3 uMid[4], uHalf[4], uSeed; uniform float uBar, uLit, uShut; uniform mat3 normalMatrix;
      const float RAD = 0.24;
      float cutBox(vec3 p, int i) { vec3 q = abs(p - uMid[i]) - uHalf[i]; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0); }
      float form(vec3 p) {
        vec3 o = abs(p - uMid[0]) - uHalf[0]; float s = length(p) - 5.1, a = -cutBox(p, 1), b = -cutBox(p, 2), c = -cutBox(p, 3);
        float top = max(max(max(o.x, max(o.y, o.z)), s), max(a, max(b, c)));
        vec3 u = max(o + RAD, 0.0); vec4 v = max(vec4(s, a, b, c) + RAD, 0.0);
        float d = min(top + RAD, 0.0) + sqrt(dot(u, u) + dot(v, v)) - RAD;
        if (uBar > 0.5) { vec3 q = abs(p - vec3(0.0, 0.0, 2.5)) - vec3(1.6, 1.0, 0.5) + RAD; float e = length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - RAD; float k = max(0.2 - abs(d - e), 0.0) / 0.2; d = min(d, e) - k * k * 0.05; }
        return d;
      }
      float drift(vec3 p) { return 0.5 + 0.25 * (sin(p.x * 0.5 + 1.3 * sin(p.y * 0.37)) + sin(p.y * 0.43 + p.z * 0.55 + 1.7)); }`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec3 broad = normal;                                               // colour follows the big shape, not the rounded edge, so seams aren't outlined
        { const vec2 e = vec2(1.0, -1.0) * 0.006;
          vec3 g = e.xyy * form(vL + e.xyy) + e.yyx * form(vL + e.yyx) + e.yxy * form(vL + e.yxy) + e.xxx * form(vL + e.xxx);
          vec3 fine = normalize(normalMatrix * g); normal = normalize(mix(broad, fine, smoothstep(0.75, 0.95, dot(broad, fine)))); }
        float groove = uShut * smoothstep(5.085, 4.93, length(vL)) * smoothstep(0.995, 0.8, dot(broad, normalize(normalMatrix * vL)));   // seams deepen as the sphere closes up
        float away = clamp(1.0 - abs(dot(normalize(mix(broad, normal, 0.25)), normalize(vViewPosition))) + (drift(vL + uSeed) - 0.5) * 0.34, 0.0, 1.0);
        vec3 pearl = mix(${lin(0xb9b0e6)}, ${lin(0xa7a3e4)}, smoothstep(0.0, 0.25, away));
        pearl = mix(pearl, ${lin(0x93a3e8)}, smoothstep(0.25, 0.48, away)); pearl = mix(pearl, ${lin(0x8dbbf0)}, smoothstep(0.48, 0.72, away)); pearl = mix(pearl, ${lin(0xa9e0f7)}, smoothstep(0.72, 1.0, away));
        diffuseColor.rgb = mix(pearl, ${lin(0x4a20d8)}, uLit);`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal = normal;\n#endif')
      .replace('#include <opaque_fragment>', 'outgoingLight *= mix(vec3(1.0), vec3(0.27, 0.25, 0.62), groove);\n#include <opaque_fragment>');
  };
  return m;
}

// The same light as the Blender render: a soft pale room with a few tall lamps whose edges melt away.
export function paleStudio(renderer) {
  const W = 512, H = 256, px = new Float32Array(W * H * 4), v = new THREE.Vector3(), S = THREE.MathUtils.smoothstep;
  const lamps = [[-.62, .72, .5, .085, .5, 9], [.62, .8, .16, .1, .45, 8], [-.9, .3, -.35, .4, .6, 1.3], [.2, .5, -.95, .8, .16, 1.4]].map(([x, y, z, w, h, k]) => { const d = new THREE.Vector3(x, y, z).normalize(), r = new THREE.Vector3(0, 1, 0).cross(d).normalize(); return { d, r, u: d.clone().cross(r), w, h, k }; });
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const th = ((j + 0.5) / H - 0.5) * Math.PI, ph = ((i + 0.5) / W - 0.5) * Math.PI * 2; v.set(Math.cos(th) * Math.cos(ph), Math.sin(th), Math.cos(th) * Math.sin(ph));
    let L = 0.62 + 0.12 * S(v.y, 0, 1) + 0.2 * S(-v.y, 0, 0.5) - 0.32 * S(-v.y, 0.6, 1);
    for (const l of lamps) { const f = v.dot(l.d); if (f > 0) L += l.k * Math.exp(-((v.dot(l.r) / l.w) ** 2) - (v.dot(l.u) / l.h) ** 4); }
    px.set([L * 0.95, L * 0.96, L * 1.05, 1], (j * W + i) * 4);
  }
  const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const p = new THREE.PMREMGenerator(renderer), out = p.fromEquirectangular(t).texture; p.dispose(); t.dispose(); return out;
}
