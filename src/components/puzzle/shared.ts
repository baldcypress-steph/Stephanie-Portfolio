/**
 * Light helpers for the puzzle intro. Kept free of three.js so the
 * homepage doesn't download it until the intro actually plays.
 */
import type { PieceBuffers } from "./geometry";

let piecesPromise: Promise<PieceBuffers[]> | null = null;

/** Piece shapes, built once per page load (in a worker when possible) and used by the intro. */
export function loadPieces(): Promise<PieceBuffers[]> {
  if (!piecesPromise) {
    piecesPromise = new Promise<PieceBuffers[]>((resolve, reject) => {
      try {
        const worker = new Worker(new URL("./pieces.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = (e: MessageEvent<PieceBuffers[]>) => { resolve(e.data); worker.terminate(); };
        worker.onerror = () => { worker.terminate(); import("./geometry").then((m) => resolve(m.buildPieces()), reject); };
        worker.postMessage(null);
      } catch {
        import("./geometry").then((m) => resolve(m.buildPieces()), reject);
      }
    });
  }
  return piecesPromise;
}

/** The intro greets people arriving at the homepage; once they've moved between pages it never plays (see router.tsx). */
let movedBetweenPages = false;
export const markMovedBetweenPages = () => { movedBetweenPages = true; };

/** Desktop with a mouse, motion allowed, and not heading for a section (e.g. /#selected-work). Matches the CSS in styles.css that hides the intro elsewhere. */
export const DESKTOP_QUERY = "(min-width: 768px) and (hover: hover) and (pointer: fine)";
export const canPlayIntro = () =>
  typeof window !== "undefined" &&
  !movedBetweenPages &&
  !window.location.hash &&
  window.matchMedia(DESKTOP_QUERY).matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Handoff from the intro to the piece beside "problem solver".
 * In the burst, the piece the visitor placed is thrown out of the top of the screen; once the site has
 * appeared, it drops back in beside the headline. "seat" puts it straight in place (no intro, or Skip intro).
 */
export type PieceHandoff = { rot: [number, number, number]; dir: number };
export type IntroSignal =
  | { kind: "pending" }
  | { kind: "drop"; handoff: PieceHandoff | null; at: number }
  | { kind: "seat" };

let signal: IntroSignal = { kind: "pending" };
const listeners = new Set<(s: IntroSignal) => void>();
export function sendIntroSignal(s: IntroSignal) {
  signal = s;
  for (const f of listeners) f(s);
}
export function onIntroSignal(f: (s: IntroSignal) => void) {
  listeners.add(f);
  f(signal);
  return () => { listeners.delete(f); };
}
