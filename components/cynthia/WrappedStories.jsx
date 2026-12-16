import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getTheme } from "./wrapped/theme";
import { useReducedMotion } from "./wrapped/motion";
import { SLIDE_RENDERERS, SlideView, slideDuration } from "./wrapped/Slides";

const HOLD_MS = 220; // press longer than this = pause, not a tap
const SWIPE_PX = 45;
const TRANSITION_MS = 800;
const RESTART_LABEL = "Nog een keer \u21ba";

// Name of the person whose messages go on the right in chat slides:
// data.me if given, otherwise the name after the dash in the outro signature.
function findMe(data, slides) {
  if (data && typeof data.me === "string" && data.me) return data.me;
  const outro = slides.find((s) => s.type === "outro" && s.signature);
  if (!outro) return null;
  const parts = String(outro.signature).split(/[\u2014\u2013-]/);
  return parts.length > 1 ? parts[parts.length - 1].trim() || null : null;
}

/**
 * Spotify-Wrapped-style stories slideshow.
 * <WrappedStories data={{ version, title, slides: [...] }} />
 */
export default function WrappedStories({ data, onSlide }) {
  const slides = useMemo(
    () => ((data && Array.isArray(data.slides) && data.slides) || []).filter((s) => s && SLIDE_RENDERERS[s.type]),
    [data]
  );
  const count = slides.length;
  const me = useMemo(() => findMe(data, slides), [data, slides]);

  // Stack of mounted slides: normally one; two while a transition runs
  // (the old one stays mounted underneath so it doesn't re-animate).
  const [layers, setLayers] = useState([{ id: 0, index: 0, enter: null, origin: null }]);
  const [held, setHeld] = useState(false);
  const reduced = useReducedMotion();
  const reducedRef = useRef(false);
  reducedRef.current = reduced;

  const top = layers[layers.length - 1];
  const index = Math.min(top.index, Math.max(0, count - 1));

  const pausedRef = useRef(false);
  const fillRefs = useRef([]);
  const frameRef = useRef(null);
  const pointer = useRef(null);
  const holdTimer = useRef(null);
  const idRef = useRef(0);
  const indexRef = useRef(0);
  indexRef.current = index;
  const onSlideRef = useRef(onSlide);
  onSlideRef.current = onSlide;
  useEffect(() => {
    onSlideRef.current?.(index, count);
  }, [index, count]);

  const go = useCallback(
    (target, origin) => {
      if (!count) return;
      const clamped = Math.max(0, Math.min(count - 1, target));
      const from = indexRef.current;
      indexRef.current = clamped;
      const forward = clamped > from;
      const enter = reducedRef.current
        ? null
        : forward
        ? getTheme(slides[clamped].theme).enter || "circle"
        : "back";
      idRef.current += 1;
      const layer = { id: idRef.current, index: clamped, enter, origin: origin || null };
      setLayers((ls) => (enter ? [ls[ls.length - 1], layer] : [layer]));
    },
    [count, slides]
  );
  const next = useCallback(
    (origin) => {
      if (indexRef.current < count - 1) go(indexRef.current + 1, origin);
    },
    [count, go]
  );
  const prev = useCallback((origin) => go(indexRef.current - 1, origin), [go]);
  const restart = useCallback(() => go(0, { x: "50%", y: "90%" }), [go]);

  // Drop the old layer once the new one has fully covered it.
  const onEntered = useCallback((id) => {
    setLayers((ls) => (ls.length > 1 && ls[ls.length - 1].id === id ? [ls[ls.length - 1]] : ls));
  }, []);
  useEffect(() => {
    if (layers.length < 2) return undefined;
    const id = layers[layers.length - 1].id;
    const t = setTimeout(() => onEntered(id), TRANSITION_MS + 400); // fallback if animationend is missed
    return () => clearTimeout(t);
  }, [layers, onEntered]);

  // Lock page scroll while the stories are open.
  useEffect(() => {
    const { body, documentElement } = document;
    const prevBody = body.style.overflow;
    const prevHtml = documentElement.style.overflow;
    body.style.overflow = "hidden";
    documentElement.style.overflow = "hidden";
    return () => {
      body.style.overflow = prevBody;
      documentElement.style.overflow = prevHtml;
    };
  }, []);

  // Progress bars + auto-advance. Driven by rAF and written straight to the DOM
  // (no re-render per frame, independent of CSS animation settings).
  const topId = top.id;
  useEffect(() => {
    if (!count) return undefined;
    fillRefs.current.forEach((el, i) => {
      if (el) el.style.transform = `scaleX(${i < index ? 1 : 0})`;
    });
    const duration = slideDuration(slides[index]);
    const isLast = index === count - 1;
    let elapsed = 0;
    let last = null;
    let raf;
    const tick = (ts) => {
      if (last === null) last = ts;
      const dt = Math.min(100, ts - last);
      last = ts;
      if (!pausedRef.current && !document.hidden) elapsed += dt;
      const p = Math.min(1, elapsed / duration);
      const el = fillRefs.current[index];
      if (el) el.style.transform = `scaleX(${p})`;
      if (p >= 1) {
        if (!isLast) next();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [index, topId, count, slides, next]);

  // Keyboard: left = previous, right / space = next.
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "Spacebar") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev]);

  const setPaused = (v) => {
    pausedRef.current = v;
    setHeld(v);
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    pointer.current = { x: e.clientX, y: e.clientY };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (err) {
      /* ignore */
    }
    clearTimeout(holdTimer.current);
    holdTimer.current = setTimeout(() => setPaused(true), HOLD_MS);
  };

  const endPointer = (e, cancelled) => {
    clearTimeout(holdTimer.current);
    const start = pointer.current;
    pointer.current = null;
    const wasHeld = pausedRef.current;
    setPaused(false);
    if (!start || cancelled) return;
    const rect = frameRef.current ? frameRef.current.getBoundingClientRect() : null;
    if (!rect) return;
    const origin = {
      x: `${Math.round(((e.clientX - rect.left) / rect.width) * 100)}%`,
      y: `${Math.round(((e.clientY - rect.top) / rect.height) * 100)}%`,
    };
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) next({ x: "100%", y: "50%" });
      else prev({ x: "0%", y: "50%" });
      return;
    }
    if (wasHeld || Math.abs(dx) > 12 || Math.abs(dy) > 12) return;
    if (e.clientX - rect.left < rect.width / 3) prev(origin);
    else next(origin);
  };

  if (!count) return null;

  const theme = getTheme(slides[index].theme);

  return (
    <div className="ws-root" lang="nl" style={{ "--ws-bg": theme.bg, "--ws-a": theme.blobA, "--ws-b": theme.blobB }}>
      <div className="ws-backdrop" aria-hidden="true" />

      <button type="button" aria-label="Vorige" className="ws-side-btn" onClick={() => prev()} disabled={index === 0}>
        ‹
      </button>

      <div
        ref={frameRef}
        className="ws-frame"
        style={{ color: theme.fg }}
        onPointerDown={onPointerDown}
        onPointerUp={(e) => endPointer(e, false)}
        onPointerCancel={(e) => endPointer(e, true)}
        onContextMenu={(e) => e.preventDefault()}
        role="region"
        aria-roledescription="stories"
        aria-label={data && data.title ? data.title : undefined}
      >
        {layers.map((layer, i) => {
          const s = slides[Math.min(layer.index, count - 1)];
          const isTop = i === layers.length - 1;
          return (
            <SlideView
              key={layer.id}
              id={layer.id}
              slide={s}
              theme={getTheme(s.theme)}
              variant={layer.index}
              reduced={reduced}
              onRestart={restart}
              restartLabel={RESTART_LABEL}
              me={me}
              enter={isTop ? layer.enter : null}
              exiting={!isTop}
              origin={layer.origin}
              onEntered={onEntered}
            />
          );
        })}

        <div className={`ws-progress ${held ? "ws-progress-held" : ""}`} aria-hidden="true">
          {slides.map((s, i) => (
            <div key={i} className="ws-track" style={{ background: `${theme.fg}40` }}>
              <div
                ref={(el) => {
                  fillRefs.current[i] = el;
                }}
                className="ws-fill"
                style={{ background: theme.fg }}
              />
            </div>
          ))}
        </div>

        <div className="sr-only" aria-live="polite">
          {`${index + 1} / ${count}`}
        </div>
      </div>

      <button
        type="button"
        aria-label="Volgende"
        className="ws-side-btn"
        onClick={() => next()}
        disabled={index === count - 1}
      >
        ›
      </button>

      <style jsx global>{`
        .ws-root {
          position: fixed;
          inset: 0;
          z-index: 1000;
          height: 100vh;
          height: 100dvh;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 28px;
          overflow: hidden;
          font-family: system-ui, -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", Roboto,
            "Helvetica Neue", Arial, sans-serif;
          -webkit-font-smoothing: antialiased;
          background: #0b0b10;
        }
        .ws-backdrop {
          position: absolute;
          inset: -10%;
          background: radial-gradient(40% 50% at 25% 30%, var(--ws-a), transparent 70%),
            radial-gradient(45% 55% at 75% 70%, var(--ws-b), transparent 70%), var(--ws-bg);
          filter: blur(60px) brightness(0.55) saturate(1.2);
          transition: background 0.6s ease;
        }
        .ws-frame {
          position: relative;
          width: 100%;
          height: 100%;
          overflow: hidden;
          container-type: size;
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
          -webkit-touch-callout: none;
          -webkit-tap-highlight-color: transparent;
          cursor: pointer;
          background: #0b0b10;
          isolation: isolate;
        }
        .ws-side-btn {
          display: none;
        }
        @media (min-width: 640px) and (min-height: 560px) {
          .ws-frame {
            width: min(430px, calc((100dvh - 48px) * 0.49));
            height: min(calc(100dvh - 48px), 880px);
            border-radius: 40px;
            box-shadow: 0 40px 100px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.08);
          }
          .ws-side-btn {
            position: relative;
            display: flex;
            align-items: center;
            justify-content: center;
            width: 48px;
            height: 48px;
            border-radius: 9999px;
            background: rgba(255, 255, 255, 0.16);
            color: #fff;
            font-size: 32px;
            line-height: 1;
            padding-bottom: 4px;
            transition: background 0.2s, opacity 0.2s;
          }
          .ws-side-btn,
          .ws-side-btn:hover {
            color: #fff;
            text-transform: none;
            box-shadow: none;
          }
          .ws-side-btn:hover {
            background: rgba(255, 255, 255, 0.3);
          }
          .ws-side-btn:disabled {
            opacity: 0;
            pointer-events: none;
          }
        }
        .ws-layer {
          overflow: hidden;
        }
        .ws-content {
          padding: max(54px, calc(env(safe-area-inset-top) + 44px)) 7cqw
            max(26px, calc(env(safe-area-inset-bottom) + 18px));
        }
        .ws-progress {
          position: absolute;
          top: max(12px, env(safe-area-inset-top));
          left: 10px;
          right: 10px;
          z-index: 20;
          display: flex;
          gap: 4px;
          transition: opacity 0.25s ease;
        }
        .ws-progress-held {
          opacity: 0.25;
        }
        .ws-track {
          position: relative;
          flex: 1;
          height: 3px;
          border-radius: 9999px;
          overflow: hidden;
        }
        .ws-fill {
          position: absolute;
          inset: 0;
          border-radius: 9999px;
          transform-origin: left center;
          transform: scaleX(0);
          will-change: transform;
        }
        .ws-break {
          overflow-wrap: break-word;
        }
        .ws-script {
          font-family: "Snell Roundhand", "Segoe Script", "Brush Script MT", "Apple Chancery", cursive;
          font-weight: 700;
          line-height: 1.15;
        }
        .ws-mask {
          display: inline-block;
          overflow: hidden;
          vertical-align: bottom;
          padding: 0.04em 0.06em 0.14em;
          margin: -0.04em -0.06em -0.14em;
        }
        .ws-word,
        .ws-word-soft {
          display: inline-block;
        }

        /* ---------- slide-to-slide transitions ---------- */
        .ws-enter {
          animation-duration: 0.8s;
          animation-timing-function: cubic-bezier(0.7, 0, 0.2, 1);
          animation-fill-mode: both;
          will-change: clip-path;
        }
        .ws-enter-circle {
          animation-name: ws-clip-circle;
        }
        .ws-enter-back {
          animation-name: ws-clip-circle;
          animation-duration: 0.6s;
        }
        .ws-enter-iris {
          animation-name: ws-clip-iris;
        }
        .ws-enter-moon {
          animation-name: ws-clip-moon;
          animation-duration: 0.95s;
        }
        .ws-enter-diag {
          animation-name: ws-clip-diag;
        }
        .ws-enter-slash {
          animation-name: ws-clip-slash;
          animation-duration: 0.6s;
          animation-timing-function: cubic-bezier(0.85, 0, 0.15, 1);
        }
        .ws-enter-up {
          animation-name: ws-clip-up;
        }
        .ws-exit {
          animation: ws-exit 0.8s cubic-bezier(0.7, 0, 0.2, 1) both;
        }
        .ws-zoom-through {
          position: absolute;
          left: var(--ox);
          top: var(--oy);
          width: 30cqw;
          height: 30cqw;
          margin: -15cqw 0 0 -15cqw;
          border-radius: 50%;
          border: 2.5cqw solid;
          z-index: 5;
          pointer-events: none;
          opacity: 0;
          animation: ws-zoom-through 1s cubic-bezier(0.3, 0, 0.2, 1) 0.1s both;
        }
        @keyframes ws-clip-circle {
          from {
            clip-path: circle(0% at var(--ox) var(--oy));
          }
          to {
            clip-path: circle(150% at var(--ox) var(--oy));
          }
        }
        @keyframes ws-clip-iris {
          from {
            clip-path: circle(0% at 50% 100%);
            transform: scale(1.12);
          }
          to {
            clip-path: circle(150% at 50% 100%);
            transform: none;
          }
        }
        @keyframes ws-clip-moon {
          from {
            clip-path: ellipse(0% 0% at 88% 10%);
          }
          to {
            clip-path: ellipse(160% 160% at 88% 10%);
          }
        }
        @keyframes ws-clip-diag {
          from {
            clip-path: polygon(100% 0, 200% 0, 200% 100%, 150% 100%);
          }
          to {
            clip-path: polygon(-50% 0, 200% 0, 200% 100%, 0% 100%);
          }
        }
        @keyframes ws-clip-slash {
          from {
            clip-path: polygon(150% 0, 200% 0, 200% 100%, 100% 100%);
          }
          to {
            clip-path: polygon(0% 0, 200% 0, 200% 100%, -50% 100%);
          }
        }
        @keyframes ws-clip-up {
          from {
            clip-path: inset(100% 0 0 0 round 50% 50% 0 0);
            transform: translateY(8%);
          }
          to {
            clip-path: inset(0 0 0 0 round 0);
            transform: none;
          }
        }
        @keyframes ws-exit {
          to {
            transform: scale(0.9);
            opacity: 0.55;
          }
        }
        @keyframes ws-zoom-through {
          0% {
            opacity: 0.6;
            transform: scale(0);
          }
          100% {
            opacity: 0;
            transform: scale(7);
          }
        }

        /* ---------- entry animations ---------- */
        .ws-a {
          animation-duration: 0.7s;
          animation-fill-mode: both;
          animation-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);
        }
        .ws-fade-in {
          animation-name: ws-fade-in;
        }
        .ws-fade-up {
          animation-name: ws-fade-up;
        }
        .ws-slide-in {
          animation-name: ws-slide-in;
        }
        .ws-kicker {
          animation-name: ws-kicker;
          animation-duration: 0.6s;
        }
        .ws-word {
          animation-name: ws-word;
          animation-duration: 0.75s;
          animation-timing-function: cubic-bezier(0.2, 0.9, 0.25, 1);
        }
        .ws-word-soft {
          animation-name: ws-word-soft;
          animation-duration: 0.6s;
        }
        .ws-pop {
          animation-name: ws-pop;
          animation-duration: 0.8s;
        }
        .ws-zoom-in {
          animation-name: ws-zoom-in;
          animation-duration: 0.9s;
        }
        .ws-land {
          animation-name: ws-land;
          animation-duration: 0.55s;
          animation-fill-mode: none;
          transform-origin: left 70%;
        }
        .ws-spin-in {
          animation-name: ws-spin-in;
          animation-duration: 0.8s;
        }
        .ws-bubble {
          animation-name: ws-bubble;
          animation-duration: 0.5s;
          transform-origin: 0% 100%;
        }
        .ws-grow-x {
          animation-name: ws-grow-x;
          transform-origin: left center;
        }
        .ws-grow-x-r {
          animation-name: ws-grow-x;
          transform-origin: right center;
        }
        .ws-race {
          animation-name: ws-grow-x;
          animation-timing-function: cubic-bezier(0.45, 0, 0.55, 1);
          transform-origin: left center;
        }
        .ws-win {
          animation-name: ws-win;
          animation-duration: 0.6s;
          animation-fill-mode: none;
        }
        .ws-glow {
          opacity: 0;
          animation-name: ws-glow-in, ws-glow-pulse;
          animation-duration: 0.6s, 1.8s;
          animation-iteration-count: 1, infinite;
          animation-fill-mode: forwards, none;
          animation-timing-function: ease-out, ease-in-out;
        }
        .ws-bar-reveal {
          animation-name: ws-bar-reveal;
          animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
        }
        .ws-bar-reveal-hop {
          animation-name: ws-bar-reveal, ws-bar-hop;
          animation-fill-mode: both, none;
          animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1), ease-in-out;
        }
        .ws-rise {
          animation-name: ws-rise;
          transform-origin: center bottom;
        }
        .ws-rise-bounce {
          animation-name: ws-rise, ws-bounce-y;
          animation-fill-mode: both, none;
          transform-origin: center bottom;
        }
        .ws-card {
          animation-name: ws-card;
          animation-duration: 0.9s;
        }
        .ws-tile {
          animation-name: ws-tile;
          animation-duration: 0.6s;
        }
        .ws-burst {
          opacity: 0;
          animation: ws-burst 1.8s cubic-bezier(0.1, 0.7, 0.3, 1) both;
        }
        .ws-rise-up {
          opacity: 0;
          bottom: -40px;
          animation: ws-rise-up 8s linear infinite;
        }

        /* ---------- ambient background motion ---------- */
        .ws-shape-in {
          animation: ws-shape-in 1.1s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        .ws-drift-a {
          animation: ws-drift-a 14s ease-in-out infinite;
        }
        .ws-drift-b {
          animation: ws-drift-b 17s ease-in-out infinite;
        }
        .ws-drift-c {
          animation: ws-drift-c 7s ease-in-out infinite;
        }
        .ws-drift-spin {
          animation: ws-spin 22s linear infinite;
        }
        .ws-slash-in {
          animation: ws-slash-in 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        .ws-slash-in-left {
          animation: ws-slash-in-left 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
        }
        .ws-ripple {
          opacity: 0;
          animation: ws-ripple 4.8s ease-out infinite;
        }
        .ws-float-small {
          animation: ws-float-small 6s ease-in-out infinite;
        }
        .ws-twinkle {
          animation: ws-twinkle 3s ease-in-out infinite;
        }
        .ws-shooting {
          width: 90px;
          height: 2px;
          border-radius: 2px;
          opacity: 0;
          animation: ws-shooting 7s ease-in 1.5s infinite;
        }
        .ws-typing {
          animation: ws-typing 0.9s ease-in-out infinite;
        }
        .ws-heartbeat {
          animation: ws-heartbeat 1.4s ease-in-out infinite;
        }
        .ws-nudge {
          animation: ws-nudge 1.2s ease-in-out infinite;
        }

        @keyframes ws-fade-in {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        @keyframes ws-fade-up {
          from {
            opacity: 0;
            transform: translateY(18px);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-slide-in {
          from {
            opacity: 0;
            transform: translateX(-30px) scale(0.96);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-kicker {
          from {
            clip-path: inset(0 100% 0 0 round 999px);
          }
          to {
            clip-path: inset(0 0 0 0 round 0);
          }
        }
        @keyframes ws-word {
          from {
            transform: translateY(115%) rotate(4deg);
          }
          to {
            transform: none;
          }
        }
        @keyframes ws-word-soft {
          from {
            opacity: 0;
            transform: translateY(60%);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-pop {
          0% {
            opacity: 0;
            transform: scale(0.6);
          }
          60% {
            opacity: 1;
            transform: scale(1.06);
          }
          100% {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-zoom-in {
          0% {
            opacity: 0;
            transform: scale(0.35) translateY(20%);
          }
          100% {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-land {
          0% {
            transform: none;
          }
          40% {
            transform: scale(1.1);
          }
          70% {
            transform: scale(0.98);
          }
          100% {
            transform: none;
          }
        }
        @keyframes ws-spin-in {
          from {
            opacity: 0;
            transform: rotate(-200deg) scale(0);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-bubble {
          0% {
            opacity: 0;
            transform: scale(0.4) translateY(20px);
          }
          70% {
            opacity: 1;
            transform: scale(1.03);
          }
          100% {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-grow-x {
          from {
            transform: scaleX(0);
          }
          to {
            transform: scaleX(1);
          }
        }
        @keyframes ws-win {
          0% {
            transform: none;
          }
          45% {
            transform: scale(1.14) rotate(-2deg);
          }
          100% {
            transform: none;
          }
        }
        @keyframes ws-glow-in {
          from {
            opacity: 0;
          }
          to {
            opacity: 0.7;
          }
        }
        @keyframes ws-glow-pulse {
          0%,
          100% {
            opacity: 0.7;
          }
          50% {
            opacity: 0.3;
          }
        }
        @keyframes ws-bar-reveal {
          from {
            clip-path: inset(100% -40px 0 -40px);
          }
          to {
            clip-path: inset(-80px -40px 0 -40px);
          }
        }
        @keyframes ws-bar-hop {
          0%,
          100% {
            transform: translateY(0);
          }
          35% {
            transform: translateY(-10px);
          }
          65% {
            transform: translateY(2px);
          }
        }
        @keyframes ws-rise {
          from {
            transform: scaleY(0);
          }
          to {
            transform: scaleY(1);
          }
        }
        @keyframes ws-bounce-y {
          0% {
            transform: none;
          }
          30% {
            transform: scaleY(1.1);
          }
          55% {
            transform: scaleY(0.96);
          }
          75% {
            transform: scaleY(1.03);
          }
          100% {
            transform: none;
          }
        }
        @keyframes ws-card {
          0% {
            opacity: 0;
            transform: translateY(40px) scale(0.86) rotate(-5deg);
          }
          70% {
            opacity: 1;
            transform: translateY(-4px) scale(1.01) rotate(0.5deg);
          }
          100% {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-tile {
          0% {
            opacity: 0;
            transform: scale(0.5);
          }
          70% {
            opacity: 1;
            transform: scale(1.05);
          }
          100% {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-burst {
          0% {
            opacity: 0;
            transform: translate(0, 0) scale(0.2);
          }
          8% {
            opacity: 1;
          }
          70% {
            opacity: 1;
          }
          100% {
            opacity: 0;
            transform: translate(var(--dx), var(--dy)) rotate(var(--r)) scale(1);
          }
        }
        @keyframes ws-rise-up {
          0% {
            opacity: 0;
            transform: translateY(0) scale(0.6);
          }
          15% {
            opacity: 0.55;
          }
          85% {
            opacity: 0.4;
          }
          100% {
            opacity: 0;
            transform: translateY(-105cqh) scale(1.1) rotate(15deg);
          }
        }
        @keyframes ws-shape-in {
          from {
            opacity: 0;
            transform: scale(0.2) rotate(-35deg);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-drift-a {
          0%,
          100% {
            transform: translate(0, 0) rotate(0deg) scale(1);
          }
          33% {
            transform: translate(-6%, 5%) rotate(14deg) scale(1.08);
          }
          66% {
            transform: translate(4%, -4%) rotate(-8deg) scale(0.95);
          }
        }
        @keyframes ws-drift-b {
          0%,
          100% {
            transform: translate(0, 0) rotate(0deg) scale(1);
          }
          50% {
            transform: translate(8%, -6%) rotate(-18deg) scale(1.12);
          }
        }
        @keyframes ws-drift-c {
          0%,
          100% {
            transform: translate(0, 0) scale(1);
          }
          50% {
            transform: translate(-10%, 14%) scale(1.15);
          }
        }
        @keyframes ws-spin {
          to {
            transform: rotate(360deg);
          }
        }
        @keyframes ws-slash-in {
          from {
            transform: translateX(80%);
          }
          to {
            transform: none;
          }
        }
        @keyframes ws-slash-in-left {
          from {
            transform: translateX(-90%);
          }
          to {
            transform: none;
          }
        }
        @keyframes ws-ripple {
          0% {
            opacity: 0.7;
            transform: scale(0.25);
          }
          100% {
            opacity: 0;
            transform: scale(1.4);
          }
        }
        @keyframes ws-float-small {
          0%,
          100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(-14px);
          }
        }
        @keyframes ws-twinkle {
          0%,
          100% {
            opacity: 0.25;
          }
          50% {
            opacity: 1;
          }
        }
        @keyframes ws-shooting {
          0% {
            opacity: 0;
            transform: rotate(20deg) translateX(0);
          }
          4% {
            opacity: 0.9;
          }
          12% {
            opacity: 0;
            transform: rotate(20deg) translateX(140cqw);
          }
          100% {
            opacity: 0;
            transform: rotate(20deg) translateX(140cqw);
          }
        }
        @keyframes ws-typing {
          0%,
          60%,
          100% {
            transform: translateY(0);
          }
          30% {
            transform: translateY(-5px);
          }
        }
        @keyframes ws-heartbeat {
          0%,
          100% {
            transform: scale(1);
          }
          15% {
            transform: scale(1.14);
          }
          30% {
            transform: scale(1);
          }
          45% {
            transform: scale(1.1);
          }
        }
        @keyframes ws-nudge {
          0%,
          100% {
            transform: translateX(0);
          }
          50% {
            transform: translateX(6px);
          }
        }

        /* ---------- eclipse slide ---------- */
        .ws-center {
          inset: 0;
          margin: auto;
        }
        .ws-ecl-sky {
          opacity: 0.35;
          animation: ws-ecl-skydim 1.4s ease-in-out 2.6s both;
        }
        .ws-ecl-sunglow {
          opacity: 0.12;
          transform: scale(0.85);
          animation: ws-ecl-sunglow 4s ease-in-out both;
        }
        .ws-ecl-sun {
          animation: ws-ecl-sunin 1s cubic-bezier(0.2, 0.8, 0.2, 1) 0.1s both;
        }
        .ws-ecl-moon {
          animation: ws-ecl-moon 2.9s cubic-bezier(0.4, 0, 0.2, 1) 0.6s both;
        }
        .ws-ecl-corona {
          animation: ws-ecl-corona 1.8s ease-out 3.4s both;
        }
        .ws-ecl-rays {
          animation: ws-spin 70s linear infinite;
        }
        .ws-ecl-diamond {
          opacity: 0;
          animation: ws-ecl-diamond 1.3s ease-out 3.25s both;
        }
        .ws-ecl-flash {
          opacity: 0;
          animation: ws-ecl-flash 1s ease-out 3.35s both;
        }
        .ws-enter-eclipse {
          animation-name: ws-clip-eclipse;
          animation-duration: 1s;
        }
        @keyframes ws-clip-eclipse {
          from {
            clip-path: circle(0% at 50% 28%);
          }
          to {
            clip-path: circle(150% at 50% 28%);
          }
        }
        @keyframes ws-ecl-skydim {
          from {
            opacity: 1;
          }
          to {
            opacity: 0.35;
          }
        }
        @keyframes ws-ecl-sunglow {
          0% {
            opacity: 0;
            transform: scale(0.6);
          }
          18% {
            opacity: 1;
            transform: scale(1);
          }
          62% {
            opacity: 1;
            transform: scale(1);
          }
          100% {
            opacity: 0.12;
            transform: scale(0.85);
          }
        }
        @keyframes ws-ecl-sunin {
          from {
            opacity: 0;
            transform: scale(0.6);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-ecl-moon {
          from {
            transform: translate(-128%, 14%);
          }
          to {
            transform: none;
          }
        }
        @keyframes ws-ecl-corona {
          from {
            opacity: 0;
            transform: scale(0.8);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes ws-ecl-diamond {
          0% {
            opacity: 0;
            transform: scale(0.2);
          }
          20% {
            opacity: 1;
            transform: scale(1.25);
          }
          45% {
            opacity: 0.9;
            transform: scale(1);
          }
          100% {
            opacity: 0;
            transform: scale(0.7);
          }
        }
        @keyframes ws-ecl-flash {
          0% {
            opacity: 0;
          }
          18% {
            opacity: 0.3;
          }
          100% {
            opacity: 0;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .ws-a,
          .ws-enter,
          .ws-exit,
          .ws-shape-in,
          .ws-drift-a,
          .ws-drift-b,
          .ws-drift-c,
          .ws-drift-spin,
          .ws-slash-in,
          .ws-slash-in-left,
          .ws-float-small,
          .ws-twinkle,
          .ws-typing,
          .ws-heartbeat,
          .ws-nudge,
          .ws-ecl-sky,
          .ws-ecl-sunglow,
          .ws-ecl-sun,
          .ws-ecl-moon,
          .ws-ecl-corona,
          .ws-ecl-rays {
            animation: none !important;
          }
          .ws-ecl-diamond,
          .ws-ecl-flash {
            display: none;
          }
          .ws-glow {
            animation: none !important;
            opacity: 0.6;
          }
          .ws-zoom-through,
          .ws-ripple,
          .ws-shooting,
          .ws-burst,
          .ws-rise-up {
            display: none;
          }
          .ws-frame,
          .ws-backdrop {
            transition: none;
          }
        }
      `}</style>
    </div>
  );
}
