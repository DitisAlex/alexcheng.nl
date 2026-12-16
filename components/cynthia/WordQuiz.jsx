import React, { useEffect, useRef, useState } from "react";

/*
 * Second lock after the passcode: a number-to-letter word puzzle (1 = A, 2 = B, ...).
 *
 *   <WordQuiz numbers={[...]} onSubmit={async (word) => boolean} onDone={() => void} />
 *
 * The word itself is never in this file or the page: it is the second half of the
 * decryption key. onSubmit resolves true when the word opened the data.
 * true  -> tiles turn gold, short pause, overlay fades, then onDone().
 * false -> tiles shake, input clears. After 2 misses the full A-Z table appears.
 */

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const SHAKE_MS = 560;
const SOLVED_MS = 1100;
const FADE_MS = 500;

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function WordQuiz({ numbers = [], onSubmit, onDone }) {
  const n = numbers.length;
  const [value, setValue] = useState("");
  const [status, setStatus] = useState("idle"); // idle | busy | wrong | solved | fading
  const [misses, setMisses] = useState(0);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(null);
  const timers = useRef([]);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    const t = timers.current;
    return () => {
      alive.current = false;
      t.forEach(clearTimeout);
    };
  }, []);
  // Focus straight away so she can type without tapping first. On phones the page
  // already opened the keyboard during the last passcode tap (see pages/cynthia).
  useEffect(() => {
    const id = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 50);
    return () => clearTimeout(id);
  }, []);
  const later = (fn, ms) => timers.current.push(setTimeout(() => alive.current && fn(), ms));

  const check = async (word) => {
    setStatus("busy");
    inputRef.current?.blur();
    let ok = false;
    try {
      ok = Boolean(await onSubmit?.(word));
    } catch {
      ok = false;
    }
    if (!alive.current) return;
    const quick = reducedMotion();
    if (ok) {
      setStatus("solved");
      later(() => setStatus("fading"), quick ? 300 : SOLVED_MS);
      later(() => onDone?.(), (quick ? 300 : SOLVED_MS) + FADE_MS);
    } else {
      setStatus("wrong");
      setMisses((m) => m + 1);
      try {
        navigator.vibrate?.(200);
      } catch {
        /* ignore */
      }
      later(() => {
        setValue("");
        setStatus("idle");
      }, quick ? 300 : SHAKE_MS);
    }
  };

  const onChange = (e) => {
    if (status !== "idle") return;
    const next = e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, n);
    setValue(next);
    if (next.length === n) check(next);
  };

  const locked = status !== "idle";
  const message =
    status === "solved" || status === "fading"
      ? "Goed zo! 💗"
      : status === "wrong"
      ? "Bijna! Probeer het nog eens"
      : status === "busy"
      ? "Even checken…"
      : focused || value
      ? "Typ het woord"
      : "Tik op de vakjes om te typen";

  return (
    <div className={`wq-root ${status === "fading" ? "wq-fade" : ""}`} role="dialog" aria-label="Woordraadsel">
      <div className="wq-glow" aria-hidden="true" />
      <div className="wq-edge" aria-hidden="true" />
      <div className="wq-inner">
        <span className="wq-pill">Nog één slotje 🔐</span>
        <h1 className="wq-title">Raad het woord</h1>
        <p className="wq-sub">Elk cijfer is een letter</p>
        <p className="wq-key" aria-label="Hint: 1 is A, 2 is B, 3 is C, enzovoort">
          1 = A · 2 = B · 3 = C · …
        </p>

        <label className={`wq-tiles ${status === "wrong" ? "wq-shake" : ""} ${status === "busy" ? "wq-busy" : ""}`}>
          {numbers.map((num, i) => {
            const ch = value[i] || "";
            const active = !locked && focused && i === value.length;
            const won = status === "solved" || status === "fading";
            return (
              <span key={i} className="wq-tile" style={{ "--d": `${i * 70}ms` }}>
                <span className="wq-num">{num}</span>
                <span className={`wq-box ${ch ? "wq-filled" : ""} ${active ? "wq-active" : ""} ${won ? "wq-won" : ""}`}>
                  {ch}
                </span>
              </span>
            );
          })}
          <input
            ref={inputRef}
            className="wq-input"
            type="text"
            inputMode="text"
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            maxLength={n}
            value={value}
            onChange={onChange}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            disabled={locked}
            aria-label={`Woord van ${n} letters`}
          />
        </label>

        <p className="wq-msg" aria-live="polite">
          {message}
        </p>

        {misses >= 2 && status !== "solved" && status !== "fading" ? (
          <div className="wq-table" aria-label="Alle letters">
            {LETTERS.split("").map((l, i) => (
              <span key={l}>
                <b>{i + 1}</b>
                {l}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      <style jsx>{`
        .wq-root {
          --bleed: 140px;
          position: fixed;
          left: 0;
          right: 0;
          top: calc(-1 * var(--bleed));
          bottom: calc(-1 * var(--bleed));
          z-index: 1060;
          overflow: hidden;
          color: #fff;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, "Helvetica Neue", Arial,
            sans-serif;
          -webkit-tap-highlight-color: transparent;
          background: radial-gradient(120% 80% at 50% 35%, #7a1640 0%, #3a0a22 55%, #1c0512 100%);
          transition: opacity ${FADE_MS}ms ease;
        }
        .wq-fade {
          opacity: 0;
          pointer-events: none;
        }
        .wq-glow {
          position: absolute;
          left: 50%;
          top: 34%;
          width: 90vmin;
          height: 90vmin;
          transform: translate(-50%, -50%);
          border-radius: 50%;
          background: radial-gradient(circle, rgba(255, 125, 170, 0.35) 0%, rgba(255, 125, 170, 0) 65%);
          pointer-events: none;
        }
        /* Fades the screen's edges into the solid colour Safari paints under
           its status bar and toolbar (same colour as html/body on this screen). */
        .wq-edge {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(
            to bottom,
            #1c0512 0,
            #1c0512 var(--bleed),
            rgba(0, 0, 0, 0) calc(var(--bleed) + 56px),
            rgba(0, 0, 0, 0) calc(100% - var(--bleed) - 56px),
            #1c0512 calc(100% - var(--bleed)),
            #1c0512 100%
          );
        }
        .wq-inner {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          padding: calc(var(--bleed) + max(13vh, calc(env(safe-area-inset-top) + 72px))) 16px 24px;
          animation: wq-in 600ms ease both;
        }
        .wq-pill {
          font-size: 13px;
          font-weight: 700;
          padding: 6px 12px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
        }
        .wq-title {
          margin: 18px 0 0;
          font-size: clamp(30px, 9vw, 40px);
          font-weight: 900;
          letter-spacing: -0.02em;
          line-height: 1.05;
        }
        .wq-sub {
          margin: 8px 0 0;
          font-size: 16px;
          opacity: 0.85;
        }
        .wq-key {
          margin: 14px 0 0;
          font-size: 15px;
          font-weight: 700;
          padding: 8px 14px;
          border-radius: 12px;
          background: rgba(255, 200, 220, 0.14);
          color: #ffd9e6;
        }
        .wq-tiles {
          position: relative;
          display: flex;
          gap: clamp(4px, 1.6vw, 8px);
          margin-top: 34px;
          cursor: text;
        }
        .wq-tile {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
        }
        .wq-num {
          font-size: clamp(15px, 4.4vw, 18px);
          font-weight: 800;
          color: #ffb3cc;
          font-variant-numeric: tabular-nums;
        }
        .wq-box {
          width: clamp(34px, 9.6vw, 44px);
          height: clamp(44px, 12.4vw, 54px);
          display: flex;
          align-items: center;
          justify-content: center;
          border-radius: 10px;
          font-size: clamp(22px, 6.4vw, 28px);
          font-weight: 900;
          background: rgba(255, 255, 255, 0.1);
          border: 2px solid rgba(255, 255, 255, 0.22);
          transition: background 200ms, border-color 200ms, transform 200ms;
        }
        .wq-filled {
          background: rgba(255, 255, 255, 0.2);
          border-color: rgba(255, 255, 255, 0.5);
        }
        .wq-active {
          border-color: #ff8fb3;
          box-shadow: 0 0 0 3px rgba(255, 143, 179, 0.3);
        }
        .wq-won {
          background: #ffcf5a;
          border-color: #ffcf5a;
          color: #5a1230;
          animation: wq-pop 420ms cubic-bezier(0.3, 1.6, 0.5, 1) both;
          animation-delay: var(--d);
        }
        .wq-busy .wq-box {
          animation: wq-pulse 900ms ease-in-out infinite;
        }
        .wq-shake {
          animation: wq-shake ${SHAKE_MS}ms ease;
        }
        .wq-input {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          opacity: 0;
          font-size: 16px; /* >= 16px stops iOS zooming in on focus */
          color: transparent;
          caret-color: transparent;
          background: transparent;
          border: 0;
          outline: none;
        }
        .wq-msg {
          margin: 22px 0 0;
          min-height: 22px;
          font-size: 16px;
          font-weight: 600;
          opacity: 0.9;
        }
        .wq-table {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          gap: 4px 10px;
          margin-top: 18px;
          padding: 12px 14px;
          border-radius: 14px;
          background: rgba(0, 0, 0, 0.22);
          font-size: 13px;
          animation: wq-in 400ms ease both;
        }
        .wq-table span {
          display: flex;
          gap: 4px;
          justify-content: center;
          font-weight: 700;
        }
        .wq-table b {
          color: #ffb3cc;
          font-weight: 800;
          min-width: 16px;
          text-align: right;
        }
        @keyframes wq-in {
          from {
            opacity: 0;
            transform: translateY(14px);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes wq-pop {
          0% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.18) translateY(-4px);
          }
          100% {
            transform: scale(1);
          }
        }
        @keyframes wq-pulse {
          50% {
            opacity: 0.55;
          }
        }
        @keyframes wq-shake {
          0%,
          100% {
            transform: translateX(0);
          }
          15%,
          55% {
            transform: translateX(-12px);
          }
          35%,
          75% {
            transform: translateX(12px);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .wq-inner,
          .wq-won,
          .wq-shake,
          .wq-busy .wq-box,
          .wq-table {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}
