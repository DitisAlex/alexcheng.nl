import { useEffect, useState } from "react";

const intFormat = new Intl.NumberFormat("nl-NL");
const pctFormat = new Intl.NumberFormat("nl-NL", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function formatNumber(value, format) {
  const n = Number(value) || 0;
  if (format === "percent") return `${pctFormat.format(n)}%`;
  return intFormat.format(Math.round(n));
}

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(mq.matches);
    update();
    if (mq.addEventListener) mq.addEventListener("change", update);
    else mq.addListener(update);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", update);
      else mq.removeListener(update);
    };
  }, []);
  return reduced;
}

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

// Counts from 0 to `target` once on mount (slides are re-mounted on every visit).
export function useCountUp(target, { duration = 1600, delay = 250, reduced = false, race = false } = {}) {
  const goal = Number(target) || 0;
  const [value, setValue] = useState(reduced ? goal : 0);

  useEffect(() => {
    if (reduced) {
      setValue(goal);
      return undefined;
    }
    let raf;
    let start;
    const tick = (ts) => {
      if (start === undefined) start = ts + delay;
      const t = Math.min(1, Math.max(0, (ts - start) / duration));
      setValue(goal * (race ? easeInOut(t) : easeOutCubic(t)));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    setValue(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [goal, duration, delay, reduced, race]);

  return value;
}

// Deterministic pseudo-random (no hydration mismatch, same layout every render).
export function seeded(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Black or white-ish text for a hex background.
export function readableOn(hex, dark = "#1a0610", light = "#ffffff") {
  const h = String(hex || "").replace("#", "");
  if (h.length !== 6) return light;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.4 ? dark : light;
}
