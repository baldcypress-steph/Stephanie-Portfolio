/**
 * Puzzle piece shapes for the homepage intro.
 *
 * Every shared edge gets its own knob (direction, size, position, width,
 * height and lean), seeded so the puzzle looks the same on every visit.
 * Pieces are extruded with a rounded rim that curves inwards, so
 * neighbouring pieces never overlap.
 */
import { ExtrudeGeometry, Shape, SplineCurve, Vector2 } from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const COLS = 8;
export const ROWS = 6;
/** The piece that starts out of the puzzle, floating beside it. */
export const MISSING = { r: Math.floor(ROWS / 2) - 1, c: COLS - 2 };
const SEED = 7;

type Edge = { s: number; k: number; off: number; w: number; h: number; tilt: number };
type Pt = [number, number];

const KNOB: Pt[] = [
  [-0.4, 0], [-0.22, 0], [-0.19, 0.09], [-0.27, 0.21], [-0.2, 0.35], [0, 0.41],
  [0.2, 0.35], [0.27, 0.21], [0.19, 0.09], [0.22, 0], [0.4, 0],
];
const KNOB_PTS = new SplineCurve(KNOB.map(([t, n]) => new Vector2(t, n))).getPoints(80);

function makeEdges(cols: number, rows: number) {
  let st = SEED * 9301 + cols * 131 + rows;
  const rnd = () => (st = (st * 16807) % 2147483647) / 2147483647;
  const one = (): Edge => ({
    s: rnd() < 0.5 ? 1 : -1,
    k: 0.64 + rnd() * 0.1,
    off: (rnd() - 0.5) * 0.1,
    w: 0.92 + rnd() * 0.14,
    h: 0.9 + rnd() * 0.18,
    tilt: (rnd() - 0.5) * 0.24,
  });
  const hE = new Map<string, Edge>();
  const vE = new Map<string, Edge>();
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      hE.set(`${r},${c}`, one());
      vE.set(`${r},${c}`, one());
    }
  return { hE, vE };
}

function edge(horiz: boolean, fixed: number, a: number, b: number, e: Edge | null): Pt[] {
  const lo = Math.min(a, b), hi = Math.max(a, b), mid = (lo + hi) / 2, p: Pt[] = [];
  const line = (u0: number, u1: number) => {
    for (let i = 0; i <= 24; i++) {
      const u = u0 + ((u1 - u0) * i) / 24;
      p.push(horiz ? [u, fixed] : [fixed, u]);
    }
  };
  if (!e) line(lo, hi);
  else {
    const m = mid + e.off;
    line(lo, m - 0.4 * e.k * e.w);
    for (const q of KNOB_PTS) {
      const along = m + (q.x * e.w + q.y * e.tilt) * e.k;
      const across = fixed + e.s * q.y * e.h * e.k;
      p.push(horiz ? [along, across] : [across, along]);
    }
    line(m + 0.4 * e.k * e.w, hi);
  }
  return a <= b ? p : p.reverse();
}

function roundCorner(pts: Pt[], cx: number, cy: number, sx: number, sy: number, rad: number): Pt[] {
  const ox = cx + sx * rad, oy = cy + sy * rad;
  return pts.map(([x, y]) => {
    if ((x - ox) * sx < 0 && (y - oy) * sy < 0 && Math.abs(x - cx) <= rad + 1e-9 && Math.abs(y - cy) <= rad + 1e-9) {
      const dx = x - ox, dy = y - oy, l = Math.hypot(dx, dy) || 1;
      return [ox + (dx / l) * rad, oy + (dy / l) * rad];
    }
    return [x, y];
  });
}

