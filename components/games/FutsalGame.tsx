"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

const W = 480;
const H = 300;
const KICKS = 10;

type Phase = "aim" | "shoot" | "wait" | "done";

export default function FutsalGame({ onScore }: { onScore?: (score: number, done: boolean) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onScoreRef = useRef(onScore);
  onScoreRef.current = onScore;
  const aimRef = useRef(0);
  const keeperRef = useRef(0);
  const phaseRef = useRef<Phase>("aim");
  const shotRef = useRef({ start: 0, goal: false });
  const kicksRef = useRef(0);
  const goalsRef = useRef(0);
  const [kicks, setKicks] = useState(0);
  const [goals, setGoals] = useState(0);
  const [message, setMessage] = useState("조준선을 골대 안으로 맞추고 클릭!");
  const [best, setBest] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    setBest(readBest("futsal"));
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
    let dir = 1;
    let waitUntil = 0;

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;

      if (phaseRef.current === "aim") {
        aimRef.current += dir * dt * 1.1;
        if (aimRef.current > 1) {
          aimRef.current = 1;
          dir = -1;
        }
        if (aimRef.current < -1) {
          aimRef.current = -1;
          dir = 1;
        }
      }

      if (phaseRef.current === "shoot" && time - shotRef.current.start > 750) {
        phaseRef.current = "wait";
        waitUntil = time + 900;
        const goal = shotRef.current.goal;
        if (goal) goalsRef.current += 1;
        kicksRef.current += 1;
        setGoals(goalsRef.current);
        setKicks(kicksRef.current);
        setMessage(goal ? "골입니다!" : "막혔습니다!");
        onScoreRef.current?.(goalsRef.current, false);
      }

      if (phaseRef.current === "wait" && time >= waitUntil) {
        if (kicksRef.current >= KICKS) {
          phaseRef.current = "done";
          setDone(true);
          setBest(saveBest("futsal", goalsRef.current));
          setMessage(`종료! ${goalsRef.current}골`);
          onScoreRef.current?.(goalsRef.current, true);
        } else {
          phaseRef.current = "aim";
          aimRef.current = 0;
          dir = 1;
          setMessage("다음 킥! 조준선을 맞추세요");
        }
      }

      ctx.fillStyle = "#dcfce7";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#86efac";
      ctx.fillRect(0, H - 90, W, 90);

      const goalX = 120;
      const goalY = 70;
      const goalW = 240;
      const goalH = 90;
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 6;
      ctx.strokeRect(goalX, goalY, goalW, goalH);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.lineWidth = 1;
      for (let x = goalX + 15; x < goalX + goalW; x += 15) {
        ctx.beginPath();
        ctx.moveTo(x, goalY);
        ctx.lineTo(x, goalY + goalH);
        ctx.stroke();
      }
      for (let y = goalY + 15; y < goalY + goalH; y += 15) {
        ctx.beginPath();
        ctx.moveTo(goalX, y);
        ctx.lineTo(goalX + goalW, y);
        ctx.stroke();
      }

      const aimX = goalX + goalW / 2 + aimRef.current * (goalW / 2 - 24);
      const keeperX = goalX + goalW / 2 + keeperRef.current * (goalW / 2 - 20);
      const keeperVisible = phaseRef.current !== "aim";

      ctx.fillStyle = "#15803d";
      ctx.fillRect(aimX - 2, goalY + goalH, 4, 40);
      ctx.beginPath();
      ctx.arc(aimX, goalY + goalH + 44, 5, 0, Math.PI * 2);
      ctx.fill();

      if (keeperVisible) {
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.roundRect(keeperX - 12, goalY + 32, 24, 52, 8);
        ctx.fill();
        ctx.fillStyle = "#fed7aa";
        ctx.beginPath();
        ctx.arc(keeperX, goalY + 24, 9, 0, Math.PI * 2);
        ctx.fill();
      }

      let ballX = W / 2;
      let ballY = H - 34;
      if (phaseRef.current === "shoot" || phaseRef.current === "wait") {
        const t = Math.min(1, (time - shotRef.current.start) / 750);
        ballX = W / 2 + (aimX - W / 2) * t;
        ballY = H - 34 - (H - 34 - (goalY + goalH - 8)) * t;
      }
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(ballX, ballY, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ballX, ballY, 9, 0, Math.PI * 2);
      ctx.stroke();

      if (phaseRef.current === "done") {
        ctx.fillStyle = "rgba(15, 23, 42, 0.5)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 24px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${goalsRef.current} / ${KICKS} 골`, W / 2, H / 2);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const kick = () => {
    if (phaseRef.current !== "aim") return;
    const keeper = Math.random() * 2 - 1;
    keeperRef.current = keeper;
    shotRef.current = { start: performance.now(), goal: Math.abs(aimRef.current - keeper) > 0.36 };
    phaseRef.current = "shoot";
    setMessage("슛!");
  };

  const restart = () => {
    kicksRef.current = 0;
    goalsRef.current = 0;
    aimRef.current = 0;
    phaseRef.current = "aim";
    setKicks(0);
    setGoals(0);
    setDone(false);
    setMessage("조준선을 골대 안으로 맞추고 클릭!");
  };

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>킥 <b>{kicks}/{KICKS}</b></span>
        <span>골 <b>{goals}</b></span>
        <span>최고 <b>{best || "-"}</b></span>
      </div>
      <canvas ref={canvasRef} className="mg-canvas" style={{ width: W, height: H }} />
      <p className="mg-note">{message}</p>
      <button className="mt-btn mt-btn-accent" onClick={done ? restart : kick}>
        {done ? "다시 시작" : "슛!"}
      </button>
    </div>
  );
}
