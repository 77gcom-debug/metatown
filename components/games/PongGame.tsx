"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const W = 520;
const H = 320;
const WIN_SCORE = 7;

type Variant = "tt" | "badminton";

export default function PongGame({ variant }: { variant: Variant }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [player, setPlayer] = useState(0);
  const [ai, setAi] = useState(0);
  const [over, setOver] = useState(false);
  const paddleH = variant === "badminton" ? 82 : 68;
  const playerRef = useRef(H / 2);
  const aiRef = useRef(H / 2);
  const scoresRef = useRef({ player: 0, ai: 0 });
  const overRef = useRef(false);
  const restartRef = useRef<() => void>(() => {});

  const restart = useCallback(() => {
    scoresRef.current = { player: 0, ai: 0 };
    overRef.current = false;
    setPlayer(0);
    setAi(0);
    setOver(false);
  }, []);
  restartRef.current = restart;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const gravity = variant === "badminton" ? 380 : 0;
    const drag = variant === "badminton" ? 0.992 : 1;
    const baseSpeed = variant === "badminton" ? 250 : 330;

    const ball = { x: W / 2, y: H / 2, vx: baseSpeed, vy: 90, r: variant === "badminton" ? 5 : 6 };

    const serve = (dir: 1 | -1) => {
      ball.x = W / 2;
      ball.y = H / 2 + (Math.random() * 80 - 40);
      ball.vx = baseSpeed * dir;
      ball.vy = (Math.random() * 160 - 80);
    };

    const point = (who: "player" | "ai") => {
      scoresRef.current[who] += 1;
      setPlayer(scoresRef.current.player);
      setAi(scoresRef.current.ai);
      if (scoresRef.current[who] >= WIN_SCORE) {
        overRef.current = true;
        setOver(true);
      } else {
        serve(who === "player" ? 1 : -1);
      }
    };

    let raf = 0;
    let last = performance.now();

    const step = (time: number) => {
      const dt = Math.min(0.033, (time - last) / 1000);
      last = time;

      if (!overRef.current) {
        ball.vy += gravity * dt;
        ball.vx *= drag;
        ball.vy *= drag;
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;

        if (ball.y < ball.r) {
          ball.y = ball.r;
          ball.vy = Math.abs(ball.vy);
        }
        if (ball.y > H - ball.r) {
          ball.y = H - ball.r;
          ball.vy = -Math.abs(ball.vy);
        }

        const px = 24;
        const ax = W - 24;
        if (ball.vx < 0 && ball.x - ball.r <= px + 5 && ball.x > px - 12) {
          if (Math.abs(ball.y - playerRef.current) < paddleH / 2 + ball.r) {
            ball.x = px + 5 + ball.r;
            ball.vx = Math.abs(ball.vx) * 1.05;
            ball.vy += (ball.y - playerRef.current) * 4;
          }
        }
        if (ball.vx > 0 && ball.x + ball.r >= ax - 5 && ball.x < ax + 12) {
          if (Math.abs(ball.y - aiRef.current) < paddleH / 2 + ball.r) {
            ball.x = ax - 5 - ball.r;
            ball.vx = -Math.abs(ball.vx) * 1.05;
            ball.vy += (ball.y - aiRef.current) * 4;
          }
        }

        const target = ball.vx > 0 ? ball.y : H / 2;
        const aiSpeed = variant === "badminton" ? 250 : 300;
        aiRef.current += Math.max(-aiSpeed * dt, Math.min(aiSpeed * dt, target - aiRef.current));
        aiRef.current = Math.max(paddleH / 2, Math.min(H - paddleH / 2, aiRef.current));

        if (ball.x < -20) point("ai");
        if (ball.x > W + 20) point("player");
      }

      ctx.fillStyle = variant === "badminton" ? "#f0fdf4" : "#eff6ff";
      ctx.fillRect(0, 0, W, H);

      if (variant === "badminton") {
        ctx.fillStyle = "rgba(15, 118, 110, 0.18)";
        ctx.fillRect(W / 2 - 1, 0, 2, H);
        ctx.strokeStyle = "rgba(15, 118, 110, 0.35)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, H - 24);
        ctx.lineTo(W, H - 24);
        ctx.stroke();
      }

      ctx.fillStyle = variant === "badminton" ? "#7c3aed" : "#dc2626";
      ctx.beginPath();
      ctx.roundRect(24 - 5, playerRef.current - paddleH / 2, 10, paddleH, 5);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(W - 24 - 5, aiRef.current - paddleH / 2, 10, paddleH, 5);
      ctx.fill();

      ctx.fillStyle = variant === "badminton" ? "#0f766e" : "#f59e0b";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#334155";
      ctx.font = "800 22px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${scoresRef.current.player}`, W / 2 - 30, 34);
      ctx.fillText(`${scoresRef.current.ai}`, W / 2 + 30, 34);

      if (overRef.current) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 24px system-ui, sans-serif";
        ctx.fillText(scoresRef.current.player > scoresRef.current.ai ? "YOU WIN!" : "YOU LOSE", W / 2, H / 2);
        ctx.font = "600 12px system-ui, sans-serif";
        ctx.fillText("다시 시작을 눌러주세요", W / 2, H / 2 + 26);
      }

      raf = requestAnimationFrame(step);
    };

    const move = (clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const y = ((clientY - rect.top) / rect.height) * H;
      playerRef.current = Math.max(paddleH / 2, Math.min(H - paddleH / 2, y));
    };

    const onPointer = (event: PointerEvent) => move(event.clientY);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowUp" || event.key === "ArrowDown") event.preventDefault();
      if (overRef.current && event.key.toLowerCase() === "r") restartRef.current();
      const delta = event.key === "ArrowUp" ? -28 : event.key === "ArrowDown" ? 28 : 0;
      if (delta) playerRef.current = Math.max(paddleH / 2, Math.min(H - paddleH / 2, playerRef.current + delta));
    };
    canvas.addEventListener("pointermove", onPointer);
    window.addEventListener("keydown", onKey);

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointermove", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [paddleH, variant, restart]);

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>나 <b>{player}</b></span>
        <span>AI <b>{ai}</b></span>
        <span>{WIN_SCORE}점 선취</span>
      </div>
      <canvas ref={canvasRef} className="mg-canvas mg-wide" style={{ width: W, height: H }} />
      <button className="mt-btn" onClick={restart}>
        다시 시작
      </button>
      {over && <p className="mg-note">R 키로도 다시 시작할 수 있습니다</p>}
    </div>
  );
}
