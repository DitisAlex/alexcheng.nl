import React, { useCallback, useEffect, useRef, useState } from "react";
import Head from "next/head";
import Lockscreen from "../../components/cynthia/Lockscreen";
import WrappedStories from "../../components/cynthia/WrappedStories";
import GiftReveal from "../../components/cynthia/GiftReveal";
import WordQuiz from "../../components/cynthia/WordQuiz";
import { decryptAsset, decryptWrapped, openGate } from "../../lib/wrappedCrypto";
import { getTheme } from "../../components/cynthia/wrapped/theme";

// Private year recap. The data (and music) ship encrypted in public/wrapped/;
// two locks: the passcode opens the word quiz, passcode + word open the data.
const PAYLOAD_URL = "/wrapped/2026.enc.json";
const VOLUME = 0.6;
const SITE = "https://www.alexcheng.nl";
// Page background behind the iPhone status bar / toolbar, per screen.
// Must match the edge colour in Lockscreen (.ls-edge), WordQuiz and GiftReveal.
const LOCK_BG = { color: "#d4869b", image: "none" };
const PLUM_BG = { color: "#1c0512", image: "none" };

// Notify Alex (via /api/wrapped-ping) once per event per visit.
// Visiting /cynthia?noping=1 once turns pings off on that device (for his own testing).
const sent = new Set();
const ping = (event) => {
  try {
    if (sent.has(event) || localStorage.getItem("wrapped-noping") === "1") return;
    sent.add(event);
    fetch("/api/wrapped-ping", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ event }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // never break the page over a notification
  }
};

// 0.1s of silence: played inside the first tap so iOS Safari allows this
// audio element to play the real song later without another tap.
const silentWav = () => {
  const n = 4410;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 44100, true); v.setUint32(28, 88200, true); v.setUint16(32, 2, true);
  v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
};