function outline(c: number, r: number, cols: number, rows: number, edges: ReturnType<typeof makeEdges>) {
  const { hE, vE } = edges;
  const x0 = c, x1 = c + 1, y0 = r, y1 = r + 1;
  const top = r > 0 ? hE.get(`${r - 1},${c}`)! : null;
  const bot = r < rows - 1 ? hE.get(`${r},${c}`)! : null;
  const rt = c < cols - 1 ? vE.get(`${r},${c}`)! : null;
  const lf = c > 0 ? vE.get(`${r},${c - 1}`)! : null;
  const sides = [edge(true, y0, x0, x1, top), edge(false, x1, y0, y1, rt), edge(true, y1, x1, x0, bot), edge(false, x0, y1, y0, lf)];
  let pts: Pt[] = [];
  for (const s of sides)
    for (const q of s.slice(0, -1)) {
      const l = pts[pts.length - 1];
      if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-6) pts.push(q);
    }
  // round each piece's own square corners a little so the rim never pinches
  for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const)
    pts = roundCorner(pts, cx, cy, sx, sy, 0.07);
  // larger rounding on the puzzle's four outer corners
  const W = cols, H = rows;
  for (const [cx, cy, sx, sy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]] as const)
    pts = roundCorner(pts, cx, cy, sx, sy, 0.45);
  // resample evenly so the rim has no tiny or uneven segments to trip over
  {
    const n = pts.length, L = [0];
    for (let i = 1; i <= n; i++) {
      const a = pts[i - 1]!, b = pts[i % n]!;
      L.push(L[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const step = 0.02, out: Pt[] = [];
    let j = 0;
    for (let d = 0; d < L[n]! - step / 2; d += step) {
      while (L[j + 1]! < d) j++;
      const a = pts[j]!, b = pts[(j + 1) % n]!, k = (d - L[j]!) / (L[j + 1]! - L[j]! || 1);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
    }
    pts = out;
  }
  // soften the joints where a knob meets the straight edge
  for (let pass = 0; pass < 6; pass++) {
    const n = pts.length;
    pts = pts.map((q, i) => {
      const a = pts[(i - 1 + n) % n]!, b = pts[(i + 1) % n]!;
      return [q[0] * 0.5 + (a[0] + b[0]) * 0.25, q[1] * 0.5 + (a[1] + b[1]) * 0.25];
    });
  }
  return new Shape(pts.map((q) => new Vector2(q[0], q[1])));
}

export type PieceBuffers = { r: number; c: number; position: Float32Array; normal: Float32Array };

/** Builds every piece, centred on its own middle. Slow (about a second), so run it in a worker. */
export function buildPieces(cols = COLS, rows = ROWS): PieceBuffers[] {
  const edges = makeEdges(cols, rows);
  const out: PieceBuffers[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const ex = new ExtrudeGeometry(outline(c, r, cols, rows, edges), {
        depth: 0.14, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.07, bevelOffset: -0.07,
        bevelSegments: 10, curveSegments: 12, steps: 1,
      });
      ex.deleteAttribute("normal");
      ex.deleteAttribute("uv");
      const g = toCreasedNormals(ex, Math.PI / 4);
      const P = g.getAttribute("position").array as Float32Array, N = g.getAttribute("normal").array as Float32Array;
      let lo = Infinity, hi = -Infinity;
      for (let i = 2; i < P.length; i += 3) { lo = Math.min(lo, P[i]!); hi = Math.max(hi, P[i]!); }
      // flat tops and bottoms get perfectly flat normals (no smeared shading)
      for (let i = 0; i < P.length; i += 9) {
        const z = [P[i + 2]!, P[i + 5]!, P[i + 8]!];
        const f = z.every((v) => Math.abs(v - hi) < 2e-3) ? 1 : z.every((v) => Math.abs(v - lo) < 2e-3) ? -1 : 0;
        if (f) for (let k = 0; k < 3; k++) { N[i + k * 3] = 0; N[i + k * 3 + 1] = 0; N[i + k * 3 + 2] = f; }
      }
      g.translate(-(c + 0.5), -(r + 0.5), 0);
      out.push({ r, c, position: P, normal: N });
      ex.dispose();
    }
  return out;
}
