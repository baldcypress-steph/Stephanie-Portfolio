// Movement rules for the sphere puzzle. 1 unit = half a block. No drawing code here.
export const DIRS = [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
const K = (x, y, z) => x * 4096 + y * 64 + z;
const add = (a, d, n = 1) => [a[0] + d[0] * n, a[1] + d[1] * n, a[2] + d[2] * n];

export function makeRules(pieces) {
  const list = pieces.map((p) => p.cells.map((c) => K(...c)));
  const sets = list.map((l) => new Set(l));
  const memo = new Map();
  // would piece i, sitting at offset a, overlap piece j at offset b?
  function hit(i, a, j, b) {
    const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
    if (Math.abs(x) > 11 || Math.abs(y) > 11 || Math.abs(z) > 11) return false;
    const k = ((i * 12 + j) * 32 + x + 16) * 1024 + (y + 16) * 32 + z + 16;
    let v = memo.get(k);
    if (v === undefined) { const r = K(x, y, z); v = list[i].some((c) => sets[j].has(c + r)); memo.set(k, v); }
    return v;
  }
  // everything that has to come along when piece `seed` moves one step in direction d
  function group(off, ids, seed, d) {
    const G = new Set([seed]), todo = [seed];
    while (todo.length) {
      const i = todo.pop(), to = add(off[i], d);
      for (const j of ids) if (!G.has(j) && hit(i, to, j, off[j])) { G.add(j); todo.push(j); }
    }
    return G;
  }
  // how many steps group G can go before it bumps into the rest (12 = all the way out)
  function room(off, ids, G, d) {
    for (let n = 1; n <= 12; n++)
      for (const i of G) for (const j of ids) if (!G.has(j) && hit(i, add(off[i], d, n), j, off[j])) return n - 1;
    return 12;
  }
  function move(off, G, d, n = 1) { return off.map((o, i) => (G.has(i) ? add(o, d, n) : o)); }
  // null when the piece is stuck in that direction
  function tryMove(off, ids, seed, d) {
    const G = group(off, ids, seed, d);
    if (G.size === ids.length) return null;
    return { G, d, room: room(off, ids, G, d) };
  }
  // the shortest way to free something from here; returns a list of {G, d, out}
  function solveNext(off, ids) {
    const norm = (o) => ids.map((i) => K(o[i][0] - o[ids[0]][0], o[i][1] - o[ids[0]][1], o[i][2] - o[ids[0]][2])).join();
    let layer = [{ off, path: null }]; const seen = new Set([norm(off)]);
    while (layer.length) {
      const next = [];
      for (const s of layer) for (const d of DIRS) {
        const done = new Set();
        for (const seed of ids) {
          const m = tryMove(s.off, ids, seed, d); if (!m) continue;
          const key = [...m.G].sort((a, b) => a - b).join(); if (done.has(key)) continue; done.add(key);
          const step = { G: m.G, d, out: m.room === 12, seed, prev: s.path };
          if (step.out) { const p = []; for (let q = step; q; q = q.prev) p.unshift(q); return p; }
          const t = move(s.off, m.G, d), n = norm(t);
          if (!seen.has(n)) { seen.add(n); next.push({ off: t, path: step }); }
        }
      }
      layer = next;
    }
    return null;
  }
  return { hit, group, room, move, tryMove, solveNext };
}
