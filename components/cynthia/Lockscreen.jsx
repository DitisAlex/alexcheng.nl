import React, { useCallback, useEffect, useRef, useState } from "react";

/*
 * iPhone-style (iOS 17/18) passcode lock screen.
 *
 *   <Lockscreen length={6} onSubmit={async (code) => boolean} onUnlocked={() => void} />
 *
 * - onSubmit is called once `length` digits are entered. While its promise is
 *   pending the dots pulse and all input is ignored.
 * - false (or a thrown error) -> dots shake, phone vibrates, code is cleared.
 * - true -> padlock opens, the screen slides up + fades (~600ms), then onUnlocked().
 */

const KEYS = [
  { digit: "1", letters: "" },
  { digit: "2", letters: "ABC" },
  { digit: "3", letters: "DEF" },
  { digit: "4", letters: "GHI" },
  { digit: "5", letters: "JKL" },
  { digit: "6", letters: "MNO" },
  { digit: "7", letters: "PQRS" },
  { digit: "8", letters: "TUV" },
  { digit: "9", letters: "WXYZ" },
  { digit: "0", letters: "" },
];

const SHAKE_MS = 520;
const UNLOCK_MS = 650;

function prefersReducedMotion() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useClock() {
  // Only render time after mount (avoids SSR hydration mismatch).
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 5000);
    return () => clearInterval(id);
  }, []);
  if (!now) return { time: "", date: "" };
  const time = new Intl.DateTimeFormat("nl-NL", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(now);
  const date = new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
  return { time, date };
}

function LockIcon({ open }) {
  return (
    <svg
      className={`ls-lock ${open ? "ls-lock-open" : ""}`}
      width="20"
      height="26"
      viewBox="0 0 24 30"
      fill="none"
      aria-hidden="true"
    >
      <path
        className="ls-shackle"
        d="M6.5 14V9.5a5.5 5.5 0 0 1 11 0V14"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <rect x="3" y="13" width="18" height="15" rx="3.2" fill="currentColor" />
    </svg>
  );
}

