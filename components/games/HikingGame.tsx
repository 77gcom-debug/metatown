"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

// 무한의 계단 스타일 — 좌/우 계단이 번갈아 내려오고, 발 앞에 왔을 때 맞는 방향키를 누른다.
const W = 360;
const H = 440;
const FEET_Y = Math.round(H * 0.64);
const STEP_H = 18;
const GAP = 120; // 계단 사이 간격(px)
const TOLERANCE = 46; // 판정 허용 범위(px)
const BASE_SPEED = 115;
const MAX_SPEED = 420;

type Side = -1 | 1;
type Stair = { y: number; side: Side };
type Phase = "ready" | "play" | "over";

export default function HikingGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(0);
  const [message, setMessage] = useState("← → 를 번갈아 눌러 계단을 오르세요");

  const phaseRef = useRef<Phase>("ready");
  const stairsRef = useRef<Stair[]>([]);
  const speedRef = useRef(BASE_SPEED);
  const nextSideRef = useRef<Side>(1);
  const scoreRef = useRef(0);
  const curSideRef = useRef<-1 | 1 | 0>(0);
  const jumpRef = useRef(0);
  const scrollRef = useRef(0);
  const lastRef = useRef(0);
  const graceRef = useRef(0);

  const gameOverRef = useRef<(reason: string) => void>(() => {});
  const pressRef = useRef<(dir: Side) => void>(() => {});

  useEffect(() => {
    setBest(readBest("hiking"));
  }, []);

  const gameOver = (reason: string) => {
    if (phaseRef.current !== "play") return;
    phaseRef.current = "over";
    setPhase("over");
    setMessage(reason);
    setBest(saveBest("hiking", scoreRef.current));
  };
  gameOverRef.current = gameOver;

  const start = () => {
    phaseRef.current = "play";
    setPhase("play");
    scoreRef.current = 0;
    setScore(0);
    speedRef.current = BASE_SPEED;
    curSideRef.current = 0;
    jumpRef.current = 0;
    nextSideRef.current = 1;
    graceRef.current = performance.now() + 350;
    stairsRef.current = [
      { y: FEET_Y - 160, side: -1 },
      { y: FEET_Y - 280, side: 1 },
      { y: FEET_Y - 400, side: -1 },
    ];
    setMessage("첫 계단이 다가옵니다!");
  };

  const press = (dir: Side) => {
    if (phaseRef.current === "ready") {
      start();
      return;
    }
    if (phaseRef.current !== "play") return;
    if (performance.now() < graceRef.current) return;

    const stairs = stairsRef.current;
    let idx = -1;
    let closest = Infinity;
    for (let i = 0; i < stairs.length; i += 1) {
      const d = Math.abs(stairs[i].y - FEET_Y);
      if (d <= TOLERANCE && d < closest) {
        closest = d;
        idx = i;
      }
    }

    if (idx < 0) {
      gameOver("발을 헛디뎠습니다! 계단이 발 앞에 왔을 때 누르세요");
      return;
    }
    if (stairs[idx].side !== dir) {
      gameOver("반대쪽 계단입니다! 방향을 확인하세요");
      return;
    }

    stairs.splice(idx, 1);
    scoreRef.current += 1;
    setScore(scoreRef.current);
    speedRef.current = Math.min(MAX_SPEED, BASE_SPEED + scoreRef.current * 9);
    curSideRef.current = dir;
    jumpRef.current = 1;
    setMessage(`${scoreRef.current}계단 통과! 점점 빨라집니다`);
  };
  pressRef.current = press;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const drawRange = (baseY: number, color: string, amp: number, phaseOffset: number) => {
      context.fillStyle = color;
      context.beginPath();
      context.moveTo(-60, baseY);
      for (let x = -60; x <= W + 60; x += 36) {
        const wave =
          Math.abs(Math.sin((x + phaseOffset) * 0.018)) * amp + Math.sin((x + phaseOffset) * 0.05) * 9;
        context.lineTo(x, baseY - wave);
      }
      context.lineTo(W + 60, H + 20);
      context.lineTo(-60, H + 20);
      context.closePath();
      context.fill();
    };

    const drawScene = () => {
      const scroll = scrollRef.current;

      const sky = context.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#7dd3fc");
      sky.addColorStop(0.55, "#e0f2fe");
      sky.addColorStop(1, "#f0fdfa");
      context.fillStyle = sky;
      context.fillRect(0, 0, W, H);

      context.fillStyle = "rgba(253, 224, 71, 0.92)";
      context.beginPath();
      context.arc(W - 56, 56, 24, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "rgba(255, 255, 255, 0.85)";
      for (let i = 0; i < 4; i += 1) {
        const span = W + 160;
        const cx = ((((i * 132 - scroll * 0.35) % span) + span) % span) - 80;
        const cy = 44 + ((i * 47) % 86);
        context.beginPath();
        context.ellipse(cx, cy, 32, 12, 0, 0, Math.PI * 2);
        context.ellipse(cx + 22, cy - 7, 22, 11, 0, 0, Math.PI * 2);
        context.fill();
      }

      drawRange(H * 0.94, "#99f6e4", 140, scroll * 0.4);
      drawRange(H * 1.05, "#5eead4", 100, scroll * 0.65 + 120);

      // 판정선
      context.strokeStyle = "rgba(13, 148, 136, 0.22)";
      context.setLineDash([6, 8]);
      context.beginPath();
      context.moveTo(10, FEET_Y + 2);
      context.lineTo(W - 10, FEET_Y + 2);
      context.stroke();
      context.setLineDash([]);

      for (const stair of stairsRef.current) {
        const left = stair.side === -1;
        const x0 = left ? W / 2 - 90 : W / 2 - 2;
        const width = 92;
        const near = Math.abs(stair.y - FEET_Y) <= TOLERANCE;

        context.fillStyle = near ? "#f59e0b" : "#a8a29e";
        context.beginPath();
        context.roundRect(x0, stair.y, width, STEP_H, 5);
        context.fill();
        context.fillStyle = near ? "#fbbf24" : "#e7e5e4";
        context.beginPath();
        context.roundRect(x0, stair.y - 6, width, 10, 5);
        context.fill();

        context.fillStyle = near ? "#7c2d12" : "#57534e";
        context.font = "800 13px system-ui, sans-serif";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(left ? "←" : "→", x0 + width / 2, stair.y + STEP_H / 2 + 1);
      }

      const jump = Math.max(0, jumpRef.current);
      const hop = Math.sin(Math.PI * jump) * 16;
      const charX = W / 2 + curSideRef.current * 46;
      const feet = FEET_Y - hop;

      context.fillStyle = "rgba(15, 23, 42, 0.18)";
      context.beginPath();
      context.ellipse(charX, FEET_Y + 4, 16, 5, 0, 0, Math.PI * 2);
      context.fill();

      context.fillStyle = "#0f766e";
      context.beginPath();
      context.roundRect(charX - 10, feet - 30, 20, 30, 7);
      context.fill();
      context.fillStyle = "#134e4a";
      context.beginPath();
      context.roundRect(charX - 13, feet - 24, 8, 16, 4);
      context.fill();

      context.fillStyle = "#fde68a";
      context.beginPath();
      context.arc(charX, feet - 42, 12, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = "#0f172a";
      context.beginPath();
      context.arc(charX - 4, feet - 44, 1.8, 0, Math.PI * 2);
      context.arc(charX + 4, feet - 44, 1.8, 0, Math.PI * 2);
      context.fill();

      context.textAlign = "left";
      context.textBaseline = "top";
    };

    let raf = 0;
    lastRef.current = performance.now();
    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastRef.current) / 1000);
      lastRef.current = time;

      if (phaseRef.current === "play") {
        const step = speedRef.current * dt;
        for (const stair of stairsRef.current) stair.y += step;

        for (const stair of stairsRef.current) {
          if (stair.y > FEET_Y + TOLERANCE) {
            gameOverRef.current("계단을 놓쳤습니다!");
            break;
          }
        }

        // 맨 위 계단이 화면에 들어오면 그 위에 GAP 간격으로 새 계단을 만든다.
        if (phaseRef.current === "play") {
          const stairs = stairsRef.current;
          const top = stairs[stairs.length - 1];
          if (!top || top.y >= 0) {
            const side = nextSideRef.current;
            nextSideRef.current = side === 1 ? -1 : 1;
            stairs.push({ y: (top ? top.y : 0) - GAP, side });
          }
        }

        if (jumpRef.current > 0) jumpRef.current = Math.max(0, jumpRef.current - dt / 0.24);
      }

      scrollRef.current += dt * 30;
      drawScene();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      pressRef.current(event.key === "ArrowLeft" ? -1 : 1);
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const restart = () => {
    phaseRef.current = "ready";
    setPhase("ready");
    setMessage("← → 를 번갈아 눌러 계단을 오르세요");
  };

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>
          계단 <b>{score}</b>
        </span>
        <span>
          속도 <b>{Math.round(speedRef.current)}</b>
        </span>
        <span>
          최고 <b>{best}</b>
        </span>
      </div>

      <div className="mg-stairs">
        <canvas ref={canvasRef} style={{ width: W, height: H }} />
        {phase === "ready" && (
          <div className="mg-stairs-overlay">
            <b>⛰️ 무한의 계단</b>
            <p>좌우 계단이 번갈아 내려옵니다.</p>
            <p>계단이 발 앞에 왔을 때 맞는 방향키를 누르세요!</p>
            <button className="mt-btn mt-btn-accent" onClick={start}>
              시작하기
            </button>
          </div>
        )}
        {phase === "over" && (
          <div className="mg-stairs-overlay">
            <b>🏔️ 등반 종료</b>
            <p>
              오른 계단 <b>{score}</b>개
            </p>
            <p>최고 기록 {best}개</p>
            <button className="mt-btn mt-btn-accent" onClick={start}>
              다시 오르기
            </button>
            <button className="mt-btn" onClick={restart}>
              처음으로
            </button>
          </div>
        )}
      </div>

      <div className="mg-stairs-pads">
        <button className="mg-pad" onClick={() => press(-1)} aria-label="왼쪽 계단">
          ←
        </button>
        <button className="mg-pad" onClick={() => press(1)} aria-label="오른쪽 계단">
          →
        </button>
      </div>

      <p className="mg-note">{message}</p>
    </div>
  );
}