const Wrapped = () => {
  const [quiz, setQuiz] = useState(null);
  const [quizDone, setQuizDone] = useState(false);
  const [data, setData] = useState(null);
  const [unlocked, setUnlocked] = useState(false);
  const [showStories, setShowStories] = useState(false);
  const [giftDone, setGiftDone] = useState(false);
  const [hasMusic, setHasMusic] = useState(false);
  const [muted, setMuted] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const audioRef = useRef(null);
  const primed = useRef(false);
  const mutedRef = useRef(false);
  const wrongCount = useRef(0);
  const wrongWords = useRef(0);
  const payloadRef = useRef(null);
  const passRef = useRef("");
  // iOS only opens the keyboard for focus() inside a tap. The 6th passcode tap
  // focuses this hidden input; the quiz then takes the focus with the keyboard still up.
  const keeperRef = useRef(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("noping")) {
      if (params.get("noping") === "0") localStorage.removeItem("wrapped-noping");
      else localStorage.setItem("wrapped-noping", "1");
      window.history.replaceState(null, "", window.location.pathname);
    }
    ping("open");
  }, []);

  // Create the audio element once and prime it on the first tap anywhere.
  useEffect(() => {
    const audio = new Audio();
    audio.loop = true;
    audio.preload = "auto";
    audio.setAttribute("playsinline", "");
    audioRef.current = audio;
    const prime = () => {
      if (primed.current) return;
      primed.current = true;
      audio.src = silentWav();
      audio.play().then(() => audio.pause()).catch(() => {});
    };
    // If autoplay was still refused, any later tap starts the song.
    const retry = () => {
      if (audio.dataset.ready === "1" && audio.paused && !mutedRef.current) audio.play().catch(() => {});
    };
    window.addEventListener("pointerdown", prime, { capture: true });
    window.addEventListener("keydown", prime, { capture: true });
    window.addEventListener("pointerup", retry, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", prime, { capture: true });
      window.removeEventListener("keydown", prime, { capture: true });
      window.removeEventListener("pointerup", retry, { capture: true });
      audio.pause();
    };
  }, []);

  const startMusic = useCallback(async (payload, key) => {
    if (!payload.music) return;
    try {
      const bytes = await fetch(payload.music.url).then((r) => r.arrayBuffer());
      const plain = await decryptAsset(key, payload.music.iv, bytes);
      const audio = audioRef.current;
      audio.src = URL.createObjectURL(new Blob([plain], { type: payload.music.type }));
      audio.dataset.ready = "1";
      audio.volume = 0;
      setHasMusic(true);
      if (mutedRef.current) return;
      await audio.play();
      // Gentle fade-in.
      let vol = 0;
      const fade = setInterval(() => {
        vol = Math.min(VOLUME, vol + 0.04);
        audio.volume = vol;
        if (vol >= VOLUME) clearInterval(fade);
      }, 120);
    } catch {
      // Autoplay refused or asset missing: the retry listener / mute button handles it.
      if (audioRef.current) audioRef.current.volume = VOLUME;
    }
  }, []);

  const tryCode = useCallback(
    async (code) => {
      const touch = window.matchMedia?.("(pointer: coarse)").matches;
      if (touch) keeperRef.current?.focus({ preventScroll: true });
      try {
        const payload = await fetch(PAYLOAD_URL, { cache: "no-store" }).then((r) => r.json());
        const gate = await openGate(payload, code);
        if (!gate?.quiz?.numbers?.length) {
          keeperRef.current?.blur();
          wrongCount.current += 1;
          if (wrongCount.current === 3) ping("wrong");
          return false;
        }
        payloadRef.current = payload;
        passRef.current = code;
        ping("unlock");
        setQuiz(gate.quiz);
        return true;
      } catch {
        keeperRef.current?.blur();
        return false;
      }
    },
    []
  );

  const tryWord = useCallback(
    async (word) => {
      try {
        const payload = payloadRef.current;
        const result = await decryptWrapped(payload, passRef.current, word);
        if (!result) {
          wrongWords.current += 1;
          if (wrongWords.current === 3) ping("wrongword");
          return false;
        }
        ping("solved");
        setData(result.data);
        startMusic(payload, result.key);
        return true;
      } catch {
        return false;
      }
    },
    [startMusic]
  );

  // Paint html/body in the current screen's colour so Safari's bars and the
  // overscroll area never show white.
  const slide = data?.slides?.[slideIndex];
  const pageBg = !unlocked ? LOCK_BG : !giftDone || !slide ? PLUM_BG : { color: getTheme(slide.theme).bg, image: "none" };
  useEffect(() => {
    const els = [document.documentElement, document.body];
    els.forEach((el) => {
      el.style.setProperty("background-color", pageBg.color, "important");
      el.style.setProperty("background-image", pageBg.image, "important");
      el.style.backgroundAttachment = "fixed";
      el.style.overscrollBehavior = "none";
    });
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", pageBg.color);
  }, [pageBg.color, pageBg.image]);
  useEffect(
    () => () =>
      [document.documentElement, document.body].forEach((el) => {
        el.style.backgroundColor = "";
        el.style.backgroundImage = "";
        el.style.backgroundAttachment = "";
        el.style.overscrollBehavior = "";
      }),
    []
  );

  const toggleMute = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    audio.muted = next;
    if (!next) {
      audio.volume = VOLUME;
      if (audio.paused) audio.play().catch(() => {});
    }
  };

  return (
    <>
      <Head>
        <title>💌 Ons 2026</title>
        <link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>💗</text></svg>" />
        <meta name="robots" content="noindex, nofollow" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#d4869b" />
        {/* Before React runs: no white page behind Safari's bars. */}
        <style>{`html,body{background:#d4869b!important;overscroll-behavior:none}`}</style>
        <meta name="description" content="Een cadeautje voor jou. Alleen te openen met onze code." />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={`${SITE}/cynthia`} />
        <meta property="og:title" content="💌 Ons 2026" />
        <meta property="og:description" content="Een cadeautje voor jou. Alleen te openen met onze code." />
        <meta property="og:image" content={`${SITE}/og/ons-2026.png`} />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content="Ons 2026, een cadeautje" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content={`${SITE}/og/ons-2026.png`} />
      </Head>
      {data && showStories ? <WrappedStories data={data} onSlide={(i, n) => {
            setSlideIndex(i);
            if (n > 1 && i >= n - 2) ping("end");
          }} /> : null}
      {data && !giftDone ? (
        <GiftReveal onReveal={() => setShowStories(true)} onDone={() => setGiftDone(true)} />
      ) : null}
      {/* Full-bleed colour layer that reaches under Safari's status bar and toolbar. */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          left: 0,
          right: 0,
          top: "-30vh",
          bottom: "-30vh",
          zIndex: 0,
          pointerEvents: "none",
          backgroundColor: pageBg.color,
          backgroundImage: pageBg.image,
        }}
      />
      <input
        ref={keeperRef}
        aria-hidden="true"
        tabIndex={-1}
        readOnly
        style={{ position: "fixed", top: 0, left: 0, width: 1, height: 1, opacity: 0, fontSize: 16, border: 0, padding: 0, pointerEvents: "none" }}
      />
      {quiz && !quizDone ? (
        <WordQuiz numbers={quiz.numbers} onSubmit={tryWord} onDone={() => setQuizDone(true)} />
      ) : null}
      {!unlocked ? <Lockscreen length={6} onSubmit={tryCode} onUnlocked={() => setUnlocked(true)} /> : null}
      {unlocked && hasMusic && (
        <button
          type="button"
          onClick={toggleMute}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={muted ? "Muziek aan" : "Muziek uit"}
          className="wrapped-mute"
        >
          {muted ? "🔇" : "🔊"}
        </button>
      )}
      <style jsx>{`
        .wrapped-mute {
          position: fixed;
          z-index: 1100;
          top: max(30px, calc(env(safe-area-inset-top) + 22px));
          right: 16px;
          width: 40px;
          height: 40px;
          border-radius: 9999px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          line-height: 1;
          background: rgba(0, 0, 0, 0.28);
          -webkit-backdrop-filter: blur(10px);
          backdrop-filter: blur(10px);
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.18);
          text-transform: none;
          padding: 0;
          border: 0;
          cursor: pointer;
        }
      `}</style>
    </>
  );
};

export default Wrapped;