export default function Lockscreen({ length = 6, onSubmit, onUnlocked }) {
  const [code, setCode] = useState("");
  // idle | busy | wrong | unlocking
  const [status, setStatus] = useState("idle");
  const [pressed, setPressed] = useState(null);

  const codeRef = useRef("");
  const statusRef = useRef("idle");
  const mountedRef = useRef(true);
  const timers = useRef([]);
  const onSubmitRef = useRef(onSubmit);
  const onUnlockedRef = useRef(onUnlocked);
  onSubmitRef.current = onSubmit;
  onUnlockedRef.current = onUnlocked;

  const { time, date } = useClock();

  useEffect(() => {
    mountedRef.current = true;
    const pending = timers.current;
    return () => {
      mountedRef.current = false;
      pending.forEach(clearTimeout);
    };
  }, []);

  const later = (fn, ms) => {
    const id = setTimeout(() => {
      if (mountedRef.current) fn();
    }, ms);
    timers.current.push(id);
  };

  const updateCode = (next) => {
    codeRef.current = next;
    setCode(next);
  };
  const updateStatus = (next) => {
    statusRef.current = next;
    setStatus(next);
  };

  const flash = (key) => {
    setPressed(key);
    later(() => setPressed((p) => (p === key ? null : p)), 140);
  };

  const submit = useCallback(async (full) => {
    updateStatus("busy");
    let ok = false;
    try {
      ok = Boolean(await onSubmitRef.current?.(full));
    } catch (e) {
      ok = false;
    }
    if (!mountedRef.current) return;
    const reduced = prefersReducedMotion();
    if (ok) {
      updateStatus("unlocking");
      later(() => onUnlockedRef.current?.(), reduced ? 250 : UNLOCK_MS);
    } else {
      updateStatus("wrong");
      try {
        navigator.vibrate?.(200);
      } catch (e) {
        /* ignore */
      }
      later(() => {
        updateCode("");
        updateStatus("idle");
      }, reduced ? 300 : SHAKE_MS);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pressDigit = useCallback(
    (digit) => {
      if (statusRef.current !== "idle") return;
      const cur = codeRef.current;
      if (cur.length >= length) return;
      const next = cur + digit;
      updateCode(next);
      if (next.length === length) submit(next);
    },
    [length, submit]
  );

  const pressDelete = useCallback(() => {
    if (statusRef.current !== "idle") return;
    updateCode(codeRef.current.slice(0, -1));
  }, []);

  // Physical keyboard: 0-9 type, Backspace deletes.
  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        flash(e.key);
        pressDigit(e.key);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        pressDelete();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pressDigit, pressDelete]);

  const filled = code.length;
  const locked = status !== "idle";
  const unlocking = status === "unlocking";

  const renderKey = ({ digit, letters }) => (
    <button
      key={digit}
      type="button"
      className={`ls-key ${pressed === digit ? "ls-key-pressed" : ""}`}
      aria-label={letters ? `${digit} ${letters}` : digit}
      disabled={locked}
      onPointerDown={() => setPressed(digit)}
      onPointerUp={() => setPressed((p) => (p === digit ? null : p))}
      onPointerLeave={() => setPressed((p) => (p === digit ? null : p))}
      onPointerCancel={() => setPressed((p) => (p === digit ? null : p))}
      onClick={(e) => {
        // Mouse/touch clicks shouldn't leave a focus ring behind.
        if (e.detail > 0) e.currentTarget.blur();
        pressDigit(digit);
      }}
    >
      <span className="ls-digit">{digit}</span>
      {letters ? <span className="ls-letters">{letters}</span> : null}
    </button>
  );

  return (
    <div
      className={`ls-root ${unlocking ? "ls-unlocking" : ""}`}
      role="dialog"
      aria-modal="true"
      aria-label="Vergrendelscherm"
    >
      {/* Wallpaper */}
      <div className="ls-wallpaper" aria-hidden="true">
        <div className="ls-blob ls-blob-1" />
        <div className="ls-blob ls-blob-2" />
        <div className="ls-blob ls-blob-3" />
        <div className="ls-blob ls-blob-4" />
      </div>
      {/* Frosted passcode overlay */}
      <div className="ls-frost" aria-hidden="true" />
      <div className="ls-edge" aria-hidden="true" />

      <div className="ls-content">
        <div className="ls-clock" aria-hidden={!time}>
          <div className="ls-date">{date}</div>
          <div className="ls-time">{time}</div>
        </div>

        <div className="ls-head">
          <LockIcon open={unlocking} />
          <h1 className="ls-title">Voer toegangscode in</h1>
        </div>

        <div
          className={`ls-dots ${status === "wrong" ? "ls-shake" : ""} ${
            status === "busy" ? "ls-busy" : ""
          }`}
          aria-hidden="true"
        >
          {Array.from({ length }).map((_, i) => (
            <span
              key={i}
              className={`ls-dot ${i < filled ? "ls-dot-filled" : ""}`}
              style={{ animationDelay: `${i * 90}ms` }}
            />
          ))}
        </div>
        <div className="sr-only" role="status" aria-live="polite">
          {status === "busy"
            ? "Code controleren"
            : status === "wrong"
            ? "Onjuiste code"
            : status === "unlocking"
            ? "Ontgrendeld"
            : `${filled} van ${length} cijfers`}
        </div>

        <div className="ls-pad">
          {KEYS.slice(0, 9).map(renderKey)}
          <span />
          {renderKey(KEYS[9])}
          <span />
        </div>

        <div className="ls-bottom">
          <button
            type="button"
            className="ls-text-btn"
            aria-label="Noodoproep"
            tabIndex={-1}
          >
            Nood
          </button>
          <button
            type="button"
            className="ls-text-btn"
            aria-label={filled > 0 ? "Wis laatste cijfer" : "Annuleer"}
            disabled={locked}
            onClick={() => (filled > 0 ? pressDelete() : undefined)}
          >
            {filled > 0 ? "Wis" : "Annuleer"}
          </button>
        </div>
      </div>

      <style jsx global>{`
        .ls-root {
          /* Bleeds past the viewport so the wallpaper also fills the area
             under Safari's status bar and toolbar. Content stays put. */
          --bleed: 140px;
          position: fixed;
          left: 0;
          right: 0;
          top: calc(-1 * var(--bleed));
          z-index: 9999;
          height: calc(100vh + 2 * var(--bleed));
          height: calc(100dvh + 2 * var(--bleed));
          overflow: hidden;
          color: #fff;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text",
            "SF Pro Display", system-ui, "Helvetica Neue", Arial, sans-serif;
          -webkit-font-smoothing: antialiased;
          -webkit-tap-highlight-color: transparent;
          user-select: none;
          -webkit-user-select: none;
          overscroll-behavior: none;
          transition: transform ${UNLOCK_MS - 50}ms cubic-bezier(0.32, 0.72, 0, 1)
              120ms,
            opacity ${UNLOCK_MS - 50}ms ease 120ms;
        }
        /* Neutralise the site's global button / heading styles. */
        .ls-root,
        .ls-root * {
          letter-spacing: normal;
        }
        .ls-root button,
        .ls-root button:hover,
        .ls-root button:focus,
        .dark .ls-root button,
        .dark .ls-root button:hover {
          box-shadow: none;
          text-transform: none;
          color: #fff;
          border-radius: 9999px;
        }
        .ls-root.ls-unlocking {
          transform: translateY(-100%);
          opacity: 0;
          pointer-events: none;
        }

        .ls-wallpaper {
          position: absolute;
          inset: -10%;
          background: linear-gradient(
            160deg,
            #ffe3ec 0%,
            #ffc2d4 28%,
            #ff8fab 58%,
            #ff5d8f 100%
          );
        }
        .ls-blob {
          position: absolute;
          border-radius: 9999px;
          filter: blur(60px);
          opacity: 0.85;
          animation: ls-drift 18s ease-in-out infinite alternate;
        }
        .ls-blob-1 {
          width: 60vmax;
          height: 60vmax;
          left: -15%;
          top: -10%;
          background: #ffc9b5;
        }
        .ls-blob-2 {
          width: 55vmax;
          height: 55vmax;
          right: -20%;
          top: 25%;
          background: #ff5d8f;
          animation-duration: 22s;
          animation-delay: -6s;
        }
        .ls-blob-3 {
          width: 45vmax;
          height: 45vmax;
          left: 5%;
          bottom: -15%;
          background: #ffb3c6;
          animation-duration: 26s;
          animation-delay: -12s;
        }
        .ls-blob-4 {
          width: 30vmax;
          height: 30vmax;
          left: 40%;
          top: 5%;
          background: #fff0f5;
          opacity: 0.6;
          animation-duration: 20s;
          animation-delay: -3s;
        }
        @keyframes ls-drift {
          0% {
            transform: translate3d(0, 0, 0) scale(1);
          }
          100% {
            transform: translate3d(6vmax, -4vmax, 0) scale(1.12);
          }
        }

        .ls-frost {
          position: absolute;
          inset: 0;
          background: rgba(40, 10, 25, 0.28);
          -webkit-backdrop-filter: blur(28px) saturate(1.4);
          backdrop-filter: blur(28px) saturate(1.4);
        }

        /* Fades the screen's edges into the solid colour Safari paints under
           its status bar and toolbar (same colour as html/body on this screen). */
        .ls-edge {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(
            to bottom,
            #d4869b 0,
            #d4869b var(--bleed),
            rgba(0, 0, 0, 0) calc(var(--bleed) + 56px),
            rgba(0, 0, 0, 0) calc(100% - var(--bleed) - 56px),
            #d4869b calc(100% - var(--bleed)),
            #d4869b 100%
          );
        }
        .ls-content {
          position: absolute;
          top: var(--bleed);
          left: 0;
          right: 0;
          height: 100vh;
          height: 100dvh;
          max-width: 380px;
          margin: 0 auto;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: calc(env(safe-area-inset-top, 0px) + 16px) 24px
            calc(env(safe-area-inset-bottom, 0px) + 16px);
        }

        .ls-clock {
          text-align: center;
          margin-bottom: 28px;
          min-height: 104px;
          text-shadow: 0 1px 12px rgba(120, 20, 60, 0.18);
        }
        .ls-date {
          font-size: 19px;
          font-weight: 600;
          opacity: 0.9;
          text-transform: lowercase;
          letter-spacing: 0.01em;
        }
        .ls-time {
          font-family: -apple-system-ui-rounded, ui-rounded, "SF Pro Rounded",
            -apple-system, BlinkMacSystemFont, system-ui, sans-serif;
          font-size: 76px;
          line-height: 1;
          font-weight: 700;
          letter-spacing: -0.02em;
          margin-top: 2px;
          font-variant-numeric: tabular-nums;
        }

        .ls-head {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
        }
        .ls-lock {
          overflow: visible;
          color: #fff;
        }
        .ls-shackle {
          transform-box: view-box;
          transform-origin: 17.5px 14px;
          transition: transform 260ms cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .ls-lock-open .ls-shackle {
          transform: translateY(-3.5px) rotate(28deg);
        }
        .ls-title {
          margin: 0;
          font-size: 20px;
          font-weight: 500;
          letter-spacing: 0.005em;
        }

        .ls-dots {
          display: flex;
          gap: 22px;
          margin: 22px 0 44px;
          height: 14px;
          align-items: center;
        }
        .ls-dot {
          width: 13px;
          height: 13px;
          border-radius: 9999px;
          border: 1.5px solid #fff;
          background: transparent;
          transition: background-color 120ms ease;
        }
        .ls-dot-filled {
          background: #fff;
        }
        .ls-busy .ls-dot {
          animation: ls-pulse 900ms ease-in-out infinite;
        }
        @keyframes ls-pulse {
          0%,
          100% {
            opacity: 1;
          }
          50% {
            opacity: 0.35;
          }
        }
        .ls-shake {
          animation: ls-shake ${SHAKE_MS}ms cubic-bezier(0.36, 0.07, 0.19, 0.97)
            both;
        }
        @keyframes ls-shake {
          0%,
          100% {
            transform: translateX(0);
          }
          12% {
            transform: translateX(-22px);
          }
          26% {
            transform: translateX(18px);
          }
          40% {
            transform: translateX(-14px);
          }
          54% {
            transform: translateX(10px);
          }
          68% {
            transform: translateX(-6px);
          }
          82% {
            transform: translateX(3px);
          }
        }

        .ls-pad {
          display: grid;
          grid-template-columns: repeat(3, 78px);
          column-gap: 26px;
          row-gap: 16px;
        }
        .ls-key {
          width: 78px;
          height: 78px;
          border-radius: 9999px;
          border: 0;
          padding: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          color: #fff;
          background: rgba(255, 255, 255, 0.2);
          -webkit-backdrop-filter: blur(20px);
          backdrop-filter: blur(20px);
          touch-action: manipulation;
          cursor: pointer;
          transition: background-color 320ms ease;
          font: inherit;
        }
        .ls-key:focus {
          outline: none;
        }
        .ls-key:focus-visible {
          outline: 2px solid rgba(255, 255, 255, 0.85);
          outline-offset: 2px;
        }
        .ls-key-pressed,
        .ls-key:active {
          background: rgba(255, 255, 255, 0.62);
          transition: background-color 0ms;
        }
        .ls-key:disabled {
          cursor: default;
        }
        .ls-digit {
          font-size: 36px;
          line-height: 1;
          font-weight: 400;
          margin-top: 1px;
        }
        .ls-letters {
          font-size: 10px;
          line-height: 1;
          font-weight: 600;
          letter-spacing: 0.18em;
          margin-top: 3px;
          padding-left: 0.18em;
        }

        .ls-bottom {
          width: calc(78px * 3 + 26px * 2);
          display: flex;
          justify-content: space-between;
          margin-top: 26px;
        }
        .ls-text-btn {
          background: none;
          border: 0;
          color: #fff;
          font: inherit;
          font-size: 17px;
          font-weight: 400;
          padding: 6px 4px;
          cursor: pointer;
          touch-action: manipulation;
        }
        .ls-text-btn:active {
          opacity: 0.5;
        }
        .ls-text-btn:disabled {
          cursor: default;
        }

        @media (max-height: 740px) {
          .ls-clock {
            min-height: 0;
            margin-bottom: 16px;
          }
          .ls-time {
            font-size: 56px;
          }
          .ls-dots {
            margin: 18px 0 30px;
          }
          .ls-pad {
            row-gap: 12px;
          }
          .ls-bottom {
            margin-top: 16px;
          }
        }
        @media (max-height: 640px) {
          .ls-clock {
            display: none;
          }
        }
        @media (max-width: 350px) {
          .ls-pad {
            grid-template-columns: repeat(3, 72px);
            column-gap: 20px;
          }
          .ls-key {
            width: 72px;
            height: 72px;
          }
          .ls-bottom {
            width: calc(72px * 3 + 20px * 2);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .ls-blob,
          .ls-busy .ls-dot {
            animation: none;
          }
          .ls-busy .ls-dot {
            opacity: 0.6;
          }
          .ls-shake {
            animation: none;
          }
          .ls-shackle {
            transition: none;
          }
          .ls-root {
            transition: opacity 200ms ease;
          }
          .ls-root.ls-unlocking {
            transform: none;
          }
        }
      `}</style>
    </div>
  );
}
