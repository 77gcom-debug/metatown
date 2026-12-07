"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

const W = 440;
const H = 320;
const SHOTS = 10;

export default function BasketballGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const powerRef = useRef(0);
  const shotRef = useRef({ active: false, start: 0, duration: 700, success: false });
  const shotsRef = useRef(0);
  const scoreRef = useRef(0);
  const [shots, setShots] = useState(0);
  const [score, setScore] = useState(0);
  const [message, setMessage] = useState("파워가 초록 구간일 때 클릭!");
  const [best, setBest] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setBest(readBest("basketball"));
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

    const hoop = { x: 356, y: 108 };
    let raf = 0;
    let last = performance.now();
    let dir = 1;

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;

      const shot = shotRef.current;
      if (!shot.active) {
        powerRef.current += dir * dt * 1.1;
        if (powerRef.current > 1) {
          powerRef.current = 1;
          dir = -1;
        }
        if (powerRef.current < 0) {
          powerRef.current = 0;
          dir = 1;
        }
      }

      ctx.fillStyle = "#fff7ed";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#fed7aa";
      ctx.fillRect(0, H - 42, W, 42);

      // 골대
      ctx.fillStyle = "#e2e8f0";
      ctx.fillRect(hoop.x + 14, hoop.y - 46, 8, 74);
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(hoop.x, hoop.y, 22, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(249, 115, 22, 0.55)";
      ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i += 1) {
        ctx.beginPath();
        ctx.moveTo(hoop.x + i * 6, hoop.y);
        ctx.lineTo(hoop.x + i * 8, hoop.y + 26);
        ctx.stroke();
      }

      // 공
      const startX = 90;
      const startY = H - 60;
      let bx = startX;
      let by = startY;
      if (shot.active) {
        const t = Math.min(1, (time - shot.start) / shot.duration);
        bx = startX + (shot.success ? hoop.x - startX : hoop.x - 40) * t;
        by = startY + (hoop.y - startY) * t - Math.sin(t * Math.PI) * 190;
      }
      ctx.fillStyle = "#ea580c";
      ctx.beginPath();
      ctx.arc(bx, by, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#9a3412";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx - 12, by);
      ctx.lineTo(bx + 12, by);
      ctx.moveTo(bx, by - 12);
      ctx.lineTo(bx, by + 12);
      ctx.stroke();

      // 파워 게이지
      ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
      ctx.fillRect(30, 34, W - 60, 16);
      ctx.fillStyle = "rgba(34, 197, 94, 0.35)";
      ctx.fillRect(30 + (W - 60) * 0.58, 34, (W - 60) * 0.2, 16);
      ctx.fillStyle = "#ea580c";
      ctx.fillRect(30 + (W - 60) * powerRef.current - 2, 30, 4, 24);

      ctx.fillStyle = "#7c2d12";
      ctx.font = "700 12px system-ui, sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("파워", 30, 26);

      if (shot.active) {
        const t = (time - shot.start) / shot.duration;
        if (t >= 1) {
          shot.active = false;
          const gained = shot.success ? 2 : 0;
          scoreRef.current += gained;
          shotsRef.current += 1;
          setScore(scoreRef.current);
          setShots(shotsRef.current);
          if (shotsRef.current >= SHOTS) {
            setDone(true);
            setBest(saveBest("basketball", scoreRef.current));
            setMessage(`${scoreRef.current}점으로 종료!`);
          } else {
            setMessage(shot.success ? "성공! 다음 슛" : "아깝습니다. 다시!");
          }
        }
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const shoot = () => {
    if (done || shotRef.current.active) return;
    if (shotsRef.current >= SHOTS) return;
    const power = powerRef.current;
    const success = power >= 0.56 && power <= 0.8;
    if (power < 0.56) setMessage("힘이 부족했습니다");
    else if (power > 0.8) setMessage("너무 강했습니다");
    shotRef.current = { active: true, start: performance.now(), duration: 700, success };
  };

  const restart = () => {
    shotsRef.current = 0;
    scoreRef.current = 0;
    shotRef.current.active = false;
    setShots(0);
    setScore(0);
    setDone(false);
    setMessage("파워가 초록 구간일 때 클릭!");
  };

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>슛 <b>{shots}/{SHOTS}</b></span>
        <span>점수 <b>{score}</b></span>
        <span>최고 <b>{best || "-"}</b></span>
      </div>
      <canvas ref={canvasRef} className="mg-canvas" style={{ width: W, height: H }} />
      <p className="mg-note">{message}</p>
      <button className="mt-btn mt-btn-accent" onClick={done ? restart : shoot}>
        {done ? "다시 시작" : "슛!"}
      </button>
    </div>
  );
}
