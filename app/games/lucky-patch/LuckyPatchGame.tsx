"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Gowun_Dodum, Jua, Nunito } from "next/font/google";
import { useGameLibraryTranslations } from "@/app/translation-engine";
import { interpolate } from "@/app/lib/utils";
import { drawClover } from "./clover";
import { generateMeadow, hitTest, type Meadow } from "./meadow";
import { Stopwatch, formatTime } from "./timer";
import { Bgm } from "./audio";
import { loadBest, loadMuted, saveBestIfBetter, saveMuted } from "./storage";
import styles from "./LuckyPatch.module.css";

const displayFont = Jua({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-lucky-display",
});
const bodyFont = Gowun_Dodum({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
  variable: "--font-lucky-body",
});

const fallbackFont = Nunito({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-lucky-fallback",
});

type Phase = "ready" | "playing" | "success" | "fail";

interface Point {
  x: number;
  y: number;
}

const GRASS = "#7FAF4E";
const RESIZE_DEBOUNCE_MS = 80;
const MAX_DPR = 3;

/** One block per `\n`-separated line, so each sentence wraps on its own. */
function Lines({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => (
        <span key={i} className={styles.line}>
          {line}
        </span>
      ))}
    </>
  );
}

function drawAnswerRing(ctx: CanvasRenderingContext2D, m: Meadow): void {
  const lucky = m.clovers[m.luckyIndex];
  if (!lucky) return;
  const r = lucky.size * 0.5 + 10;
  ctx.save();
  ctx.beginPath();
  ctx.arc(lucky.x, lucky.y, r, 0, Math.PI * 2);
  ctx.lineWidth = 7;
  ctx.strokeStyle = "rgba(0,0,0,0.25)";
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#F2C230";
  ctx.stroke();
  ctx.restore();
}

function drawMiss(ctx: CanvasRenderingContext2D, p: Point, m: Meadow): void {
  const s = Math.max(8, Math.min(m.width, m.height) * 0.02);
  ctx.save();
  ctx.lineCap = "round";
  for (const [w, color] of [
    [7, "rgba(255,255,255,0.9)"],
    [4, "#C8402E"],
  ] as const) {
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s);
    ctx.lineTo(p.x + s, p.y + s);
    ctx.moveTo(p.x + s, p.y - s);
    ctx.lineTo(p.x - s, p.y + s);
    ctx.stroke();
  }
  ctx.restore();
}

