import React, { useMemo } from "react";
import { seeded } from "./motion";

export const HEART_PATH =
  "M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z";

export function Heart({ size = 24, color = "currentColor", className = "", style }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} style={style} aria-hidden="true">
      <path d={HEART_PATH} fill={color} />
    </svg>
  );
}

// A positioned shape: the outer box zooms/rotates in when the slide enters,
// the inner box drifts forever (separate elements so the transforms don't fight).
function Shape({ pos, delay = 0, drift = "a", dur = 12, children, style }) {
  return (
    <div className="ws-shape-in absolute" style={{ ...pos, animationDelay: `${delay}ms` }}>
      <div className={`ws-drift-${drift} h-full w-full`} style={{ animationDuration: `${dur}s`, ...style }}>
        {children}
      </div>
    </div>
  );
}

const BLOB_R = [
  "58% 42% 47% 53% / 45% 55% 45% 55%",
  "42% 58% 60% 40% / 52% 38% 62% 48%",
  "62% 38% 52% 48% / 40% 58% 42% 60%",
];

// Three layouts so consecutive slides differ.
const LAYOUTS = [
  {
    a: { top: "-14cqh", right: "-30cqw", width: "88cqw", height: "88cqw" },
    b: { bottom: "-16cqh", left: "-34cqw", width: "80cqw", height: "80cqw" },
    ring: { top: "40cqh", right: "-18cqw", width: "46cqw", height: "46cqw" },
    dot: { top: "24cqh", left: "8cqw", width: "7cqw", height: "7cqw" },
  },
  {
    a: { bottom: "-20cqh", right: "-28cqw", width: "96cqw", height: "96cqw" },
    b: { top: "-10cqh", left: "-36cqw", width: "84cqw", height: "84cqw" },
    ring: { top: "-12cqw", right: "-12cqw", width: "52cqw", height: "52cqw" },
    dot: { bottom: "12cqh", right: "4cqw", width: "6cqw", height: "6cqw" },
  },
  {
    a: { top: "30cqh", right: "-46cqw", width: "90cqw", height: "90cqw" },
    b: { top: "-18cqh", left: "-20cqw", width: "70cqw", height: "70cqw" },
    ring: { bottom: "-14cqw", left: "-14cqw", width: "60cqw", height: "60cqw" },
    dot: { top: "16cqh", right: "14cqw", width: "8cqw", height: "8cqw" },
  },
];

function Blobs({ theme, variant, ring = true }) {
  const L = LAYOUTS[variant % LAYOUTS.length];
  return (
    <>
      <Shape pos={L.a} delay={60} drift="a" dur={14}>
        <div className="h-full w-full" style={{ borderRadius: BLOB_R[variant % 3], background: theme.blobA, opacity: 0.8 }} />
      </Shape>
      <Shape pos={L.b} delay={160} drift="b" dur={17}>
        <div
          className="h-full w-full"
          style={{ borderRadius: BLOB_R[(variant + 1) % 3], background: theme.blobB, opacity: 0.6 }}
        />
      </Shape>
      {ring ? (
        <Shape pos={L.ring} delay={260} drift="spin" dur={22}>
          <div
            className="h-full w-full rounded-full"
            style={{ border: `2.4cqw dashed ${theme.fg}`, opacity: 0.14 }}
          />
        </Shape>
      ) : null}
      <Shape pos={L.dot} delay={340} drift="c" dur={7}>
        <div className="h-full w-full rounded-full" style={{ background: theme.accent, opacity: 0.7 }} />
      </Shape>
    </>
  );
}

function Hearts({ theme, variant, count = 7 }) {
  const hearts = useMemo(() => {
    const rnd = seeded(variant * 97 + 13);
    return Array.from({ length: count }, (_, i) => ({
      left: `${4 + rnd() * 86}%`,
      top: `${(i % 2 === 0 ? 6 : 62) + rnd() * 26}%`,
      size: 18 + Math.round(rnd() * 34),
      rot: Math.round(rnd() * 40 - 20),
      delay: (-rnd() * 6).toFixed(2),
    }));
  }, [variant, count]);
  return hearts.map((h, i) => (
    <div
      key={i}
      className="ws-float-small absolute"
      style={{ left: h.left, top: h.top, animationDelay: `${h.delay}s`, opacity: 0.6 }}
    >
      <Heart
        size={h.size}
        color={i % 2 ? theme.blobB : theme.fg}
        style={{ opacity: i % 2 ? 0.9 : 0.16, transform: `rotate(${h.rot}deg)` }}
      />
    </div>
  ));
}

function Ripples({ theme, variant }) {
  const pos = variant % 2 ? { top: "18cqh", left: "-30cqw" } : { bottom: "8cqh", right: "-30cqw" };
  return (
    <div className="absolute" style={{ ...pos, width: "90cqw", height: "90cqw" }}>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="ws-ripple absolute inset-0 rounded-full"
          style={{ border: `1.6cqw solid ${theme.blobB}`, animationDelay: `${i * 1.6}s` }}
        />
      ))}
    </div>
  );
}

