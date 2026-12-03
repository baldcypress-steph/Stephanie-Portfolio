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

/** Desktop with a mouse, and motion allowed. Matches the CSS in styles.css that hides the intro elsewhere. */
export const DESKTOP_QUERY = "(min-width: 768px) and (hover: hover) and (pointer: fine)";
export const canPlayIntro = () =>
  typeof window !== "undefined" &&
  window.matchMedia(DESKTOP_QUERY).matches &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