export default function LuckyPatchGame() {
  const { texts, activeLangCode } = useGameLibraryTranslations();

  const [phase, setPhase] = useState<Phase>("ready");
  const [result, setResult] = useState<{ ms: number; isNewBest: boolean } | null>(null);
  const [cardAtTop, setCardAtTop] = useState(false);
  // Stored settings are read after mount so the server render matches the first client render.
  const [muted, setMuted] = useState(false);
  const [best, setBest] = useState<number | null>(null);

  const meadowElRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const timerRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const bgmRef = useRef<Bgm | null>(null);
  const stopwatchRef = useRef(new Stopwatch());
  const meadowRef = useRef<Meadow | null>(null);
  const missRef = useRef<Point | null>(null);
  const rafRef = useRef(0);
  const phaseRef = useRef<Phase>("ready");

  const cssSize = useCallback(() => {
    const r = meadowElRef.current?.getBoundingClientRect();
    return {
      w: Math.max(1, Math.round(r?.width ?? 1)),
      h: Math.max(1, Math.round(r?.height ?? 1)),
    };
  }, []);

  /** Size the canvas backing store for devicePixelRatio. */
  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = cssSize();
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const bw = Math.round(w * dpr);
    const bh = Math.round(h * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
  }, [cssSize]);

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = GRASS;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const m = meadowRef.current;
    if (!m) return;

    // Logical coords (meadow size at generation) → canvas buffer. If the
    // container resizes mid-game, the same meadow is stretched to fit.
    ctx.setTransform(canvas.width / m.width, 0, 0, canvas.height / m.height, 0, 0);
    for (const c of m.clovers) drawClover(ctx, c);

    if (phaseRef.current === "fail") {
      drawAnswerRing(ctx, m);
      if (missRef.current) drawMiss(ctx, missRef.current, m);
    }
  }, []);

  const tick = useCallback(() => {
    const stopwatch = stopwatchRef.current;
    if (timerRef.current) timerRef.current.textContent = formatTime(stopwatch.elapsed());
    if (stopwatch.isRunning) rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startGame = useCallback(() => {
    // Start the music directly inside the click handler (mobile autoplay rules).
    bgmRef.current?.playFromStart();

    resizeCanvas();
    const { w, h } = cssSize();
    meadowRef.current = generateMeadow({ width: w, height: h, withLucky: true });
    missRef.current = null;
    phaseRef.current = "playing";
    setPhase("playing");
    setResult(null);
    render();

    stopwatchRef.current.start();
    tick();
  }, [cssSize, render, resizeCanvas, tick]);

  const endGame = useCallback(
    (outcome: "success" | "fail") => {
      const ms = stopwatchRef.current.stop();
      cancelAnimationFrame(rafRef.current);
      if (timerRef.current) timerRef.current.textContent = formatTime(ms);
      bgmRef.current?.stop();
      phaseRef.current = outcome;
      render();

      if (outcome === "success") {
        setResult({ ms, isNewBest: saveBestIfBetter(ms) });
        setBest(loadBest());
      } else {
        // Keep the answer ring uncovered: if the four-leaf clover is in the
        // lower half, show the card at the top.
        const m = meadowRef.current;
        const lucky = m?.clovers[m.luckyIndex];
        setCardAtTop(!!m && !!lucky && lucky.y > m.height / 2);
      }
      setPhase(outcome);
    },
    [render],
  );

  const handlePointerDown = (ev: React.PointerEvent<HTMLCanvasElement>) => {
    const m = meadowRef.current;
    if (phaseRef.current !== "playing" || !m || !ev.isPrimary) return;
    const r = ev.currentTarget.getBoundingClientRect();
    const p = {
      x: ((ev.clientX - r.left) / r.width) * m.width,
      y: ((ev.clientY - r.top) / r.height) * m.height,
    };
    const hit = hitTest(m, p.x, p.y);
    // Taps on stems or bare ground did not hit a clover, so ignore them.
    if (hit < 0) return;
    ev.preventDefault();
    if (hit === m.luckyIndex) {
      endGame("success");
    } else {
      missRef.current = p;
      endGame("fail");
    }
  };

  const toggleMute = () => {
    const bgm = bgmRef.current;
    const next = !muted;
    if (bgm) bgm.muted = next;
    saveMuted(next);
    setMuted(next);
  };

  // Audio and stored settings (client only)
  useEffect(() => {
    const bgm = new Bgm(loadMuted());
    bgmRef.current = bgm;
    setMuted(bgm.muted);
    setBest(loadBest());
    const stopwatch = stopwatchRef.current;
    return () => {
      cancelAnimationFrame(rafRef.current);
      stopwatch.stop();
      bgm.dispose();
      bgmRef.current = null;
    };
  }, []);

  // Canvas sizing; before the game starts, show a decorative meadow with no
  // four-leaf clover (no peeking).
  useEffect(() => {
    const el = meadowElRef.current;
    if (!el) return;
    const onResize = () => {
      resizeCanvas();
      if (phaseRef.current === "ready") {
        const { w, h } = cssSize();
        meadowRef.current = generateMeadow({ width: w, height: h, withLucky: false });
      }
      render();
    };
    onResize();

    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(onResize, RESIZE_DEBOUNCE_MS);
    });
    observer.observe(el);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [cssSize, render, resizeCanvas]);

  // Move focus to the card's button whenever a card appears.
  useEffect(() => {
    if (phase !== "playing") buttonRef.current?.focus({ preventScroll: true });
  }, [phase]);

  // Test hook for e2e tests (not in production builds)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as unknown as Record<string, unknown>;
    w.__luckyPatch = {
      get meadow() {
        return meadowRef.current;
      },
      get state() {
        return phaseRef.current;
      },
      hitTest: (x: number, y: number) =>
        meadowRef.current ? hitTest(meadowRef.current, x, y) : -1,
    };
    return () => {
      delete w.__luckyPatch;
    };
  }, []);

  const bestLine =
    best === null
      ? texts.luckyPatchNoRecord
      : interpolate(texts.luckyPatchBest, { time: formatTime(best) });

  const renderCard = () => {
    switch (phase) {
      case "ready":
        return (
          <>
            <h2>{texts.luckyPatchReadyTitle}</h2>
            <p>
              <Lines text={texts.luckyPatchReadyBody} />
            </p>
            <p className={styles.best}>{bestLine}</p>
            <button ref={buttonRef} className={styles.btn} type="button" onClick={startGame}>
              {texts.luckyPatchStart}
            </button>
          </>
        );
      case "success":
        return (
          <>
            {result?.isNewBest && <span className={styles.badge}>{texts.luckyPatchNewBest}</span>}
            <h2>{texts.luckyPatchSuccessTitle}</h2>
            <div className={styles.big}>{formatTime(result?.ms ?? 0)}</div>
            <p className={styles.best}>{bestLine}</p>
            <button ref={buttonRef} className={styles.btn} type="button" onClick={startGame}>
              {texts.luckyPatchRetry}
            </button>
          </>
        );
      case "fail":
        return (
          <>
            <h2>{texts.luckyPatchFailTitle}</h2>
            <p>
              <Lines text={texts.luckyPatchFailBody} />
            </p>
            <button ref={buttonRef} className={styles.btn} type="button" onClick={startGame}>
              {texts.luckyPatchRetry}
            </button>
          </>
        );
      default:
        return null;
    }
  };

  const overlayClass = [
    styles.overlay,
    phase === "fail" ? styles.reveal : "",
    phase === "fail" && cardAtTop ? styles.top : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={`${styles.root} ${displayFont.variable} ${bodyFont.variable} ${fallbackFont.variable}`}
      lang={activeLangCode}
      data-testid="lucky-patch"
    >
      <div className={styles.statusBar}>
        <div className={styles.timer} role="timer" aria-live="off">
          <span className={styles.timerLabel}>{texts.luckyPatchTimerLabel}</span>
          <span className={styles.timerValue} ref={timerRef}>
            {formatTime(0)}
          </span>
        </div>
        <div className={styles.actions}>
          <span className={styles.chance}>{texts.luckyPatchChance}</span>
          <button
            className={styles.mute}
            type="button"
            aria-pressed={muted}
            aria-label={muted ? texts.luckyPatchMuteOn : texts.luckyPatchMuteOff}
            onClick={toggleMute}
          >
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M11 5 6 9H3v6h3l5 4V5Z" />
              {muted ? (
                <>
                  <path d="m16 9 6 6" />
                  <path d="m22 9-6 6" />
                </>
              ) : (
                <>
                  <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                  <path d="M18.5 5.5a9 9 0 0 1 0 13" />
                </>
              )}
            </svg>
          </button>
        </div>
      </div>

      <div className={styles.meadow} ref={meadowElRef}>
        <canvas
          ref={canvasRef}
          className={styles.field}
          aria-label={texts.luckyPatchCanvasLabel}
          onPointerDown={handlePointerDown}
          onContextMenu={(ev) => ev.preventDefault()}
        />
        {phase !== "playing" && (
          <div className={overlayClass}>
            <div className={styles.card} aria-live="polite">
              {renderCard()}
            </div>
          </div>
        )}
      </div>

      <p className={styles.hint}>
        <Lines text={texts.luckyPatchHint} />
      </p>
    </div>
  );
}
