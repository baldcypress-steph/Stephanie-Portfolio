import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { aboutSphere } from "@/lib/content";

/**
 * The sphere beside the puzzle story. Starts as a still render; a live 3D copy fades in over it and leans
 * towards the cursor, opening slightly on hover. With reduced motion, or without 3D graphics, the still stays.
 */
export function AboutSphere({ alt }: { alt: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stop = new AbortController();
    // The 3D code loads only when the section is close to the screen
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        near.disconnect();
        import("./liveSphere.js")
          .then(({ startAboutSphere }) =>
            stop.signal.aborted
              ? undefined
              : startAboutSphere(el, stop.signal, () => setLive(true)),
          )
          .catch(() => undefined); // the still picture is already there
      },
      { rootMargin: "400px" },
    );
    near.observe(el);
    return () => {
      stop.abort();
      near.disconnect();
    };
  }, []);

  return (
    <div className="relative aspect-square w-64 shrink-0 sm:w-80">
      <div
        aria-hidden="true"
        className="absolute inset-x-[12%] bottom-[1%] h-[20%]"
        style={{
          background:
            "radial-gradient(closest-side, rgb(69 64 120 / 0.34), rgb(69 64 120 / 0.12) 55%, transparent)",
        }}
      />
      <img
        src={aboutSphere}
        alt={alt}
        width={800}
        height={800}
        loading="lazy"
        className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${live ? "opacity-0" : ""}`}
      />
      <div
        ref={box}
        className={`absolute inset-0 transition-opacity duration-500 ${live ? "" : "opacity-0"}`}
      />
      {/* The button beside it is the real link; this only makes the sphere clickable too */}
      <Link
        to="/puzzle"
        tabIndex={-1}
        aria-hidden="true"
        className="absolute inset-[9%] rounded-full"
      />
    </div>
  );
}
