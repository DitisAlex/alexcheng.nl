import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Decor, { Heart } from "./Decor";
import { formatNumber, readableOn, seeded, useCountUp } from "./motion";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* ------------------------------------------------------------------ */
/*  Shared building blocks                                            */
/* ------------------------------------------------------------------ */

function anim(name, delay = 0, extra) {
  return {
    className: `ws-a ws-${name}`,
    style: { animationDelay: `${delay}ms`, ...extra },
  };
}

function useAfter(ms, reduced) {
  const [done, setDone] = useState(!!reduced);
  useEffect(() => {
    if (reduced) {
      setDone(true);
      return undefined;
    }
    setDone(false);
    const t = setTimeout(() => setDone(true), ms);
    return () => clearTimeout(t);
  }, [ms, reduced]);
  return done;
}

// Pill that wipes open from the left, then its text fades in.
function Kicker({ text, theme, delay = 60, center = false }) {
  if (!text) return null;
  return (
    <div className={center ? "mx-auto text-center" : ""} style={{ maxWidth: "calc(100% - 44px)" }}>
      <span
        className="ws-a ws-kicker inline-block font-extrabold leading-tight"
        style={{
          animationDelay: `${delay}ms`,
          borderRadius: [...text].length > 26 ? "16px" : "9999px",
          background: theme.fg,
          color: theme.bg,
          fontSize: "clamp(13px, 3.9cqw, 17px)",
          padding: "0.4em 0.95em",
        }}
      >
        <span className="ws-a ws-fade-in" style={{ animationDelay: `${delay + 250}ms` }}>
          {text}
        </span>
      </span>
    </div>
  );
}

// Words slide up from behind a mask, one after another.
function RevealText({ text, as: Tag = "h2", delay = 200, stagger = 70, className = "", style, wordClass = "ws-word" }) {
  if (!text) return null;
  const words = String(text).split(/\s+/).filter(Boolean);
  return (
    <Tag className={`ws-break ${className}`} style={style} aria-label={text}>
      {words.map((w, i) => (
        <React.Fragment key={i}>
          <span className="ws-mask" aria-hidden="true">
            <span className={`ws-a ${wordClass}`} style={{ animationDelay: `${delay + i * stagger}ms` }}>
              {w}
            </span>
          </span>
          {i < words.length - 1 ? " " : null}
        </React.Fragment>
      ))}
    </Tag>
  );
}

function Title({ text, delay = 220, size = "clamp(30px, 10.5cqw, 48px)", className = "" }) {
  return (
    <RevealText
      text={text}
      delay={delay}
      className={`font-black leading-[0.98] tracking-tight ${className}`}
      style={{ fontSize: size }}
    />
  );
}

function Caption({ text, delay = 900, className = "" }) {
  if (!text) return null;
  const a = anim("fade-up", delay);
  return (
    <p
      className={`${a.className} ws-break font-semibold leading-snug ${className}`}
      style={{ ...a.style, fontSize: "clamp(15px, 4.4cqw, 19px)", opacity: 0.92 }}
    >
      {text}
    </p>
  );
}

// Renders text as large as possible (up to `max`, any CSS length) on one line
// without overflowing its parent. Measures `measureText` (the final value) so a
// count-up never changes the size halfway.
function FitText({ display, measureText, max, className = "", style }) {
  const wrapRef = useRef(null);
  const measureRef = useRef(null);
  const [px, setPx] = useState(null);

  useIsoLayoutEffect(() => {
    const wrap = wrapRef.current;
    const meas = measureRef.current;
    if (!wrap || !meas) return undefined;
    const fit = () => {
      const w = wrap.clientWidth;
      const m = meas.offsetWidth; // layout width, unaffected by entry-animation transforms
      if (w > 0 && m > 0) setPx(Math.floor((100 * w * 0.97) / m));
    };
    fit();
    let ro;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(fit);
      ro.observe(wrap);
    }
    return () => ro && ro.disconnect();
  }, [measureText]);

  return (
    <div ref={wrapRef} className="relative w-full">
      <span
        ref={measureRef}
        aria-hidden="true"
        className={`${className} pointer-events-none absolute left-0 top-0 whitespace-nowrap`}
        style={{ ...style, fontSize: "100px", visibility: "hidden" }}
      >
        {measureText}
      </span>
      <div className={`${className} whitespace-nowrap`} style={{ ...style, fontSize: px ? `min(${max}, ${px}px)` : max }}>
        {display}
      </div>
    </div>
  );
}

function TypingDots({ color, bg, align = "left" }) {
  return (
    <div
      className={`ws-a ws-bubble flex items-center gap-1.5 rounded-[22px] px-4 py-3.5 ${
        align === "right" ? "rounded-br-[6px]" : "rounded-bl-[6px]"
      }`}
      style={{ background: bg, transformOrigin: align === "right" ? "100% 100%" : "0% 100%", animationDuration: "0.3s" }}
    >
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="ws-typing block h-2 w-2 rounded-full"
          style={{ background: color, opacity: 0.5, animationDelay: `${i * 150}ms` }}
        />
      ))}
    </div>
  );
}

function BubbleTail({ color, side }) {
  return (
    <svg
      className={`absolute bottom-0 ${side === "right" ? "-right-[8px]" : "-left-[8px]"}`}
      style={side === "right" ? { transform: "scaleX(-1)" } : undefined}
      width="16"
      height="18"
      viewBox="0 0 14 16"
      aria-hidden="true"
    >
      <path d="M14 0 V16 H0 C6 15 11 10 14 0 Z" fill={color} />
    </svg>
  );
}

