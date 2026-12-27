// Game logic for taking the sphere apart and rebuilding it. No drawing code here.
import { makeRules, DIRS } from './rules.js';
const ZERO = [0, 0, 0], same = (a, b) => a.every((v, i) => v === b[i]);

export function makeGame(pieces) {
  const R = makeRules(pieces), N = pieces.length, all = pieces.map((_, i) => i);
  const nth = {}, id = {}; pieces.forEach((p, i) => { nth[p.kind] = (nth[p.kind] || 0) + 1; id[p.kind + nth[p.kind]] = i; });
  const ORDER = ['normal1', 'D2', 'D1', 'normal2', 'hemi2', 'hemi1', 'E1', 'E2', 'ND2'].map((k) => id[k]);  // a build order that works
  const WIDE = id.wide1, BOW = [id.ND1, id.slot1];                                                          // the last three pieces
  const twin = all.map((i) => all.find((j) => j !== i && pieces[j].kind === pieces[i].kind) ?? -1);
  const plus = (a, d, n = 1) => a.map((v, i) => v + d[i] * n);

  // directions from which pieces A (all at offset t) can be pushed into place without passing through anything
  function ways(A, t, off, work) {
    if (!work.length) return [null];
    const clash = (o) => A.some((a) => work.some((j) => R.hit(a, o, j, off[j])));
    if (clash(t) || !DIRS.some((d) => clash(plus(t, d)))) return [];      // overlapping, or touching nothing
    return DIRS.filter((d) => { for (let n = 1; n <= 12; n++) if (clash(plus(t, d, n))) return false; return true; });
  }
  function docks(A, S) {
    const ts = [ZERO]; for (const j of S.work) if (!ts.some((t) => same(t, S.off[j]))) ts.push(S.off[j]);
    for (const t of ts) { const w = ways(A, t, S.off, S.work); if (w.length) return w.map((d) => ({ A, t, d })); }
    return [];
  }
  // can the first nine still all go in, given the ones already placed?
  const memo = new Map(), homeOff = all.map(() => ZERO);
  function completable(set) {
    if (set.length === ORDER.length) return true;
    const k = [...set].sort((a, b) => a - b).join(); if (memo.has(k)) return memo.get(k);
    const ok = ORDER.some((p) => !set.includes(p) && ways([p], ZERO, homeOff, set).length && completable([...set, p]));
    memo.set(k, ok); return ok;
  }
  const isHome = (S) => S.work.every((i) => same(S.off[i], S.off[S.work[0]]));
  const solved = (S) => S.work.length === N && isHome(S);
  // first move of the shortest set of slides that reaches a goal
  function wayTo(S, goal) {
    const key = (o) => S.work.map((i) => o[i].join()).join(';'); let layer = [{ off: S.off, first: null }]; const seen = new Set([key(S.off)]);
    while (layer.length && seen.size < 4000) {
      const next = [];
      for (const s of layer) for (const d of DIRS) for (const seed of S.work) {
        const m = R.tryMove(s.off, S.work, seed, d); if (!m || !m.room || m.G.size > S.work.length / 2) continue;
        const off = R.move(s.off, m.G, d); if (off.some((o) => o.some((v) => Math.abs(v) > 3))) continue;
        const k = key(off); if (seen.has(k)) continue; seen.add(k);
        const first = s.first || { type: 'slide', G: m.G, d, out: false }; if (goal({ ...S, off })) return first;
        next.push({ off, first });
      }
      layer = next;
    }
    return null;
  }
  const wayHome = (S) => wayTo(S, isHome);
  const wideFits = (S) => { const k = docks([WIDE], S)[0]; if (!k) return null; const T = place(S, k); return isHome(T) || wayHome(T) ? k : null; };
  function takeOut(S) {
    if (S.work.length === 1) return { type: 'lift', A: [...S.work] };
    let { G, d, out } = R.solveNext(S.off, S.work)[0];
    if (G.size > S.work.length / 2) { G = new Set(S.work.filter((i) => !G.has(i))); d = d.map((x) => -x); }
    return { type: 'slide', G, d, out };
  }
  function buildHint(S) {
    const core = S.work.filter((i) => ORDER.includes(i)), wide = S.work.includes(WIDE), bow = S.work.some((i) => BOW.includes(i));
    if (S.work.length === N) return wayHome(S) || takeOut(S);
    if (!bow && wide && core.length === ORDER.length - 1) {          // the wide-gap bracket can go in before the last of the other nine
      const p = ORDER.find((q) => !core.includes(q));
      for (const i of [p, twin[p]]) if (i >= 0 && !S.work.includes(i) && !BOW.includes(i)) for (const k of docks([i], S)) { const T = place(S, k); if (isHome(T) || wayHome(T)) return { type: 'place', ...k }; }
    }
    if (bow || (wide && core.length < ORDER.length) || !completable(core)) return { ...takeOut(S), wrong: true };
    if (core.length === ORDER.length && !wide) {
      const k = wideFits(S); if (k) return { type: 'place', ...k };
      const h = wayTo(S, wideFits); return h ? { ...h, trick: true } : { ...takeOut(S), wrong: true };
    }
    if (!isHome(S)) return wayHome(S) || { ...takeOut(S), wrong: true };
    if (wide) return S.joined ? { type: 'place', ...docks(BOW, S)[0] } : { type: 'join', A: BOW };
    for (const p of ORDER) if (!core.includes(p)) { const k = docks([p], S); if (k.length && completable([...core, p])) return { type: 'place', ...k[0] }; }
    return { ...takeOut(S), wrong: true };
  }
  // keep the largest lined-up part of the sphere in the middle
  function settle(S) {
    const tally = {}; for (const i of S.work) tally[S.off[i]] = (tally[S.off[i]] || 0) + 1;
    const top = Math.max(0, ...Object.values(tally)); if (!top || tally[ZERO] === top) return S;
    const o = Object.keys(tally).find((k) => tally[k] === top).split(',').map(Number);
    return { ...S, off: S.off.map((v, i) => (S.work.includes(i) ? plus(v, o, -1) : v)) };
  }
  const place = (S, k) => settle({ ...S, work: [...S.work, ...k.A], off: S.off.map((o, i) => (k.A.includes(i) ? k.t : o)) });
  const slide = (S, G, d, n) => settle({ ...S, off: R.move(S.off, G, d, n) });
  const remove = (S, G, keepBow) => settle({ work: S.work.filter((i) => !G.has(i)), off: S.off.map((o, i) => (G.has(i) ? ZERO : o)), joined: keepBow && G.size === 2 && BOW.every((i) => G.has(i)) ? true : S.joined });
  // the piece you grab, plus whatever it has to carry; null when it is held in place
  function pull(S, i, d) { const m = R.tryMove(S.off, S.work, i, d); return m && m.room && m.G.size <= S.work.length / 2 ? m : null; }
  return { R, N, all, twin, BOW, ZERO, wayHome, BASE: ORDER[0], plus, docks, buildHint, takeOut, isHome, solved, place, slide, remove, pull,
    whole: () => ({ work: [...all], off: all.map(() => ZERO), joined: false }), loose: () => ({ work: [], off: all.map(() => ZERO), joined: false }) };
}
