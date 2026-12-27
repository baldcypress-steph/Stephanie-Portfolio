import { useEffect, useRef, useState } from "react";
import { site, avatarImages } from "@/lib/content";

/**
 * The glossy doll-head avatar on the About page (prototype: docs/doll-head-lab).
 * Floats gently, blinks every few seconds, eyes follow the mouse, soft smile on hover (tap on touch screens).
 * The head is three flat pictures stacked in one spot; the eyes are redrawn on a canvas so they can move.
 */

// Eye positions in the pictures' original 1024 x 1024 pixels (scaled to the real image size at runtime)
const EYES = [
  { cx: 411.5, cy: 432, r: 27, box: { x: 362, y: 404, w: 94, h: 60 }, strip: 372 },
  { cx: 611.5, cy: 432, r: 27, box: { x: 570, y: 404, w: 96, h: 60 }, strip: 650 },
];
const MAX_X = 10;
const MAX_Y = 4;
/** How much of the smile picture shows over the resting face on hover: 1 = the full smile, 0 = none. */
const SMILE_STRENGTH = 0.45;

export function DollHead({ className = "" }: { className?: string }) {
  const headRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [smiling, setSmiling] = useState(false);
  const [blinking, setBlinking] = useState(false);
  // Blink and smile pictures load only after the resting face is in
  const [extrasReady, setExtrasReady] = useState(false);
  const smilingRef = useRef(false);
  smilingRef.current = smiling;
  // True while the head is on screen and the tab is in front (set by the animation effect)
  const activeRef = useRef(false);

  // Blink every few seconds (not while smiling)
  useEffect(() => {
    let timer: number;
    const blink = (double: boolean) => {
      if (smilingRef.current || !activeRef.current) return;
      setBlinking(true);
      window.setTimeout(() => setBlinking(false), 130);
      if (double) window.setTimeout(() => blink(false), 260);
    };
    const schedule = () => {
      timer = window.setTimeout(
        () => {
          blink(Math.random() < 0.2);
          schedule();
        },
        2500 + Math.random() * 3000,
      );
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, []);

  // Eyes that follow the mouse, plus a gentle float
  useEffect(() => {
    const head = headRef.current!;
    const shadow = shadowRef.current!;
    const img = baseRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let lookX = 0,
      lookY = 0,
      gazeX = 0,
      gazeY = 0;
    // Where the eyes were last drawn; Infinity forces the first draw
    let drawnX = Infinity,
      drawnY = Infinity;
    type Eye = (typeof EYES)[number] & { mask: HTMLCanvasElement; layer: HTMLCanvasElement };
    let eyes: Eye[] = [];
    let k = 1;

    const setup = () => {
      k = img.naturalWidth / 1024;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      eyes = EYES.map((e) => {
        const w = Math.round(e.box.w * k),
          h = Math.round(e.box.h * k);
        const mask = document.createElement("canvas");
        mask.width = w;
        mask.height = h;
        const g = mask.getContext("2d")!;
        g.filter = `blur(${3 * k}px)`;
        g.beginPath();
        g.ellipse(w / 2, h / 2 + k, w / 2 - 6 * k, h / 2 - 9 * k, 0, 0, Math.PI * 2);
        g.fill();
        const layer = document.createElement("canvas");
        layer.width = w;
        layer.height = h;
        return { ...e, mask, layer };
      });
    };

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const e of eyes) {
        const x = e.box.x * k,
          y = e.box.y * k,
          w = e.layer.width,
          h = e.layer.height;
        const g = e.layer.getContext("2d")!;
        g.globalCompositeOperation = "source-over";
        g.clearRect(0, 0, w, h);
        // eye-white: a thin column of the real eye-white, stretched across
        g.drawImage(img, e.strip * k, y, 4 * k, h, 0, 0, w, h);
        // iris, moved toward the mouse
        const r = e.r * k;
        const cx = e.cx * k - x + gazeX * MAX_X * k;
        const cy = e.cy * k - y + gazeY * MAX_Y * k;
        g.save();
        g.beginPath();
        g.arc(cx, cy, r + k, 0, Math.PI * 2);
        g.clip();
        g.drawImage(
          img,
          e.cx * k - r - k,
          e.cy * k - r - k,
          2 * r + 2 * k,
          2 * r + 2 * k,
          cx - r - k,
          cy - r - k,
          2 * r + 2 * k,
          2 * r + 2 * k,
        );
        g.restore();
        // keep only the inside of the eye, fading into the real eyelids
        g.globalCompositeOperation = "destination-in";
        g.drawImage(e.mask, 0, 0);
        ctx.drawImage(e.layer, x, y);
      }
    };

    const onMove = (ev: PointerEvent) => {
      const rect = head.getBoundingClientRect();
      const s = rect.width / 1024;
      const dx = ev.clientX - (rect.left + 511 * s);
      const dy = ev.clientY - (rect.top + 432 * s);
      const dist = Math.hypot(dx, dy);
      const reach = Math.min(1, dist / 250);
      lookX = dist ? (dx / dist) * reach : 0;
      lookY = dist ? (dy / dist) * reach : 0;
    };
    const onLeave = () => {
      lookX = 0;
      lookY = 0;
    };

    const start = performance.now();
    const frame = (now: number) => {
      gazeX += (lookX - gazeX) * 0.15;
      gazeY += (lookY - gazeY) * 0.15;
      if (Math.abs(gazeX - drawnX) > 0.005 || Math.abs(gazeY - drawnY) > 0.005) {
        draw();
        drawnX = gazeX;
        drawnY = gazeY;
      }
      if (!reduceMotion) {
        const float = Math.sin((now - start) / 900) * 6;
        head.style.transform = `translateY(${float}px)`;
        const lift = (float + 6) / 12;
        shadow.style.transform = `scale(${1 - lift * 0.12})`;
        shadow.style.opacity = String(1 - lift * 0.3);
      }
      raf = requestAnimationFrame(frame);
    };

    // Only animate while the head is on screen and the tab is in front
    let ready = false;
    let onScreen = true;
    const sync = () => {
      const run = ready && onScreen && document.visibilityState === "visible";
      activeRef.current = run;
      if (run && !raf) raf = requestAnimationFrame(frame);
      if (!run && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const io = new IntersectionObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (entry) onScreen = entry.isIntersecting;
      sync();
    });
    io.observe(head);
    document.addEventListener("visibilitychange", sync);

    let cancelled = false;
    img
      .decode()
      .catch(() => {})
      .then(() => {
        if (cancelled) return;
        setExtrasReady(true);
        setup();
        ready = true;
        sync();
      });
    window.addEventListener("pointermove", onMove);
    document.addEventListener("pointerleave", onLeave);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const { avatar } = site.about;
  const layer = "pointer-events-none absolute inset-0 h-full w-full select-none";

  return (
    <div className={`flex flex-col items-center ${className}`}>
      <div
        aria-hidden="true"
        className="relative z-10 mb-1 rounded-full border border-border bg-white px-4 py-2 type-small font-medium text-foreground shadow-[0_10px_30px_rgba(0,0,0,0.05)] after:absolute after:left-1/2 after:top-full after:-mt-[6px] after:h-3 after:w-3 after:-translate-x-1/2 after:rotate-45 after:border-b after:border-r after:border-border after:bg-white"
      >
        <span className="transition-opacity duration-150">
          {smiling ? avatar.hoverGreeting : avatar.greeting}
        </span>
      </div>
      <div
        ref={headRef}
        role="img"
        aria-label={avatar.alt}
        className="relative aspect-square w-full cursor-pointer will-change-transform [-webkit-tap-highlight-color:transparent]"
        onPointerEnter={(e) => e.pointerType === "mouse" && setSmiling(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setSmiling(false)}
        onClick={(e) => {
          if ((e.nativeEvent as PointerEvent).pointerType !== "mouse") setSmiling((s) => !s);
        }}
      >
        <img ref={baseRef} src={avatarImages.base} alt="" draggable={false} className={layer} />
        <img
          src={extrasReady ? avatarImages.smile : undefined}
          alt=""
          draggable={false}
          className={`${layer} z-[1] transition-opacity duration-[250ms]`}
          style={{ opacity: smiling ? SMILE_STRENGTH : 0 }}
        />
        <canvas ref={canvasRef} className={`${layer} z-[2]`} />
        <img
          src={extrasReady ? avatarImages.blink : undefined}
          alt=""
          draggable={false}
          className={`${layer} z-[3]`}
          style={{ opacity: blinking && !smiling ? 1 : 0 }}
        />
      </div>
      <div
        ref={shadowRef}
        className="-mt-4 h-4 w-[38%] rounded-[50%] bg-[radial-gradient(closest-side,rgba(0,0,0,0.16),transparent)]"
      />
    </div>
  );
}
