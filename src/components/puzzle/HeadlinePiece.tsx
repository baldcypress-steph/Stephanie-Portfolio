import { useEffect, useRef } from "react";
import { canPlayIntro, loadPieces, onIntroSignal } from "./shared";

/**
 * The puzzle piece at the end of "problem solver" in the homepage headline (decorative).
 * The slot is in the server HTML, so the headline never shifts when the piece appears.
 * After the intro the piece drops in from above; with no intro (phones, reduced motion) or after
 * Skip intro, it is simply there.
 */
export function HeadlinePiece() {
  const slotRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let dispose = () => {};
    let off = () => {};
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const intro = canPlayIntro();

    Promise.all([loadPieces(), import("./headlineScene")])
      .then(([pieces, { createHeadlinePiece }]) => {
        if (cancelled || !slotRef.current || !canvasRef.current) return;
        const hp = createHeadlinePiece(canvasRef.current, slotRef.current, pieces, still);
        if (!hp) return;
        dispose = hp.dispose;
        if (!intro) { hp.seat(); return; }
        off = onIntroSignal((s) => {
          if (s.kind === "seat") hp.seat();
          // if the drop was signalled a while ago (slow load), just place it
          if (s.kind === "drop") (performance.now() - s.at < 2500 ? hp.drop(s.handoff) : hp.seat());
        });
      })
      .catch(() => {}); // the headline reads fine without it

    return () => { cancelled = true; off(); dispose(); };
  }, []);

  return (
    <span
      ref={slotRef}
      data-puzzle-slot=""
      aria-hidden="true"
      className="relative ml-[0.1em] inline-block h-[0.86em] w-[1.05em] align-[-0.06em]"
    >
      <canvas ref={canvasRef} className="pointer-events-none absolute" />
    </span>
  );
}
