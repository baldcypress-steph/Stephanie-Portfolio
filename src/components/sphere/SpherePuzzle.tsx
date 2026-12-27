import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Redo2, Undo2 } from "lucide-react";
import { TextLink } from "@/components/TextLink";
import { Button } from "@/components/ui/button";

const TURNS = [
  { way: "left", label: "Turn left", Icon: Undo2 },
  { way: "right", label: "Turn right", Icon: Redo2 },
  { way: "up", label: "Tip away from you", Icon: ArrowUp },
  { way: "down", label: "Tip towards you", Icon: ArrowDown },
] as const;

const modeClass =
  "min-h-10 rounded-full px-4 type-small font-semibold text-muted-foreground interactive hover:text-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground";
const actionClass = "min-h-11 px-5 py-2";

/** The 3D sphere puzzle. The game (sphereGame.js) loads only in the browser and fills in the text of the data-part elements. */
export function SpherePuzzle() {
  const root = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const stop = new AbortController();
    import("./sphereGame.js")
      .then(({ startSphere }) => {
        if (root.current && !stop.signal.aborted) return startSphere(root.current, stop.signal);
        return undefined;
      })
      .catch((error: unknown) => {
        if (stop.signal.aborted) return;
        console.error(error);
        setFailed(true);
      });
    return () => stop.abort();
  }, []);

  if (failed) {
    return (
      <div className="grid flex-1 place-content-center gap-4 px-5 text-center">
        <h1 className="type-h2 text-foreground">The puzzle couldn't load</h1>
        <p className="max-w-[45ch] type-body text-muted-foreground">
          It needs 3D graphics, which this browser may have turned off. Try reloading, or open it in
          another browser.
        </p>
        <TextLink to="/about" hash="puzzles" showArrow className="justify-self-center type-body">
          Back to the story
        </TextLink>
      </div>
    );
  }

  return (
    <div
      ref={root}
      className="relative min-h-0 flex-1 select-none overflow-hidden [&>canvas]:absolute [&>canvas]:inset-0 [&>canvas]:touch-none"
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 pt-5 sm:flex-row sm:items-start sm:justify-between sm:px-8 sm:pt-8">
        <div>
          <h1 data-part="title" className="type-h3 text-foreground">
            Take the sphere apart
          </h1>
          <p data-part="count" className="mt-1 type-small text-muted-foreground">
            Loading…
          </p>
        </div>
        <div
          data-part="modes"
          role="group"
          aria-label="Difficulty"
          className="pointer-events-auto flex gap-1 self-start rounded-full border border-border bg-card p-1"
        >
          <button type="button" data-mode="easy" aria-pressed="true" className={modeClass}>
            Easy
          </button>
          <button type="button" data-mode="hard" aria-pressed="false" className={modeClass}>
            Hard
          </button>
        </div>
      </div>

      <div
        data-part="keys"
        role="group"
        aria-label="Puzzle pieces. Arrow keys, Page Up and Page Down slide a piece in the sphere. For a piece on the table, arrow keys turn it and Enter puts it in the sphere."
        className="sr-only"
      />

      <div
        data-part="turns"
        role="group"
        aria-label="Turn the piece"
        hidden
        className="absolute left-0 top-0 z-10 flex gap-1.5 [&[hidden]]:hidden"
      >
        {TURNS.map(({ way, label, Icon }) => (
          <button
            key={way}
            type="button"
            data-way={way}
            aria-label={label}
            title={label}
            className="grid h-11 w-11 place-items-center rounded-full border border-border bg-card text-foreground shadow-md interactive hover:border-accent hover:text-accent"
          >
            <Icon className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </button>
        ))}
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 grid justify-items-center gap-3 px-4 pb-5">
        <p
          data-part="say"
          role="status"
          aria-live="polite"
          className="min-h-8 rounded-lg bg-background/90 px-3 py-1 text-center type-small font-semibold text-foreground"
        />
        <div className="pointer-events-auto flex flex-wrap justify-center gap-2">
          <Button
            data-part="hint"
            type="button"
            variant="glass"
            size="pill"
            className={actionClass}
          >
            Hint
          </Button>
          <Button
            data-part="undo"
            type="button"
            variant="glass"
            size="pill"
            className={actionClass}
          >
            Undo
          </Button>
          <Button
            data-part="next"
            type="button"
            variant="glass"
            size="pill"
            className={actionClass}
          >
            Skip to rebuilding
          </Button>
        </div>
      </div>
    </div>
  );
}
