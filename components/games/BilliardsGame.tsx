"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

const W = 520;
const H = 300;
const R = 9;
const MAX_SHOTS = 6;

type Ball = { x: number; y: number; vx: number; vy: number; color: string; active: boolean; cue?: boolean };

const POCKETS = [
  { x: 24, y: 24 },
  { x: W / 2, y: 20 },
  { x: W - 24, y: 24 },
  { x: 24, y: H - 24 },
  { x: W / 2, y: H - 20 },
  { x: W - 24, y: H - 24 },
];

export default function BilliardsGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<Ball[]>([]);
  const aimRef = useRef(-Math.PI / 4);
  const powerRef = useRef(0);
  const shotsRef = useRef(0);
  const pottedRef = useRef(0);
  const [shots, setShots] = useState(0);
  const [potted, setPotted] = useState(0);
  const [best, setBest] = useState(0);
  const [message, setMessage] = useState("마우스로 조준하고 클릭해 샷!");
  const [done, setDone] = useState(false);

  const resetTable = () => {
    ballsRef.current = [
      { x: 120, y: H / 2, vx: 0, vy: 0, color: "#f8fafc", active: true, cue: true },
      { x: 330, y: H / 2, vx: 0, vy: 0, color: "#facc15", active: true },
      { x: 370, y: H / 2 - 34, vx: 0, vy: 0, color: "#38bdf8", active: true },
      { x: 370, y: H / 2 + 34, vx: 0, vy: 0, color: "#f472b6", active: true },
      { x: 410, y: H / 2, vx: 0, vy: 0, color: "#a78bfa", active: true },
      { x: 410, y: H / 2 - 64, vx: 0, vy: 0, color: "#4ade80", active: true },
    ];
  };

  useEffect(() => {
    setBest(readBest("billiards"));
    resetTable();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf = 0;
    let last = performance.now();

    const loop = (time: number) => {
      const dt = Math.min(0.033, (time - last) / 1000);
      last = time;

      powerRef.current = (Math.sin(time / 420) + 1) / 2;

      const balls = ballsRef.current;
      const friction = 1 - 1.6 * dt;
      for (const ball of balls) {
        if (!ball.active) continue;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        ball.vx *= friction;
        ball.vy *= friction;
        if (Math.abs(ball.vx) < 3) ball.vx = 0;
        if (Math.abs(ball.vy) < 3) ball.vy = 0;

        if (ball.x < 40 + R) {
          ball.x = 40 + R;
          ball.vx = Math.abs(ball.vx) * 0.85;
        }
        if (ball.x > W - 40 - R) {
          ball.x = W - 40 - R;
          ball.vx = -Math.abs(ball.vx) * 0.85;
        }
        if (ball.y < 40 + R) {
          ball.y = 40 + R;
          ball.vy = Math.abs(ball.vy) * 0.85;
        }
        if (ball.y > H - 40 - R) {
          ball.y = H - 40 - R;
          ball.vy = -Math.abs(ball.vy) * 0.85;
        }
      }

      // 공끼리 충돌
      for (let i = 0; i < balls.length; i += 1) {
        for (let j = i + 1; j < balls.length; j += 1) {
          const a = balls[i];
          const b = balls[j];
          if (!a.active || !b.active) continue;
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy);
          if (dist === 0 || dist >= R * 2) continue;
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = R * 2 - dist;
          a.x -= nx * overlap * 0.5;
          a.y -= ny * overlap * 0.5;
          b.x += nx * overlap * 0.5;
          b.y += ny * overlap * 0.5;
          const va = a.vx * nx + a.vy * ny;
          const vb = b.vx * nx + b.vy * ny;
          const diff = va - vb;
          a.vx -= diff * nx;
          a.vy -= diff * ny;
          b.vx += diff * nx;
          b.vy += diff * ny;
        }
      }

      // 포켓
      for (const ball of balls) {
        if (!ball.active) continue;
        for (const pocket of POCKETS) {
          if (Math.hypot(ball.x - pocket.x, ball.y - pocket.y) < 20) {
            ball.active = false;
            if (ball.cue) {
              ball.active = true;
              ball.x = 120;
              ball.y = H / 2;
              ball.vx = 0;
              ball.vy = 0;
              setMessage("큐볼이 빠졌습니다. 다시 배치");
            } else {
              pottedRef.current += 1;
              setPotted(pottedRef.current);
              setMessage("포켓 성공!");
            }
            break;
          }
        }
      }

      const moving = balls.some((ball) => ball.active && (Math.abs(ball.vx) > 1 || Math.abs(ball.vy) > 1));
      if (!moving && shotsRef.current >= MAX_SHOTS && !done) {
        setDone(true);
        setBest(saveBest("billiards", pottedRef.current));
        setMessage(`종료! ${pottedRef.current}개 포켓`);
      }
      if (!moving && !done && balls.filter((ball) => ball.active && !ball.cue).length === 0) {
        setDone(true);
        setBest(saveBest("billiards", pottedRef.current));
        setMessage("모든 공을 넣었습니다!");
      }

      // 렌더
      ctx.fillStyle = "#0b3d2e";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#134e3a";
      ctx.fillRect(40, 40, W - 80, H - 80);
      ctx.strokeStyle = "#7c5a34";
      ctx.lineWidth = 14;
      ctx.strokeRect(36, 36, W - 72, H - 72);
      for (const pocket of POCKETS) {
        ctx.fillStyle = "#111827";
        ctx.beginPath();
        ctx.arc(pocket.x, pocket.y, 13, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const ball of balls) {
        if (!ball.active) continue;
        ctx.fillStyle = ball.color;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      const cue = balls.find((ball) => ball.cue && ball.active);
      if (cue && !moving) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
        ctx.setLineDash([6, 5]);
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cue.x, cue.y);
        ctx.lineTo(cue.x + Math.cos(aimRef.current) * 90, cue.y + Math.sin(aimRef.current) * 90);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.beginPath();
        ctx.arc(cue.x + Math.cos(aimRef.current) * 90, cue.y + Math.sin(aimRef.current) * 90, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // 파워
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.fillRect(40, H - 22, W - 80, 8);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(40, H - 22, (W - 80) * powerRef.current, 8);

      if (done) {
        ctx.fillStyle = "rgba(5, 8, 16, 0.55)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 24px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${pottedRef.current}개 성공`, W / 2, H / 2);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [done]);

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const cue = ballsRef.current.find((ball) => ball.cue && ball.active);
    if (!cue) return;
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    aimRef.current = Math.atan2(y - cue.y, x - cue.x);
  };

  const shoot = () => {
    if (done) {
      shotsRef.current = 0;
      pottedRef.current = 0;
      setShots(0);
      setPotted(0);
      setDone(false);
      setMessage("마우스로 조준하고 클릭해 샷!");
      resetTable();
      return;
    }
    const cue = ballsRef.current.find((ball) => ball.cue && ball.active);
    if (!cue) return;
    const moving = ballsRef.current.some((ball) => ball.active && (Math.abs(ball.vx) > 1 || Math.abs(ball.vy) > 1));
    if (moving || shotsRef.current >= MAX_SHOTS) return;
    const speed = 260 + powerRef.current * 470;
    cue.vx = Math.cos(aimRef.current) * speed;
    cue.vy = Math.sin(aimRef.current) * speed;
    shotsRef.current += 1;
    setShots(shotsRef.current);
    setMessage(`샷 ${shotsRef.current}/${MAX_SHOTS}`);
  };

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>샷 <b>{shots}/{MAX_SHOTS}</b></span>
        <span>포켓 <b>{potted}</b></span>
        <span>최고 <b>{best || "-"}</b></span>
      </div>
      <canvas
        ref={canvasRef}
        className="mg-canvas mg-wide"
        style={{ width: W, height: H }}
        onPointerMove={onPointerMove}
        onClick={shoot}
      />
      <p className="mg-note">{message}</p>
      <button className="mt-btn mt-btn-accent" onClick={shoot}>
        {done ? "다시 시작" : "샷!"}
      </button>
    </div>
  );
}
