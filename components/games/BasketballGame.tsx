"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

// 농구 — 골대를 정면에서 바라보는 1인칭 자유투. 파워를 맞춰 슛, 라운드마다 골대가 더 빠르게 움직인다.
const W = 420;
const H = 460;
const CX = W / 2;
const FLOOR_Y = 420;
const PPM = 88; // 미터 → 픽셀
const RIM_H = 3.05;
const RELEASE_H = 1.2;
const DIST = 4.6;
const GRAVITY = 9.8;
const ANGLE = (52 * Math.PI) / 180;
const GAME_SECONDS = 60;
const MAX_ROUND = 5;
const HEIGHT_TOL = 0.22;
const RIM_RADIUS = 0.2;

const ROUND_NAMES = ["연습", "아마추어", "프로", "올스타", "챔피언"];

type Phase = "ready" | "play" | "over";
type Shot = { active: boolean; t: number; vx: number; vy: number; evaluated: boolean; made: boolean };

const freshShot = (): Shot => ({ active: false, t: 0, vx: 0, vy: 0, evaluated: false, made: false });

export default function BasketballGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(1);
  const [timeLeft, setTimeLeft] = useState(GAME_SECONDS);
  const [best, setBest] = useState(0);
  const [message, setMessage] = useState("파워 게이지가 초록 구간일 때 슛!");

  const phaseRef = useRef<Phase>("ready");
  const powerRef = useRef(0.35);
  const powerDirRef = useRef(1);
  const shotRef = useRef<Shot>(freshShot());
  const rimRef = useRef({ phase: 0, offset: 0, height: 0 });
  const scoreRef = useRef(0);
  const roundRef = useRef(1);
  const elapsedRef = useRef(0);
  const shownSecRef = useRef(GAME_SECONDS);
  const flashRef = useRef(0);
  const lastRef = useRef(0);

  const shootRef = useRef<() => void>(() => {});

  useEffect(() => {
    setBest(readBest("basketball"));
  }, []);

  const roundAmp = () => Math.min(0.4, 0.16 + roundRef.current * 0.045);
  const roundSpeed = () => 0.5 + roundRef.current * 0.12;

  const start = () => {
    phaseRef.current = "play";
    setPhase("play");
    scoreRef.current = 0;
    setScore(0);
    roundRef.current = 1;
    setRound(1);
    elapsedRef.current = 0;
    shownSecRef.current = GAME_SECONDS;
    setTimeLeft(GAME_SECONDS);
    powerRef.current = 0.35;
    powerDirRef.current = 1;
    shotRef.current = freshShot();
    rimRef.current = { phase: 0, offset: 0, height: 0 };
    flashRef.current = 0;
    setMessage("골대를 보고 파워를 맞춰 슛하세요!");
  };

  const shoot = () => {
    if (phaseRef.current === "ready") {
      start();
      return;
    }
    if (phaseRef.current !== "play" || shotRef.current.active) return;
    const power = powerRef.current;
    const speed = 5.8 + power * 4.6;
    shotRef.current = {
      active: true,
      t: 0,
      vx: Math.cos(ANGLE) * speed,
      vy: Math.sin(ANGLE) * speed,
      evaluated: false,
      made: false,
    };
    setMessage("슛!");
  };
  shootRef.current = shoot;

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);

    const finish = () => {
      if (phaseRef.current !== "play") return;
      phaseRef.current = "over";
      setPhase("over");
      setBest(saveBest("basketball", scoreRef.current));
      setMessage("경기 종료!");
    };

    const scorePoint = () => {
      scoreRef.current += 1;
      setScore(scoreRef.current);
      flashRef.current = 0.7;
      const nextRound = Math.min(MAX_ROUND, 1 + Math.floor(scoreRef.current / 5));
      if (nextRound !== roundRef.current) {
        roundRef.current = nextRound;
        setRound(nextRound);
        setMessage(`라운드 ${nextRound} — ${ROUND_NAMES[nextRound - 1]}! 골대가 더 빨라집니다`);
      } else {
        setMessage("들어갔습니다! 🔥");
      }
    };

    const rimY = () => FLOOR_Y - (RIM_H + rimRef.current.height) * PPM;
    const rimX = () => CX + rimRef.current.offset * PPM;

    const draw = () => {
      // 체육관 벽
      const wall = context.createLinearGradient(0, 0, 0, FLOOR_Y);
      wall.addColorStop(0, "#dbeafe");
      wall.addColorStop(0.6, "#eef2f7");
      wall.addColorStop(1, "#f8fafc");
      context.fillStyle = wall;
      context.fillRect(0, 0, W, FLOOR_Y);

      // 관중석 느낌의 가로 띠
      context.fillStyle = "rgba(148, 163, 184, 0.16)";
      for (let i = 0; i < 6; i += 1) context.fillRect(0, 18 + i * 26, W, 9);

      // 바닥
      context.fillStyle = "#d9a066";
      context.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
      context.strokeStyle = "rgba(255, 255, 255, 0.8)";
      context.lineWidth = 2;
      context.beginPath();
      context.ellipse(CX, FLOOR_Y + 26, 150, 18, 0, Math.PI, Math.PI * 2);
      context.stroke();

      const hx = rimX();
      const hy = rimY();

      // 이동 레일
      context.strokeStyle = "#334155";
      context.lineWidth = 6;
      context.beginPath();
      context.moveTo(20, 30);
      context.lineTo(W - 20, 30);
      context.stroke();
      context.fillStyle = "#64748b";
      context.beginPath();
      context.roundRect(hx - 14, 22, 28, 12, 4);
      context.fill();
      context.strokeStyle = "#334155";
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(hx, 34);
      context.lineTo(hx, 52);
      context.stroke();

      // 백보드
      context.fillStyle = "rgba(248, 250, 252, 0.95)";
      context.strokeStyle = "#94a3b8";
      context.lineWidth = 3;
      context.beginPath();
      context.roundRect(hx - 66, hy - 96, 132, 92, 4);
      context.fill();
      context.stroke();
      context.strokeStyle = "#ef4444";
      context.lineWidth = 2.5;
      context.strokeRect(hx - 26, hy - 62, 52, 44);

      // 림 + 네트
      context.strokeStyle = "#f97316";
      context.lineWidth = 5;
      context.beginPath();
      context.ellipse(hx, hy, 26, 7, 0, 0, Math.PI * 2);
      context.stroke();

      context.strokeStyle = "rgba(255, 255, 255, 0.9)";
      context.lineWidth = 1;
      for (let i = 0; i <= 7; i += 1) {
        const topX = hx - 24 + (48 / 7) * i;
        const bottomX = hx - 14 + (28 / 7) * i;
        context.beginPath();
        context.moveTo(topX, hy + 3);
        context.lineTo(bottomX, hy + 34);
        context.stroke();
      }
      for (let j = 1; j <= 2; j += 1) {
        const y = hy + j * 12;
        context.beginPath();
        context.moveTo(hx - 22, y);
        context.lineTo(hx + 22, y);
        context.stroke();
      }

      // 공
      const shot = shotRef.current;
      if (!shot.active) {
        // 손에 든 공 — 정면에서 바라본 1인칭 시점
        context.fillStyle = "rgba(15, 23, 42, 0.18)";
        context.beginPath();
        context.ellipse(CX, FLOOR_Y + 8, 30, 9, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#fde68a";
        context.beginPath();
        context.ellipse(CX - 26, FLOOR_Y - 52, 11, 14, 0.3, 0, Math.PI * 2);
        context.ellipse(CX + 26, FLOOR_Y - 52, 11, 14, -0.3, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#f97316";
        context.beginPath();
        context.arc(CX, FLOOR_Y - 72, 26, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "rgba(120, 53, 15, 0.85)";
        context.lineWidth = 2;
        context.beginPath();
        context.arc(CX, FLOOR_Y - 72, 26, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.moveTo(CX - 26, FLOOR_Y - 72);
        context.lineTo(CX + 26, FLOOR_Y - 72);
        context.moveTo(CX, FLOOR_Y - 98);
        context.lineTo(CX, FLOOR_Y - 46);
        context.stroke();
      } else {
        const h = RELEASE_H + shot.vy * shot.t - 0.5 * GRAVITY * shot.t * shot.t;
        const p = Math.min(1.2, (shot.vx * shot.t) / DIST);
        const scale = Math.max(0.35, 1 - p * 0.62);
        const bx = CX;
        const by = FLOOR_Y - h * PPM;
        // 바닥 그림자
        context.fillStyle = `rgba(15, 23, 42, ${0.2 - p * 0.12})`;
        context.beginPath();
        context.ellipse(bx, FLOOR_Y + 6, 18 * scale, 6 * scale, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#f97316";
        context.beginPath();
        context.arc(bx, by, 15 * scale, 0, Math.PI * 2);
        context.fill();
        context.strokeStyle = "rgba(120, 53, 15, 0.85)";
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(bx, by, 15 * scale, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.moveTo(bx - 15 * scale, by);
        context.lineTo(bx + 15 * scale, by);
        context.moveTo(bx, by - 15 * scale);
        context.lineTo(bx, by + 15 * scale);
        context.stroke();
      }

      // 성공 이펙트
      if (flashRef.current > 0) {
        context.globalAlpha = Math.min(1, flashRef.current * 1.6);
        context.fillStyle = "#16a34a";
        context.font = "900 24px system-ui, sans-serif";
        context.textAlign = "center";
        context.fillText("SWISH! +1", hx, hy - 110);
        context.globalAlpha = 1;
        context.textAlign = "left";
      }

      // 파워 게이지
      const gx = 30;
      const gy = H - 40;
      const gw = W - 60;
      const gh = 16;
      context.fillStyle = "rgba(15, 23, 42, 0.85)";
      context.beginPath();
      context.roundRect(gx - 4, gy - 4, gw + 8, gh + 8, 10);
      context.fill();
      const gradient = context.createLinearGradient(gx, 0, gx + gw, 0);
      gradient.addColorStop(0, "#22c55e");
      gradient.addColorStop(0.6, "#eab308");
      gradient.addColorStop(1, "#ef4444");
      context.fillStyle = gradient;
      context.beginPath();
      context.roundRect(gx, gy, Math.max(6, gw * powerRef.current), gh, 8);
      context.fill();
      context.strokeStyle = "#ffffff";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(gx + gw * powerRef.current, gy - 3);
      context.lineTo(gx + gw * powerRef.current, gy + gh + 3);
      context.stroke();
      context.fillStyle = "#e2e8f0";
      context.font = "700 10px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText("POWER", CX, gy - 10);
      context.textAlign = "left";
    };

    let raf = 0;
    lastRef.current = performance.now();
    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - lastRef.current) / 1000);
      lastRef.current = time;

      if (phaseRef.current === "play") {
        elapsedRef.current += dt;
        const shown = Math.ceil(Math.max(0, GAME_SECONDS - elapsedRef.current));
        if (shown !== shownSecRef.current) {
          shownSecRef.current = shown;
          setTimeLeft(shown);
        }
        if (elapsedRef.current >= GAME_SECONDS) finish();

        // 골대가 레일 위를 좌우로(라운드 3부터는 위아래로도) 움직인다.
        const rim = rimRef.current;
        rim.phase += dt * roundSpeed();
        rim.offset = Math.sin(rim.phase) * roundAmp();
        rim.height =
          roundRef.current >= 3 ? Math.sin(rim.phase * 1.35) * (roundRef.current - 2) * 0.05 : 0;

        const shot = shotRef.current;
        if (!shot.active) {
          powerRef.current += powerDirRef.current * dt * (0.85 + roundRef.current * 0.18);
          if (powerRef.current > 1) {
            powerRef.current = 1;
            powerDirRef.current = -1;
          }
          if (powerRef.current < 0) {
            powerRef.current = 0;
            powerDirRef.current = 1;
          }
        } else {
          shot.t += dt;
          const h = RELEASE_H + shot.vy * shot.t - 0.5 * GRAVITY * shot.t * shot.t;
          const p = (shot.vx * shot.t) / DIST;

          if (!shot.evaluated && p >= 1) {
            shot.evaluated = true;
            const heightOk = Math.abs(h - (RIM_H + rim.height)) <= HEIGHT_TOL;
            const sideOk = Math.abs(rim.offset) <= RIM_RADIUS;
            shot.made = heightOk && sideOk;
            if (shot.made) scorePoint();
            else if (!heightOk) setMessage(h < RIM_H ? "파워가 부족했습니다" : "너무 강했습니다");
            else setMessage("골대가 움직여서 빗나갔습니다!");
          }

          if (shot.evaluated && shot.t > (shot.made ? 1.25 : 1.45)) {
            shotRef.current = freshShot();
          } else if (!shot.evaluated && (h < 0.3 || p > 1.35)) {
            setMessage("파워가 너무 약했습니다");
            shotRef.current = freshShot();
          } else if (shot.evaluated && h < 0.4 && shot.t > 1.1) {
            shotRef.current = freshShot();
          }
        }

        if (flashRef.current > 0) flashRef.current = Math.max(0, flashRef.current - dt);
      }

      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.key !== "Enter") return;
      event.preventDefault();
      if (event.repeat) return;
      shootRef.current();
    };
    window.addEventListener("keydown", onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>
          점수 <b>{score}</b>
        </span>
        <span>
          라운드 <b>{round}</b>
        </span>
        <span>
          남은 시간 <b>{timeLeft}초</b>
        </span>
        <span>
          최고 <b>{best}</b>
        </span>
      </div>

      <div className="mg-stairs">
        <canvas ref={canvasRef} style={{ width: W, height: H }} onClick={() => shootRef.current()} />
        {phase === "ready" && (
          <div className="mg-stairs-overlay">
            <b>🏀 자유투 (정면 시점)</b>
            <p>골대를 정면에서 바라봅니다. 파워 게이지가 알맞을 때 슛!</p>
            <p>라운드가 오를수록 골대가 더 빠르게 움직입니다.</p>
            <button className="mt-btn mt-btn-accent" onClick={start}>
              시작하기
            </button>
          </div>
        )}
        {phase === "over" && (
          <div className="mg-stairs-overlay">
            <b>🏀 경기 종료</b>
            <p>
              성공 <b>{score}</b>개 · 최고 라운드 {round}
            </p>
            <p>최고 기록 {best}개</p>
            <button className="mt-btn mt-btn-accent" onClick={start}>
              다시 하기
            </button>
          </div>
        )}
      </div>

      <div className="mg-stairs-pads">
        <button className="mg-pad bg-shoot" onClick={() => shootRef.current()} disabled={phase !== "play"}>
          슛!
        </button>
      </div>

      <p className="mg-note">{message} · Space/클릭으로 슛</p>
    </div>
  );
}