// Single incoming bubble (used under big numbers) with a typing indicator first.
function ChatBubble({ text, who, theme, delay = 500, reduced }) {
  const shown = useAfter(delay + 750, reduced);
  const typing = useAfter(delay, reduced);
  if (!text) return null;
  const lbl = anim("fade-in", delay);
  return (
    <div className="flex flex-col items-start">
      {who ? (
        <div className={`${lbl.className} mb-1.5 ml-3 font-extrabold`} style={{ ...lbl.style, fontSize: "clamp(13px, 3.8cqw, 16px)" }}>
          {who}
        </div>
      ) : null}
      <div className="relative max-w-[92%]">
        {!shown ? (
          typing ? <TypingDots color={theme.bubbleFg} bg={theme.bubble} /> : <div style={{ height: 44 }} />
        ) : (
          <div
            className="ws-a ws-bubble relative rounded-[22px] rounded-bl-[6px] shadow-[0_10px_30px_rgba(0,0,0,0.18)]"
            style={{
              background: theme.bubble,
              color: theme.bubbleFg,
              padding: "10px 16px 9px",
              fontSize: "clamp(18px, 5.6cqw, 25px)",
              transformOrigin: "0% 100%",
            }}
          >
            <BubbleTail color={theme.bubble} side="left" />
            <span className="ws-break font-extrabold leading-[1.15]">{text}</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Slide types                                                       */
/* ------------------------------------------------------------------ */

function IntroSlide({ slide, theme }) {
  const sub = anim("fade-up", 900);
  const hint = anim("fade-in", 1600);
  return (
    <>
      <Kicker text={slide.kicker} theme={theme} />
      <div className="flex flex-1 flex-col justify-center">
        <RevealText
          as="h1"
          text={slide.title}
          delay={300}
          stagger={160}
          className="font-black leading-[0.9] tracking-tighter"
          style={{ fontSize: "min(25cqw, 17cqh)" }}
        />
        {slide.subtitle ? (
          <p
            className={`${sub.className} ws-break mt-[4cqh] font-bold leading-snug`}
            style={{ ...sub.style, fontSize: "clamp(18px, 5.8cqw, 26px)" }}
          >
            {slide.subtitle}
          </p>
        ) : null}
      </div>
      {slide.hintLeft || slide.hintRight ? (
        <div className={`${hint.className} font-bold`} style={hint.style}>
          {slide.hint ? (
            <div className="mb-[1.2cqh] text-center" style={{ fontSize: "clamp(13px, 3.8cqw, 16px)", opacity: 0.8 }}>
              {slide.hint}
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-3" style={{ fontSize: "clamp(14px, 4cqw, 17px)" }}>
            <span className="rounded-full px-3.5 py-2" style={{ background: theme.soft }}>
              ← {slide.hintLeft}
            </span>
            <span className="rounded-full px-3.5 py-2" style={{ background: theme.soft }}>
              {slide.hintRight}{" "}
              <span className="ws-nudge inline-block" aria-hidden="true">
                →
              </span>
            </span>
          </div>
        </div>
      ) : slide.hint ? (
        <div
          className={`${hint.className} flex items-center justify-center gap-2 font-bold`}
          style={{ ...hint.style, fontSize: "clamp(14px, 4cqw, 17px)", opacity: 0.85 }}
        >
          <span>{slide.hint}</span>
          <span className="ws-nudge inline-block" aria-hidden="true">
            →
          </span>
        </div>
      ) : null}
    </>
  );
}

function ListSlide({ slide, theme }) {
  const items = (slide.items || []).slice(0, 5);
  const dense = items.length >= 5;
  return (
    <>
      <Kicker text={slide.kicker} theme={theme} />
      <Title text={slide.title} className="mt-[2cqh]" size="min(10.5cqw, 6cqh)" />
      <ol
        className="mt-[2.4cqh] flex flex-1 flex-col justify-center"
        style={{ gap: dense ? "min(1.1cqh, 12px)" : "min(2.2cqh, 16px)" }}
      >
        {items.map((item, i) => {
          const a = anim("slide-in", 550 + i * 260);
          return (
            <li
              key={i}
              className={`${a.className} flex items-center rounded-[20px]`}
              style={{
                ...a.style,
                background: theme.card || theme.soft,
                padding: dense ? "min(1.2cqh, 12px) 4cqw" : "min(2.2cqh, 16px) 4.5cqw",
                gap: "3.5cqw",
              }}
            >
              <span
                className="ws-a ws-pop shrink-0 text-center font-black tabular-nums leading-none"
                style={{
                  animationDelay: `${750 + i * 260}ms`,
                  fontSize: dense ? "min(8cqw, 4.6cqh)" : "min(9cqw, 5.4cqh)",
                  width: "1.2em",
                  color: theme.accent,
                }}
              >
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                {item.label ? (
                  <div className="ws-break font-bold leading-tight" style={{ fontSize: "min(3.7cqw, 1.95cqh)", opacity: 0.78 }}>
                    {item.label}
                  </div>
                ) : null}
                {item.value ? (
                  <div
                    className="ws-break font-black leading-[1.08] tracking-tight"
                    style={{ fontSize: dense ? "min(5.9cqw, 3cqh)" : "min(6.6cqw, 3.8cqh)" }}
                  >
                    {item.value}
                  </div>
                ) : null}
                {item.sub ? (
                  <div
                    className="ws-break font-medium leading-snug"
                    style={{ fontSize: "min(3.6cqw, 1.95cqh)", opacity: 0.85, marginTop: "0.1em" }}
                  >
                    {item.sub}
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );
}

function quoteFontSize(text) {
  const len = [...(text || "")].length;
  if (len <= 12) return "min(17cqw, 10cqh)";
  if (len <= 40) return "min(13cqw, 7.4cqh)";
  if (len <= 100) return "min(10.4cqw, 6cqh)";
  if (len <= 160) return "min(8.2cqw, 4.8cqh)";
  return "min(6.4cqw, 3.8cqh)";
}

// Big emotional quote, revealed word by word.
function QuoteSlide({ slide, theme }) {
  const words = String(slide.quote || "").split(/\s+/).filter(Boolean);
  const stagger = words.length > 14 ? 95 : 140;
  const end = 650 + words.length * stagger;
  const who = anim("fade-up", end + 150);
  return (
    <>
      <Kicker text={slide.kicker} theme={theme} />
      <div className="flex flex-1 flex-col justify-center">
        <div
          className="ws-a ws-pop font-black leading-none"
          style={{ animationDelay: "250ms", fontSize: "min(34cqw, 20cqh)", color: theme.accent, height: "0.5em" }}
          aria-hidden="true"
        >
          “
        </div>
        <RevealText
          as="blockquote"
          text={slide.quote}
          delay={650}
          stagger={stagger}
          wordClass="ws-word-soft"
          className="font-black leading-[1.08] tracking-tight"
          style={{ fontSize: quoteFontSize(slide.quote) }}
        />
        {slide.who ? (
          <div
            className={`${who.className} mt-[3cqh] flex items-center gap-3 font-extrabold`}
            style={{ ...who.style, fontSize: "clamp(16px, 5cqw, 22px)" }}
          >
            <span className="inline-block h-[3px] w-8 rounded-full" style={{ background: theme.accent }} />
            {slide.who}
          </div>
        ) : null}
        <Caption text={slide.caption} delay={end + 700} className="mt-[3cqh]" />
      </div>
    </>
  );
}

function ChatMessage({ msg, mine, theme, typingAt, showAt, reduced }) {
  const typing = useAfter(typingAt, reduced);
  const shown = useAfter(showAt, reduced);
  const side = mine ? "right" : "left";
  const short = [...String(msg.text || "")].length <= 4;
  const bg = mine ? theme.accent : theme.bubble;
  const fg = mine ? readableOn(theme.accent, theme.bubbleFg) : theme.bubbleFg;
  return (
    <div className={`relative flex flex-col px-2 ${mine ? "items-end" : "items-start"}`}>
      {typing && !shown ? (
        <div className={`absolute top-0 ${mine ? "right-2" : "left-2"}`}>
          <TypingDots color={fg} bg={bg} align={side} />
        </div>
      ) : null}
      <div
        className={`relative max-w-[84%] ${shown ? "ws-a ws-bubble" : ""} rounded-[22px] ${
          mine ? "rounded-br-[6px]" : "rounded-bl-[6px]"
        } shadow-[0_8px_24px_rgba(0,0,0,0.16)]`}
        style={{
          background: bg,
          color: fg,
          padding: "9px 15px 10px",
          fontSize: short ? "clamp(34px, 11cqw, 48px)" : "clamp(16px, 4.9cqw, 21px)",
          visibility: shown ? "visible" : "hidden",
          transformOrigin: mine ? "100% 100%" : "0% 100%",
          animationDuration: "0.45s",
        }}
      >
        <BubbleTail color={bg} side={side} />
        <span className={`ws-break leading-[1.3] ${short ? "font-black" : "font-semibold"}`}>{msg.text}</span>
      </div>
      {msg.time || msg.who ? (
        <div
          className={`mx-2 mt-1 font-semibold ${shown ? "ws-a ws-fade-in" : ""}`}
          style={{ fontSize: "clamp(11px, 3.3cqw, 13px)", opacity: shown ? 0.75 : 0, visibility: shown ? "visible" : "hidden" }}
        >
          {[msg.who, msg.time].filter(Boolean).join(" · ")}
        </div>
      ) : null}
    </div>
  );
}

function chatSchedule(messages) {
  let t = 900;
  return messages.map((m) => {
    const typingAt = t;
    const showAt = t + 850;
    t = showAt + 450 + Math.min(1600, [...String(m.text || "")].length * 18);
    return { typingAt, showAt };
  });
}

function ChatSlide({ slide, theme, reduced, me }) {
  const messages = (slide.messages || []).filter((m) => m && m.text).slice(0, 3);
  const schedule = useMemo(() => chatSchedule(messages), [messages]);
  const end = schedule.length ? schedule[schedule.length - 1].showAt + 600 : 900;
  return (
    <>
      <Kicker text={slide.kicker} theme={theme} />
      <Title text={slide.title} className="mt-[2.2cqh]" />
      <div className="mt-[2cqh] flex flex-1 flex-col justify-center" style={{ gap: "2.4cqh" }}>
        {messages.map((m, i) => (
          <ChatMessage
            key={i}
            msg={m}
            mine={!!me && m.who === me}
            theme={theme}
            typingAt={schedule[i].typingAt}
            showAt={schedule[i].showAt}
            reduced={reduced}
          />
        ))}
        <Caption text={slide.caption} delay={end} className="mt-[1cqh]" />
      </div>
    </>
  );
}

function BigNumberSlide({ slide, theme, reduced }) {
  const countDelay = 400;
  const countDur = 1700;
  const value = useCountUp(slide.number, { duration: countDur, delay: countDelay, reduced });
  const finalText = formatNumber(slide.number);
  const unit = anim("fade-up", 1100);
  const hasQuote = slide.quote && slide.quote.text;
  return (
    <>
      <Kicker text={slide.kicker} theme={theme} />
      <div className="relative z-10 flex flex-1 flex-col justify-center">
        <div className="ws-a ws-zoom-in" style={{ animationDelay: "200ms" }}>
          <div className="ws-a ws-land" style={{ animationDelay: `${countDelay + countDur - 60}ms` }}>
            <FitText
              display={formatNumber(value)}
              measureText={finalText}
              max={hasQuote ? "min(42cqw, 19cqh)" : "min(46cqw, 25cqh)"}
              className="font-black tabular-nums leading-[0.9] tracking-tight"
              style={{ color: theme.accent }}
            />
          </div>
        </div>
        {slide.unit ? (
          <RevealText
            text={slide.unit}
            delay={1000}
            stagger={60}
            className={`${hasQuote ? "mt-[1.2cqh]" : "mt-[1.6cqh]"} font-black leading-[1.05] tracking-tight`}
            style={{ fontSize: hasQuote ? "clamp(22px, 7.2cqw, 32px)" : "clamp(24px, 8.4cqw, 38px)" }}
          />
        ) : null}
        <Caption text={slide.caption} delay={1500} className={hasQuote ? "mt-[2.6cqh]" : "mt-[3.5cqh]"} />
        {Array.isArray(slide.facts) && slide.facts.length ? (
          <div className={`${slide.facts.length > 4 ? "mt-[2.2cqh] gap-[0.9cqh]" : "mt-[3cqh] gap-[1.2cqh]"} flex flex-col`}>
            {slide.facts.slice(0, 5).map((f, i) => {
              const a = anim("fade-up", 1700 + i * 180);
              return (
                <div
                  key={i}
                  className={`${a.className} flex items-center justify-between gap-3 rounded-2xl px-4 py-[1.3cqh]`}
                  style={{ ...a.style, background: `linear-gradient(${theme.soft}, ${theme.soft}), ${theme.bg}` }}
                >
                  <span className="shrink-0 whitespace-nowrap font-semibold opacity-90" style={{ fontSize: "clamp(14px, 4.2cqw, 18px)" }}>
                    {f.label}
                  </span>
                  <span
                    className="text-right font-black tabular-nums leading-tight"
                    style={{
                      fontSize: String(f.value).length > 14 ? "clamp(14px, 4.4cqw, 19px)" : "clamp(18px, 5.6cqw, 24px)",
                      color: theme.accent,
                    }}
                  >
                    {f.value}
                  </span>
                </div>
              );
            })}
          </div>
        ) : null}
        {slide.footnote ? (
          <p
            className={`${anim("fade-up", 1700 + Math.min(slide.facts?.length || 0, 5) * 180 + 200).className} mt-[1.6cqh] px-1 font-medium leading-snug opacity-70`}
            style={{ ...anim("fade-up", 1700 + Math.min(slide.facts?.length || 0, 5) * 180 + 200).style, fontSize: "clamp(11px, 3.2cqw, 14px)" }}
          >
            {slide.footnote}
          </p>
        ) : null}
        {hasQuote ? (
          <div className="mt-[2.6cqh]">
            <ChatBubble text={slide.quote.text} who={slide.quote.who} theme={theme} delay={2000} reduced={reduced} />
          </div>
        ) : null}
      </div>
    </>
  );
}

const RACE_MS = 1700;

function VersusRow({ side, max, winner, theme, start, reduced, format }) {
  const share = max > 0 ? Number(side.value) / max : 0.5;
  const pct = Math.max(4, share * 100);
  const dur = Math.max(300, RACE_MS * share);
  const value = useCountUp(side.value, { duration: dur, delay: start, reduced, race: true });
  const finish = start + dur;
  const a = anim("fade-up", start - 400);
  return (
    <div className={a.className} style={a.style}>
      <div
        className="ws-break flex items-center gap-1.5 font-extrabold leading-tight"
        style={{ fontSize: "clamp(15px, 4.6cqw, 20px)" }}
      >
        <span>{side.name}</span>
        {winner ? (
          <span className="ws-a ws-pop inline-flex" style={{ animationDelay: `${finish + 100}ms` }}>
            <Heart size={18} color={theme.accent} />
          </span>
        ) : null}
      </div>
      <div
        className={`inline-block font-black tabular-nums leading-[0.95] tracking-tight ${winner ? "ws-a ws-win" : ""}`}
        style={{
          fontSize: "min(17cqw, 10cqh)",
          color: winner ? theme.accent : theme.fg,
          opacity: winner ? 1 : 0.82,
          transformOrigin: "left center",
          animationDelay: `${finish}ms`,
        }}
      >
        {formatNumber(value, format)}
      </div>
      <div className="relative mt-[1.2cqh] w-full" style={{ height: "min(4.4cqw, 2.6cqh)" }}>
        <div className="absolute inset-0 rounded-full" style={{ background: theme.soft }} />
        {winner ? (
          <div
            className="ws-glow absolute inset-y-0 left-0 rounded-full"
            style={{
              width: `${pct}%`,
              background: theme.accent,
              filter: "blur(12px)",
              animationDelay: `${finish}ms, ${finish + 600}ms`,
            }}
          />
        ) : null}
        <div
          className="ws-a ws-race relative h-full rounded-full"
          style={{
            width: `${pct}%`,
            background: winner ? theme.accent : theme.fg,
            opacity: winner ? 1 : 0.55,
            animationDelay: `${start}ms`,
            animationDuration: `${dur}ms`,
          }}
        />
      </div>
    </div>
  );
}

function VersusSlide({ slide, theme, reduced }) {
  const left = slide.left || {};
  const right = slide.right || {};
  const lv = Number(left.value) || 0;
  const rv = Number(right.value) || 0;
  const max = Math.max(lv, rv);
  const start = 1000;
  const vs = anim("spin-in", 700);
  return (
    <>
      <Kicker text={slide.kicker} theme={theme} />
      <Title text={slide.title} className="mt-[2.2cqh]" />
      <div className="flex flex-1 flex-col justify-center" style={{ gap: "2.4cqh" }}>
        <VersusRow side={left} max={max} winner={lv > rv} theme={theme} start={start} reduced={reduced} format={slide.format} />
        <div className="flex items-center gap-3" aria-hidden="true">
          <div className="ws-a ws-grow-x h-px flex-1" style={{ background: theme.fg, opacity: 0.25, animationDelay: "600ms" }} />
          <span
            className={`${vs.className} flex items-center justify-center rounded-full font-black`}
            style={{ ...vs.style, width: "11cqw", height: "11cqw", background: theme.fg, color: theme.bg, fontSize: "4cqw" }}
          >
            VS
          </span>
          <div
            className="ws-a ws-grow-x-r h-px flex-1"
            style={{ background: theme.fg, opacity: 0.25, animationDelay: "600ms" }}
          />
        </div>
        <VersusRow side={right} max={max} winner={rv > lv} theme={theme} start={start} reduced={reduced} format={slide.format} />
        <Caption text={slide.caption} delay={start + RACE_MS + 500} className="mt-[2.4cqh]" />
      </div>
    </>
  );
}

function BarsSlide({ slide, theme }) {
  const bars = (slide.bars || []).filter((b) => b && b.label !== undefined);
  const max = Math.max(1, ...bars.map((b) => Number(b.value) || 0));
  const maxIdx = bars.findIndex((b) => (Number(b.value) || 0) === max);
  const many = bars.length > 6;
  const stagger = 110;
  const riseMs = 900;
  const bounceAt = 500 + (bars.length - 1) * stagger + riseMs + 100;
  const gap = many ? "1.6cqw" : "3cqw";
  return (
    <>
      <Kicker text={slide.kicker} theme={theme} />
      <Title text={slide.title} className="mt-[2.2cqh]" />
      <div className="mt-[3cqh] flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 items-end" style={{ gap, maxHeight: "52cqh" }}>
          {bars.map((b, i) => {
            const v = Number(b.value) || 0;
            const isMax = i === maxIdx;
            const h = Math.max(3, (v / max) * 100);
            const delay = 500 + i * stagger;
            return (
              <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" style={{ paddingTop: "6cqw" }}>
                {/* Label + bar reveal together (clip-path), so the number rides on top of its bar. */}
                <div
                  className={`ws-a ${isMax ? "ws-bar-reveal-hop" : "ws-bar-reveal"} relative w-full`}
                  style={{
                    height: `${h}%`,
                    animationDelay: isMax ? `${delay}ms, ${bounceAt}ms` : `${delay}ms`,
                    animationDuration: isMax ? `${riseMs}ms, 700ms` : `${riseMs}ms`,
                  }}
                >
                  <div
                    className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 whitespace-nowrap font-black tabular-nums leading-none"
                    style={{
                      fontSize: isMax ? (many ? "3.15cqw" : "4.4cqw") : many ? "2.75cqw" : "3.6cqw",
                      letterSpacing: "-0.03em",
                      color: isMax ? theme.accent : theme.fg,
                      opacity: isMax ? 1 : 0.8,
                    }}
                  >
                    {formatNumber(v)}
                  </div>
                  <div
                    className="h-full w-full"
                    style={{
                      background: isMax ? theme.accent : theme.bubble,
                      opacity: isMax ? 1 : 0.7,
                      borderRadius: "10px 10px 4px 4px",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex" style={{ gap }}>
          {bars.map((b, i) => (
            <div
              key={i}
              className="min-w-0 flex-1 truncate text-center font-extrabold"
              style={{ fontSize: many ? "3.3cqw" : "3.9cqw", opacity: i === maxIdx ? 1 : 0.78 }}
            >
              {b.label}
            </div>
          ))}
        </div>
      </div>
      <Caption text={slide.caption} delay={bounceAt + 300} className="mt-[3.5cqh]" />
    </>
  );
}

// Shareable end card: poster with all headline stats.
function SummarySlide({ slide, theme }) {
  const stats = (slide.stats || []).filter((s) => s && (s.label || s.value)).slice(0, 10);
  const tileColors = [
    { bg: theme.bg, fg: theme.fg },
    { bg: theme.bubble, fg: theme.bubbleFg },
    { bg: theme.accent, fg: readableOn(theme.accent, theme.fg) },
    { bg: theme.blobB, fg: theme.fg },
  ];
  const rows = Math.ceil(stats.length / 2) || 1;
  return (
    <div className="flex flex-1 flex-col justify-center">
      <div
        className="ws-a ws-card relative overflow-hidden rounded-[28px] shadow-[0_24px_60px_rgba(0,0,0,0.3)]"
        style={{ background: theme.fg, color: theme.bg, padding: "min(5cqw, 3cqh)", animationDelay: "100ms" }}
      >
        <div
          className="pointer-events-none absolute rounded-full"
          style={{ top: "-18cqw", right: "-16cqw", width: "52cqw", height: "52cqw", background: theme.accent, opacity: 0.55 }}
          aria-hidden="true"
        />
        <div className="relative">
          {slide.subtitle ? (
            <div className="ws-a ws-fade-in font-extrabold" style={{ animationDelay: "500ms", fontSize: "min(4.4cqw, 2.4cqh)" }}>
              {slide.subtitle}
            </div>
          ) : null}
          <RevealText
            text={slide.title}
            delay={550}
            stagger={120}
            className="font-black leading-[0.9] tracking-tighter"
            style={{ fontSize: "min(17cqw, 9cqh)" }}
          />
        </div>
        <div
          className="relative mt-[2cqh] grid grid-cols-2"
          style={{ gap: "min(2.4cqw, 1.3cqh)", gridTemplateRows: `repeat(${rows}, 1fr)` }}
        >
          {stats.map((s, i) => {
            const c = tileColors[i % tileColors.length];
            return (
              <div
                key={i}
                className="ws-a ws-tile min-w-0 rounded-[16px]"
                style={{
                  background: c.bg,
                  color: c.fg,
                  padding: "min(2.2cqh, 3.6cqw) min(3.6cqw, 2.2cqh) min(2.6cqh, 4cqw)",
                  animationDelay: `${900 + i * 120}ms`,
                }}
              >
                <div className="ws-break font-bold leading-tight" style={{ fontSize: "min(3.3cqw, 1.9cqh)", opacity: 0.8 }}>
                  {s.label}
                </div>
                <div
                  className="ws-break font-black leading-[1.05] tracking-tight"
                  style={{ fontSize: "min(7cqw, 3.9cqh)", marginTop: "0.12em" }}
                >
                  {s.value}
                </div>
              </div>
            );
          })}
        </div>
        {slide.footer ? (
          <div
            className="ws-a ws-fade-in relative mt-[1.8cqh] flex items-end justify-between font-extrabold"
            style={{ animationDelay: `${1000 + stats.length * 120}ms`, fontSize: "min(3.6cqw, 2cqh)" }}
          >
            <span className="whitespace-pre-line leading-snug">{slide.footer}</span>
            <Heart size={18} color={theme.accent} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Burst({ theme }) {
  const pieces = useMemo(() => {
    const rnd = seeded(4242);
    const colors = [theme.accent, theme.bubble, theme.blobA, theme.blobB, "#ffe066"];
    return Array.from({ length: 28 }, (_, i) => {
      const ang = (i / 28) * Math.PI * 2 + rnd() * 0.3;
      const dist = 30 + rnd() * 34;
      return {
        dx: `${(Math.cos(ang) * dist).toFixed(1)}cqw`,
        dy: `${(Math.sin(ang) * dist * 1.3).toFixed(1)}cqw`,
        r: `${Math.round(rnd() * 540 - 270)}deg`,
        heart: i % 3 === 0,
        size: 8 + Math.round(rnd() * 14),
        color: colors[i % colors.length],
        delay: Math.round(rnd() * 180),
      };
    });
  }, [theme]);
  return (
    <div className="pointer-events-none absolute left-1/2 top-[40%] z-0 h-0 w-0" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="ws-burst absolute"
          style={{
            "--dx": p.dx,
            "--dy": p.dy,
            "--r": p.r,
            animationDelay: `${350 + p.delay}ms`,
            left: -p.size / 2,
            top: -p.size / 2,
          }}
        >
          {p.heart ? (
            <Heart size={p.size + 6} color={p.color} />
          ) : (
            <span
              className="block"
              style={{ width: p.size, height: p.size * 0.6, background: p.color, borderRadius: i % 2 ? 99 : 2 }}
            />
          )}
        </span>
      ))}
    </div>
  );
}

function RisingHearts({ theme }) {
  const hearts = useMemo(() => {
    const rnd = seeded(99);
    return Array.from({ length: 9 }, () => ({
      left: `${5 + rnd() * 90}%`,
      size: 14 + Math.round(rnd() * 20),
      delay: (rnd() * 6).toFixed(2),
      dur: (6 + rnd() * 4).toFixed(2),
    }));
  }, []);
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {hearts.map((h, i) => (
        <span
          key={i}
          className="ws-rise-up absolute bottom-0"
          style={{ left: h.left, animationDelay: `${h.delay}s`, animationDuration: `${h.dur}s` }}
        >
          <Heart size={h.size} color={i % 2 ? theme.bubble : theme.accent} />
        </span>
      ))}
    </div>
  );
}

function OutroSlide({ slide, theme, onRestart, restartLabel, reduced }) {
  const sub = anim("fade-up", 1100);
  const sig = anim("fade-up", 1700);
  const btn = anim("fade-up", 2300);
  return (
    <>
      {!reduced ? <RisingHearts theme={theme} /> : null}
      {!reduced ? <Burst theme={theme} /> : null}
      <div className="relative flex flex-1 flex-col items-center justify-center text-center">
        <div className="ws-a ws-pop" style={{ animationDelay: "100ms" }}>
          <Heart
            size={96}
            color={theme.accent}
            className="ws-heartbeat"
            style={{ width: "min(24cqw, 13cqh)", height: "min(24cqw, 13cqh)" }}
          />
        </div>
        <RevealText
          text={slide.title}
          delay={500}
          stagger={130}
          className="mt-[3cqh] font-black leading-[0.95] tracking-tighter"
          style={{ fontSize: "min(14.5cqw, 9cqh)" }}
        />
        {slide.subtitle ? (
          <p
            className={`${sub.className} ws-break mt-[3cqh] font-bold leading-snug`}
            style={{ ...sub.style, fontSize: "clamp(17px, 5.4cqw, 24px)" }}
          >
            {slide.subtitle}
          </p>
        ) : null}
        {slide.signature ? (
          <p className={`${sig.className} ws-break ws-script mt-[3.5cqh]`} style={{ ...sig.style, fontSize: "clamp(26px, 8.6cqw, 40px)" }}>
            {slide.signature}
          </p>
        ) : null}
      </div>
      <div className={`${btn.className} relative flex justify-center`} style={btn.style}>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onRestart();
          }}
          className="rounded-full font-black normal-case shadow-lg transition-transform active:scale-95"
          style={{ background: theme.fg, color: theme.bg, fontSize: "clamp(16px, 4.8cqw, 20px)", padding: "0.8em 1.6em" }}
        >
          {restartLabel}
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Eclipse: sun, moon slides into totality, corona + diamond ring,   */
/*  then text and a live "days together" counter.                     */
/* ------------------------------------------------------------------ */

// Whole days from an ISO date (YYYY-MM-DD) to today in Europe/Amsterdam.
function daysSince(since) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(since || ""));
  if (!m) return null;
  let y;
  let mo;
  let d;
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Amsterdam",
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }).formatToParts(new Date());
    const get = (t) => Number((parts.find((p) => p.type === t) || {}).value);
    y = get("year");
    mo = get("month");
    d = get("day");
  } catch (err) {
    const now = new Date();
    y = now.getFullYear();
    mo = now.getMonth() + 1;
    d = now.getDate();
  }
  const diff = (Date.UTC(y, mo - 1, d) - Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) / 86400000;
  return Math.max(0, Math.round(diff));
}

const ECLIPSE_T = { text: 4300, count: 6300, countDur: 1500 };

function EclipseSlide({ slide, theme, reduced }) {
  const [days, setDays] = useState(null);
  useEffect(() => {
    setDays(daysSince(slide.since));
  }, [slide.since]);
  const value = useCountUp(days || 0, { duration: ECLIPSE_T.countDur, delay: ECLIPSE_T.count, reduced });
  const t = reduced ? { text: 0, count: 0, countDur: 0 } : ECLIPSE_T;
  const S = "min(44cqw, 24cqh)"; // sun diameter
  const box = (k) => ({ width: `calc(${S} * ${k})`, height: `calc(${S} * ${k})` });
  const sub = anim("fade-up", t.text + 1100);
  const counter = anim("fade-up", t.count - 300);

  return (
    <>
      <div className="relative w-full shrink-0" style={{ height: `calc(${S} * 1.4)` }} aria-hidden="true">
        <div
          className="ws-ecl-sky ws-center absolute rounded-full"
          style={{
            ...box(4),
            background:
              "radial-gradient(circle, rgba(70,100,210,0.55) 0%, rgba(30,45,130,0.35) 25%, rgba(10,16,60,0.15) 45%, transparent 62%)",
          }}
        />
        <div
          className="ws-ecl-sunglow ws-center absolute rounded-full"
          style={{
            ...box(2.6),
            background:
              "radial-gradient(circle, rgba(255,214,107,0.9) 0%, rgba(255,160,50,0.45) 24%, rgba(255,120,40,0.12) 42%, transparent 62%)",
          }}
        />
        <div className="ws-ecl-corona ws-center absolute" style={box(2.3)}>
          <div
            className="absolute inset-0 rounded-full"
            style={{
              background:
                "radial-gradient(circle, transparent 0 21.5%, rgba(255,255,255,1) 23.2%, rgba(255,246,226,0.85) 24.6%, rgba(255,226,170,0.42) 29%, rgba(255,200,120,0.16) 37%, rgba(255,190,110,0.05) 47%, transparent 58%)",
            }}
          />
          <div
            className="ws-ecl-rays absolute inset-0 rounded-full"
            style={{
              background:
                "repeating-conic-gradient(from 7deg, rgba(255,238,210,0.32) 0deg 2.5deg, transparent 2.5deg 11deg, rgba(255,238,210,0.18) 11deg 13deg, transparent 13deg 23deg)",
              WebkitMaskImage: "radial-gradient(circle, transparent 21%, #000 24%, rgba(0,0,0,0.4) 38%, transparent 56%)",
              maskImage: "radial-gradient(circle, transparent 21%, #000 24%, rgba(0,0,0,0.4) 38%, transparent 56%)",
            }}
          />
        </div>
        <div
          className="ws-ecl-sun ws-center absolute rounded-full"
          style={{
            ...box(1),
            background:
              "radial-gradient(circle at 42% 40%, #fffbe6 0%, #ffe08a 30%, #ffc23d 62%, #ff9a2a 100%)",
          }}
        />
        <div
          className="ws-ecl-moon ws-center absolute rounded-full"
          style={{
            ...box(1.035),
            background: "radial-gradient(circle at 60% 40%, #0b1024 0%, #03050f 70%)",
            boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.06)",
          }}
        />
        <div className="ws-center absolute" style={box(1.035)}>
          <div className="ws-ecl-diamond absolute" style={{ left: "85.4%", top: "14.6%", width: 0, height: 0 }}>
            <span
              className="absolute rounded-full"
              style={{
                width: "9cqw",
                height: "9cqw",
                left: "-4.5cqw",
                top: "-4.5cqw",
                background: "radial-gradient(circle, #fff 0%, rgba(255,255,255,0.9) 22%, rgba(255,236,190,0.35) 50%, transparent 70%)",
              }}
            />
            <span
              className="absolute"
              style={{
                width: "44cqw",
                height: "2px",
                left: "-22cqw",
                top: "-1px",
                background: "linear-gradient(90deg, transparent, #fff, transparent)",
              }}
            />
            <span
              className="absolute"
              style={{
                width: "2px",
                height: "30cqw",
                left: "-1px",
                top: "-15cqw",
                background: "linear-gradient(180deg, transparent, #fff, transparent)",
              }}
            />
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center text-center">
        <Kicker text={slide.kicker} theme={theme} delay={t.text} center />
        <RevealText
          text={slide.title}
          delay={t.text + 250}
          stagger={120}
          className="mt-[1.6cqh] font-black leading-[1.0] tracking-tight"
          style={{ fontSize: "min(9.6cqw, 5.6cqh)" }}
        />
        {slide.subtitle ? (
          <p
            className={`${sub.className} ws-break mt-[1.4cqh] font-semibold leading-snug`}
            style={{ ...sub.style, fontSize: "min(4.5cqw, 2.8cqh)", opacity: 0.9 }}
          >
            {slide.subtitle}
          </p>
        ) : null}
        {days !== null ? (
          <div className={`${counter.className} mt-[2.2cqh] flex items-baseline justify-center gap-[2.5cqw]`} style={counter.style}>
            <span
              className="ws-a ws-land inline-block font-black tabular-nums leading-none tracking-tight"
              style={{
                fontSize: "min(19cqw, 10cqh)",
                color: theme.accent,
                textShadow: `0 0 28px ${theme.accent}66`,
                transformOrigin: "center 70%",
                animationDelay: `${t.count + t.countDur}ms`,
              }}
            >
              {formatNumber(value)}
            </span>
            {slide.sinceLabel ? (
              <span className="font-black leading-tight" style={{ fontSize: "min(6.2cqw, 3.6cqh)" }}>
                {slide.sinceLabel}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
      <div className="ws-ecl-flash pointer-events-none absolute inset-0 z-20" style={{ background: "#fff" }} aria-hidden="true" />
    </>
  );
}

export const SLIDE_RENDERERS = {
  intro: IntroSlide,
  list: ListSlide,
  quote: QuoteSlide,
  chat: ChatSlide,
  bigNumber: BigNumberSlide,
  versus: VersusSlide,
  bars: BarsSlide,
  summary: SummarySlide,
  outro: OutroSlide,
  eclipse: EclipseSlide,
};

// Reading pace: Alex asked for slower slides (Dec 2026). 1 = the original timings.
const PACE = 1.6;

export function slideDuration(slide) {
  return Math.round(baseDuration(slide) * PACE);
}

function baseDuration(slide) {
  switch (slide.type) {
    case "list":
      return 9000;
    case "chat": {
      const msgs = (slide.messages || []).filter((m) => m && m.text).slice(0, 3);
      const sched = chatSchedule(msgs);
      const last = sched.length ? sched[sched.length - 1].showAt : 0;
      const readMs = Math.min(4500, 1800 + [...String((msgs[msgs.length - 1] || {}).text || "")].length * 30);
      return Math.max(7000, last + readMs);
    }
    case "quote": {
      const words = String(slide.quote || "").split(/\s+/).filter(Boolean).length;
      return Math.max(7000, 4500 + words * 260);
    }
    case "summary":
      return 10000;
    case "eclipse":
      return 11000;
    case "versus":
      return 8000;
    case "bigNumber":
      return slide.quote && slide.quote.text ? 8500 : 7000;
    default:
      return 7000;
  }
}

export function SlideView({ id, slide, theme, variant, reduced, onRestart, restartLabel, me, enter, exiting, origin, onEntered }) {
  const Renderer = SLIDE_RENDERERS[slide.type];
  if (!Renderer) return null;
  const classes = ["ws-layer absolute inset-0"];
  if (enter) classes.push(`ws-enter ws-enter-${enter}`);
  if (exiting) classes.push("ws-exit");
  return (
    <div
      className={classes.join(" ")}
      style={{ background: theme.bg, color: theme.fg, "--ox": origin ? origin.x : "50%", "--oy": origin ? origin.y : "50%" }}
      onAnimationEnd={(e) => {
        if (enter && onEntered && e.target === e.currentTarget) onEntered(id);
      }}
    >
      <Decor theme={theme} variant={variant} />
      {enter ? <div className="ws-zoom-through" style={{ borderColor: theme.accent }} aria-hidden="true" /> : null}
      <div className="ws-content relative z-10 flex h-full flex-col">
        <Renderer
          slide={slide}
          theme={theme}
          reduced={reduced}
          onRestart={onRestart}
          restartLabel={restartLabel}
          me={me}
        />
      </div>
    </div>
  );
}
