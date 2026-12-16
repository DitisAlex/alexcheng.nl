import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * Gift box shown between the lockscreen and the Wrapped stories.
 *
 *   <GiftReveal onReveal={() => mountStories()} onDone={() => removeOverlay()} />
 *
 * Idle: the box bobs and glows, "Tik om uit te pakken".
 * Tap (or Enter / Space, or after AUTO_OPEN_MS): the box wiggles, the lid flies
 * off, light rays and hearts / petals burst out, then the overlay zooms and
 * fades so the stories underneath appear. onReveal fires when the stories
 * should mount (under the still-visible overlay), onDone when it can unmount.
 */

const WIGGLE_MS = 520;
const REVEAL_AT = 1350;
const DONE_AT = 2250;
const AUTO_OPEN_MS = 9000;
const PARTICLES = ["💗", "🌸", "✨", "🌹", "💕", "🌷", "💖", "✨"];

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = (e) => setReduced(e.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

export default function GiftReveal({ onReveal, onDone }) {
  const [phase, setPhase] = useState("idle"); // idle | wiggle | open | fade
  const reduced = usePrefersReducedMotion();
  const timers = useRef([]);
  const started = useRef(false);
  const cb = useRef({ onReveal, onDone });
  cb.current = { onReveal, onDone };

  // Fixed pseudo-random burst so it looks the same on every render.
  const particles = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i) => {
        const angle = (i / 26) * Math.PI * 2 + ((i * 37) % 10) / 20;
        const dist = 30 + ((i * 53) % 28); // in vmin
        return {
          char: PARTICLES[i % PARTICLES.length],
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 14,
          rot: ((i * 71) % 120) - 60,
          size: 18 + ((i * 29) % 16),
          delay: (i % 6) * 35,
        };
      }),
    []
  );

  const open = useCallback(() => {
    if (started.current) return;
    started.current = true;
    const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
    if (reduced) {
      cb.current.onReveal?.();
      setPhase("fade");
      later(() => cb.current.onDone?.(), 400);
      return;
    }
    setPhase("wiggle");
    later(() => setPhase("open"), WIGGLE_MS);
    later(() => cb.current.onReveal?.(), REVEAL_AT);
    later(() => setPhase("fade"), REVEAL_AT + 50);
    later(() => cb.current.onDone?.(), DONE_AT);
  }, [reduced]);

  useEffect(() => {
    const auto = setTimeout(open, AUTO_OPEN_MS);
    const key = (e) => {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      clearTimeout(auto);
      window.removeEventListener("keydown", key);
      timers.current.forEach(clearTimeout);
    };
  }, [open]);

  return (
    <div
      className={`gr-root gr-${phase}`}
      role="button"
      tabIndex={0}
      aria-label="Tik om je cadeau uit te pakken"
      onClick={open}
    >
      <div className="gr-glow" />
      <div className="gr-edge" aria-hidden="true" />
      <div className="gr-stars" aria-hidden="true">
        {Array.from({ length: 14 }, (_, i) => (
          <span
            key={i}
            style={{
              left: `${(i * 67) % 100}%`,
              top: `${(i * 41) % 100}%`,
              animationDelay: `${(i * 330) % 2400}ms`,
            }}
          />
        ))}
      </div>

      <div className="gr-stage">
        <div className="gr-rays" aria-hidden="true" />
        <div className="gr-burst" aria-hidden="true">
          {particles.map((p, i) => (
            <span
              key={i}
              style={{
                "--x": `${p.x}vmin`,
                "--y": `${p.y}vmin`,
                "--r": `${p.rot}deg`,
                fontSize: `${p.size}px`,
                animationDelay: `${p.delay}ms`,
              }}
            >
              {p.char}
            </span>
          ))}
        </div>

        <div className="gr-gift" aria-hidden="true">
          <div className="gr-lid">
            <div className="gr-bow">
              <span className="gr-loop gr-loop-l" />
              <span className="gr-loop gr-loop-r" />
              <span className="gr-knot" />
            </div>
            <span className="gr-ribbon-v" />
          </div>
          <div className="gr-box">
            <span className="gr-ribbon-v" />
            <span className="gr-light" />
          </div>
          <div className="gr-shadow" />
        </div>
      </div>

      <div className="gr-text">
        <p className="gr-title">Er is een cadeautje voor je</p>
        <p className="gr-hint">Tik om uit te pakken</p>
        <p className="gr-sound">🔊 Zet je geluid aan</p>
      </div>

      <style jsx>{`
        .gr-root {
          position: fixed;
          left: 0;
          right: 0;
          top: -140px;
          bottom: -140px;
          z-index: 1050;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 7vh;
          overflow: hidden;
          cursor: pointer;
          color: #fff;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, "Helvetica Neue", Arial,
            sans-serif;
          -webkit-tap-highlight-color: transparent;
          user-select: none;
          -webkit-user-select: none;
          outline: none;
          background: radial-gradient(120% 80% at 50% 45%, #7a1640 0%, #3a0a22 55%, #1c0512 100%);
          transition: opacity 850ms ease, transform 900ms cubic-bezier(0.5, 0, 0.75, 0);
        }
        /* Fades the edges into the solid colour Safari paints under its bars. */
        .gr-edge {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(
            to bottom,
            #1c0512 0,
            #1c0512 140px,
            rgba(0, 0, 0, 0) calc(140px + 56px),
            rgba(0, 0, 0, 0) calc(100% - 140px - 56px),
            #1c0512 calc(100% - 140px),
            #1c0512 100%
          );
        }
        .gr-fade {
          opacity: 0;
          transform: scale(1.35);
          pointer-events: none;
        }

        .gr-glow {
          position: absolute;
          left: 50%;
          top: 42%;
          width: 90vmin;
          height: 90vmin;
          transform: translate(-50%, -50%);
          border-radius: 50%;
          background: radial-gradient(circle, rgba(255, 125, 170, 0.45) 0%, rgba(255, 125, 170, 0) 65%);
          animation: gr-breathe 3.2s ease-in-out infinite;
        }
        .gr-stars span {
          position: absolute;
          width: 3px;
          height: 3px;
          border-radius: 50%;
          background: #ffd9e6;
          opacity: 0;
          animation: gr-twinkle 2.4s ease-in-out infinite;
        }

        .gr-stage {
          position: relative;
          width: min(52vmin, 230px);
          height: min(52vmin, 230px);
          display: flex;
          align-items: flex-end;
          justify-content: center;
        }

        /* ---------- the gift ---------- */
        .gr-gift {
          position: relative;
          width: 100%;
          height: 100%;
          animation: gr-bob 2.6s ease-in-out infinite;
        }
        .gr-wiggle .gr-gift {
          animation: gr-wiggle ${WIGGLE_MS}ms ease-in-out both;
        }
        .gr-open .gr-gift,
        .gr-fade .gr-gift {
          animation: none;
        }
        .gr-box {
          position: absolute;
          left: 6%;
          right: 6%;
          bottom: 6%;
          height: 58%;
          border-radius: 8px 8px 12px 12px;
          background: linear-gradient(180deg, #ff6f9c 0%, #e0245e 100%);
          box-shadow: inset 0 -14px 24px rgba(120, 0, 40, 0.35), 0 18px 40px rgba(0, 0, 0, 0.35);
          overflow: hidden;
        }
        .gr-ribbon-v {
          position: absolute;
          top: 0;
          bottom: 0;
          left: 50%;
          width: 16%;
          transform: translateX(-50%);
          background: linear-gradient(90deg, #f7c96b, #ffe7a8 50%, #f2b94e);
        }
        .gr-light {
          position: absolute;
          left: 0;
          right: 0;
          top: -40%;
          height: 80%;
          background: radial-gradient(ellipse at 50% 0%, rgba(255, 246, 214, 0.95), rgba(255, 246, 214, 0) 70%);
          opacity: 0;
          transition: opacity 400ms ease;
        }
        .gr-open .gr-light,
        .gr-fade .gr-light {
          opacity: 1;
        }
        .gr-lid {
          position: absolute;
          left: 0;
          right: 0;
          bottom: 61%;
          height: 17%;
          border-radius: 8px;
          background: linear-gradient(180deg, #ff86ad 0%, #f03a70 100%);
          box-shadow: 0 6px 14px rgba(90, 0, 30, 0.35);
          transform-origin: 20% 100%;
          z-index: 2;
        }
        .gr-open .gr-lid,
        .gr-fade .gr-lid {
          animation: gr-lid-off 900ms cubic-bezier(0.3, 0.6, 0.4, 1) forwards;
        }
        .gr-bow {
          position: absolute;
          left: 50%;
          bottom: 92%;
          width: 60%;
          height: 70%;
          transform: translateX(-50%);
        }
        .gr-loop {
          position: absolute;
          bottom: 0;
          width: 46%;
          height: 100%;
          border: 7px solid #ffd77f;
          border-radius: 50% 50% 50% 50% / 60% 60% 40% 40%;
          background: rgba(255, 215, 127, 0.18);
        }
        .gr-loop-l {
          left: 2%;
          transform: rotate(-28deg);
          transform-origin: 100% 100%;
        }
        .gr-loop-r {
          right: 2%;
          transform: rotate(28deg);
          transform-origin: 0% 100%;
        }
        .gr-knot {
          position: absolute;
          left: 50%;
          bottom: -10%;
          width: 18%;
          height: 34%;
          transform: translateX(-50%);
          border-radius: 6px;
          background: #f2b94e;
        }
        .gr-shadow {
          position: absolute;
          left: 14%;
          right: 14%;
          bottom: 0;
          height: 7%;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.35);
          filter: blur(6px);
        }

        /* ---------- the burst ---------- */
        .gr-rays {
          position: absolute;
          left: 50%;
          top: 52%;
          width: 150vmax;
          height: 150vmax;
          transform: translate(-50%, -50%) scale(0);
          border-radius: 50%;
          background: repeating-conic-gradient(
            from 0deg,
            rgba(255, 236, 200, 0.28) 0deg 7deg,
            rgba(255, 236, 200, 0) 7deg 22deg
          );
          -webkit-mask-image: radial-gradient(circle, #000 0%, rgba(0, 0, 0, 0) 60%);
          mask-image: radial-gradient(circle, #000 0%, rgba(0, 0, 0, 0) 60%);
          opacity: 0;
        }
        .gr-open .gr-rays,
        .gr-fade .gr-rays {
          animation: gr-rays 1800ms ease-out forwards;
        }
        .gr-burst {
          position: absolute;
          left: 50%;
          top: 52%;
          width: 0;
          height: 0;
          z-index: 3;
        }
        .gr-burst span {
          position: absolute;
          left: 0;
          top: 0;
          line-height: 1;
          opacity: 0;
          transform: translate(-50%, -50%) scale(0.2);
        }
        .gr-open .gr-burst span,
        .gr-fade .gr-burst span {
          animation: gr-pop 1500ms cubic-bezier(0.15, 0.8, 0.3, 1) forwards;
        }

        /* ---------- text ---------- */
        .gr-text {
          text-align: center;
          transition: opacity 300ms ease, transform 300ms ease;
        }
        .gr-wiggle .gr-text,
        .gr-open .gr-text,
        .gr-fade .gr-text {
          opacity: 0;
          transform: translateY(8px);
        }
        .gr-title {
          margin: 0;
          font-size: clamp(22px, 6.4vw, 30px);
          font-weight: 800;
          letter-spacing: -0.01em;
        }
        .gr-hint {
          margin: 10px 0 0;
          font-size: clamp(14px, 4vw, 17px);
          font-weight: 600;
          opacity: 0.75;
          animation: gr-pulse 1.8s ease-in-out infinite;
        }

        .gr-sound {
          display: inline-block;
          margin: 18px 0 0;
          padding: 7px 14px;
          border-radius: 999px;
          font-size: clamp(13px, 3.6vw, 15px);
          font-weight: 700;
          background: rgba(255, 255, 255, 0.14);
        }

        @keyframes gr-bob {
          0%,
          100% {
            transform: translateY(0) rotate(0deg);
          }
          50% {
            transform: translateY(-8px) rotate(-1deg);
          }
        }
        @keyframes gr-wiggle {
          0% {
            transform: scale(1) rotate(0);
          }
          20% {
            transform: scale(1.04, 0.96) rotate(-6deg);
          }
          40% {
            transform: scale(0.97, 1.04) rotate(6deg);
          }
          60% {
            transform: scale(1.03, 0.97) rotate(-4deg);
          }
          80% {
            transform: scale(0.98, 1.03) rotate(2deg);
          }
          100% {
            transform: scale(1) rotate(0);
          }
        }
        @keyframes gr-lid-off {
          0% {
            transform: translate(0, 0) rotate(0);
          }
          35% {
            transform: translate(-4%, -70%) rotate(-12deg);
          }
          100% {
            transform: translate(-75%, -320%) rotate(-48deg);
            opacity: 0;
          }
        }
        @keyframes gr-rays {
          0% {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0) rotate(0deg);
          }
          30% {
            opacity: 1;
          }
          100% {
            opacity: 0.85;
            transform: translate(-50%, -50%) scale(1) rotate(40deg);
          }
        }
        @keyframes gr-pop {
          0% {
            opacity: 0;
            transform: translate(-50%, -50%) scale(0.2) rotate(0);
          }
          15% {
            opacity: 1;
          }
          75% {
            opacity: 1;
          }
          100% {
            opacity: 0;
            transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) scale(1.15) rotate(var(--r));
          }
        }
        @keyframes gr-breathe {
          0%,
          100% {
            opacity: 0.75;
            transform: translate(-50%, -50%) scale(0.95);
          }
          50% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(1.05);
          }
        }
        @keyframes gr-twinkle {
          0%,
          100% {
            opacity: 0;
          }
          50% {
            opacity: 0.9;
          }
        }
        @keyframes gr-pulse {
          0%,
          100% {
            opacity: 0.55;
          }
          50% {
            opacity: 0.95;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .gr-root *,
          .gr-root {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  );
}
