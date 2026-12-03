import { useEffect, useRef, useState } from "react";
import { canPlayIntro, loadPieces, sendIntroSignal, type PieceHandoff } from "./shared";

/**
 * Full-screen puzzle intro on the homepage (desktop with a mouse only; skipped for reduced motion).
 * The overlay is in the server HTML, so the site never flashes before the intro.
 * styles.css hides it on other devices before any script runs.
 */
/** How long the site takes to fade in after the last piece has fallen away. */
const REVEAL_MS = 700;

export function PuzzleIntro() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // "loading" → "ready" (puzzle visible) → "falling" (burst; pieces fall away over the plain backdrop)
  // → "revealing" (all pieces gone; the backdrop fades and the site appears) → "gone"
  const [stage, setStage] = useState<"loading" | "ready" | "falling" | "revealing" | "gone">("loading");
  const disposeRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!canPlayIntro()) { setStage("gone"); return; }
    sendIntroSignal({ kind: "pending" });
    let handoff: PieceHandoff | null = null;
    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    window.scrollTo(0, 0);
    let cancelled = false;

    Promise.all([loadPieces(), import("./introScene")])
      .then(([pieces, { createIntro }]) => {
        if (cancelled || !canvasRef.current) return;
        const intro = createIntro(canvasRef.current, pieces, {
          onBurst: () => setStage("falling"),
          target: () => document.querySelector("[data-puzzle-slot]")?.getBoundingClientRect() ?? null,
          onFlungOut: (h) => { handoff = h; },
          onDone: () => {
            root.style.overflow = prevOverflow;
            setStage("revealing");
            sendIntroSignal({ kind: "drop", handoff, at: performance.now() }); // the placed piece drops in beside the headline
            window.setTimeout(() => setStage("gone"), REVEAL_MS);
          },
        });
        disposeRef.current = intro.dispose;
        setStage("ready");
      })
      .catch(() => { sendIntroSignal({ kind: "seat" }); setStage("gone"); }); // if anything fails, just show the site

    return () => {
      cancelled = true;
      root.style.overflow = prevOverflow;
      disposeRef.current();
    };
  }, []);

  useEffect(() => {
    if (stage === "gone") {
      document.documentElement.style.overflow = "";
      disposeRef.current();
      disposeRef.current = () => {};
    }
  }, [stage]);

  if (stage === "gone") return null;
  const revealing = stage === "revealing";
  const playing = stage === "loading" || stage === "ready";

  return (
    <div
      className="puzzle-intro fixed inset-0 z-[90]"
      style={{ pointerEvents: revealing ? "none" : "auto" }}
      aria-label="Intro: click the floating puzzle piece to complete the puzzle"
    >
      {/* backdrop: the site's background and glows; fades away once every piece has fallen out of view */}
      <div
        className="absolute inset-0 overflow-hidden bg-background transition-opacity ease-out"
        style={{ opacity: revealing ? 0 : 1, transitionDuration: `${REVEAL_MS}ms` }}
        aria-hidden="true"
      >
        {/* kept very faint so the backdrop reads as near-white on any screen size */}
        <div className="absolute left-[-10%] top-[-20%] h-[60vw] w-[60vw] rounded-full pastel-glow-blue opacity-30" />
        <div className="absolute bottom-[-25%] right-[-10%] h-[60vw] w-[60vw] rounded-full pastel-glow-purple opacity-25" />
      </div>
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full transition-opacity duration-700"
        style={{ opacity: stage === "loading" ? 0 : 1 }}
      />
      {playing && (
        <button
          type="button"
          className="btn-secondary type-small absolute right-5 top-5"
          onClick={() => { sendIntroSignal({ kind: "seat" }); setStage("gone"); }}
        >
          Skip intro
        </button>
      )}
    </div>
  );
}
