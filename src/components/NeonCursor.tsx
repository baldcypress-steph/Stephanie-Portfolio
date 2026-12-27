"use client";

import { useEffect, useRef, useState } from "react";
import "./NeonCursor.css";

/**
 * The glowing cursor: a white dot on the pointer, a soft trail and a purple glow that
 * follow it on springs. Only on devices with a real mouse or trackpad (never on touch).
 *
 * Moves the three dots directly (no React re-render per mouse move), and the animation
 * loop only runs while the trail or glow is still catching up.
 */

// Same feel as the original motion springs
const TRAIL = { stiffness: 200, damping: 20, mass: 0.5 };
const GLOW = { stiffness: 150, damping: 30, mass: 0.8 };

const MOUSE_QUERY = "(hover: hover) and (pointer: fine)";

type Spring = { x: number; y: number; vx: number; vy: number };

function step(s: Spring, tx: number, ty: number, p: typeof TRAIL, dt: number) {
  const ax = (-p.stiffness * (s.x - tx) - p.damping * s.vx) / p.mass;
  const ay = (-p.stiffness * (s.y - ty) - p.damping * s.vy) / p.mass;
  s.vx += ax * dt;
  s.vy += ay * dt;
  s.x += s.vx * dt;
  s.y += s.vy * dt;
}

function settled(s: Spring, tx: number, ty: number) {
  return (
    Math.abs(s.x - tx) < 0.1 &&
    Math.abs(s.y - ty) < 0.1 &&
    Math.abs(s.vx) < 0.1 &&
    Math.abs(s.vy) < 0.1
  );
}

const NeonCursor = () => {
  const [hasMouse, setHasMouse] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLDivElement>(null);
  const glowRef = useRef<HTMLDivElement>(null);

  // Only show it where there is a real mouse; follow changes (e.g. a tablet with a trackpad)
  useEffect(() => {
    const mq = window.matchMedia(MOUSE_QUERY);
    const update = () => setHasMouse(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!hasMouse) return;
    const container = containerRef.current!;
    const main = mainRef.current!;
    const trailEl = trailRef.current!;
    const glowEl = glowRef.current!;

    let tx = 0,
      ty = 0;
    let started = false;
    const trail: Spring = { x: 0, y: 0, vx: 0, vy: 0 };
    const glow: Spring = { x: 0, y: 0, vx: 0, vy: 0 };
    let raf = 0;
    let last = 0;

    const place = (el: HTMLElement, x: number, y: number) => {
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

    const frame = (now: number) => {
      // Small fixed steps keep the springs stable even after a slow frame
      let dt = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      while (dt > 0) {
        const h = Math.min(dt, 1 / 120);
        step(trail, tx, ty, TRAIL, h);
        step(glow, tx, ty, GLOW, h);
        dt -= h;
      }
      place(trailEl, trail.x, trail.y);
      place(glowEl, glow.x, glow.y);
      raf = settled(trail, tx, ty) && settled(glow, tx, ty) ? 0 : requestAnimationFrame(frame);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return; // ignore touch and pen on touchscreen laptops
      tx = e.clientX;
      ty = e.clientY;
      if (!started) {
        // First move: start everything on the pointer, like the original
        started = true;
        Object.assign(trail, { x: tx, y: ty, vx: 0, vy: 0 });
        Object.assign(glow, { x: tx, y: ty, vx: 0, vy: 0 });
        place(trailEl, tx, ty);
        place(glowEl, tx, ty);
      }
      place(main, tx, ty);
      container.style.opacity = "1";
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const onLeave = () => {
      container.style.opacity = "0";
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("mouseleave", onLeave);
    };
  }, [hasMouse]);

  if (!hasMouse) return null;

  return (
    <div
      ref={containerRef}
      className="neon-cursor-container"
      style={{ opacity: 0 }}
      aria-hidden="true"
    >
      <div ref={mainRef} className="cursor-main" />
      <div ref={trailRef} className="cursor-trail" />
      <div ref={glowRef} className="cursor-glow" />
    </div>
  );
};

export default NeonCursor;