function Stripes({ theme, variant }) {
  const pos =
    variant % 2
      ? { top: "-26cqw", left: "-30cqw", width: "92cqw", height: "92cqw" }
      : { bottom: "-30cqw", right: "-34cqw", width: "100cqw", height: "100cqw" };
  return (
    <Shape pos={pos} delay={80} drift="spin" dur={30}>
      <div
        className="h-full w-full rounded-full"
        style={{
          background: `repeating-linear-gradient(45deg, ${theme.blobA} 0 5cqw, transparent 5cqw 10cqw)`,
          opacity: 0.85,
        }}
      />
    </Shape>
  );
}

function Stars({ theme, variant, moon = true }) {
  const stars = useMemo(() => {
    const rnd = seeded(variant * 31 + 7);
    return Array.from({ length: 42 }, () => ({
      left: `${rnd() * 100}%`,
      top: `${rnd() * 100}%`,
      size: rnd() < 0.15 ? 3 : rnd() < 0.5 ? 2 : 1.5,
      delay: (-rnd() * 4).toFixed(2),
      dur: (2.5 + rnd() * 3).toFixed(2),
    }));
  }, [variant]);
  return (
    <>
      <Shape pos={{ bottom: "-34cqh", left: "-30cqw", width: "130cqw", height: "130cqw" }} drift="b" dur={18}>
        <div
          className="h-full w-full rounded-full"
          style={{ background: `radial-gradient(circle, ${theme.blobB} 0%, transparent 65%)`, opacity: 0.6 }}
        />
      </Shape>
{moon ? (
              <Shape pos={{ top: "8cqh", right: "8cqw", width: "22cqw", height: "22cqw" }} delay={200} drift="c" dur={9}>
        <div
          className="h-full w-full rounded-full"
          style={{
            boxShadow: `inset -5.5cqw 3cqw 0 0 ${theme.accent}`,
            transform: "rotate(-15deg)",
            filter: `drop-shadow(0 0 18px ${theme.accent}55)`,
          }}
        />
      </Shape>
      ) : null}
      {stars.map((s, i) => (
        <span
          key={i}
          className="ws-twinkle absolute rounded-full"
          style={{
            left: s.left,
            top: s.top,
            width: s.size,
            height: s.size,
            background: "#fff",
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
          }}
        />
      ))}
      <span className="ws-shooting absolute" style={{ top: "20cqh", left: "-10cqw", background: theme.fg }} />
    </>
  );
}

function Slashes({ theme, variant }) {
  const flip = variant % 2 === 1;
  const v = flip ? { bottom: "-6cqh" } : { top: "-6cqh" };
  const h = flip ? { top: "-4cqh" } : { bottom: "-4cqh" };
  return (
    <>
      <div className="ws-slash-in absolute" style={{ ...v, right: "-16cqw", width: "52cqw", height: "30cqh" }}>
        <div
          className="h-full w-full"
          style={{
            background: theme.accent,
            clipPath: "polygon(38% 0, 100% 0, 100% 100%, 0 100%)",
            opacity: 0.9,
          }}
        />
      </div>
      <div
        className="ws-slash-in absolute"
        style={{ ...v, right: "30cqw", width: "7cqw", height: "30cqh", animationDelay: "120ms" }}
      >
        <div
          className="h-full w-full"
          style={{ background: theme.accent, clipPath: "polygon(70% 0, 100% 0, 30% 100%, 0 100%)", opacity: 0.5 }}
        />
      </div>
      <div
        className="ws-slash-in-left absolute"
        style={{ ...h, left: "-10cqw", width: "60cqw", height: "24cqh", animationDelay: "200ms" }}
      >
        <div
          className="h-full w-full"
          style={{ background: theme.blobB, clipPath: "polygon(0 0, 62% 0, 100% 100%, 0 100%)" }}
        />
      </div>
      <div
        className="ws-scan absolute inset-0"
        style={{
          backgroundImage: `repeating-linear-gradient(135deg, transparent 0 22px, ${theme.soft} 22px 23px)`,
          opacity: 0.35,
        }}
      />
    </>
  );
}

export default function Decor({ theme, variant = 0 }) {
  let inner;
  switch (theme.deco) {
    case "stars":
      inner = <Stars theme={theme} variant={variant} />;
      break;
    case "eclipse":
      inner = <Stars theme={theme} variant={variant} moon={false} />;
      break;
    case "slashes":
      inner = <Slashes theme={theme} variant={variant} />;
      break;
    case "hearts":
      inner = (
        <>
          <Blobs theme={theme} variant={variant} ring={false} />
          <Hearts theme={theme} variant={variant} />
        </>
      );
      break;
    case "ripples":
      inner = (
        <>
          <Blobs theme={theme} variant={variant} ring={false} />
          <Ripples theme={theme} variant={variant} />
          <Hearts theme={theme} variant={variant} count={4} />
        </>
      );
      break;
    case "stripes":
      inner = (
        <>
          <Blobs theme={theme} variant={variant + 1} ring={false} />
          <Stripes theme={theme} variant={variant} />
        </>
      );
      break;
    default:
      inner = <Blobs theme={theme} variant={variant} />;
  }
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {inner}
    </div>
  );
}
