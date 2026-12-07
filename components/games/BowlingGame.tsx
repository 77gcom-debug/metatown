"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

const W = 440;
const H = 320;
const FRAMES = 10;

type Phase = "power" | "angle" | "roll" | "wait" | "done";

export default function BowlingGame() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<Phase>("power");
  const barRef = useRef(0);
  const powerRef = useRef(0);
  const angleRef = useRef(0.5);
  const frameRef = useRef(1);
  const scoreRef = useRef(0);
  const ballRef = useRef({ t: 0 });
  const pinsRef = useRef<{ x: number; y: number; up: boolean }[]>([]);
  const rollStartRef = useRef(0);
  const [phase, setPhase] = useState<Phase>("power");
  const [frame, setFrame] = useState(1);
  const [score, setScore] = useState(0);
  const [message, setMessage] = useState("파워를 맞춰 클릭하세요");
  const [best, setBest] = useState(0);

  useEffect(() => {
    setBest(readBest("bowling"));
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

    const resetPins = () => {
      const pins: { x: number; y: number; up: boolean }[] = [];
      for (let row = 0; row < 4; row += 1) {
        for (let i = 0; i <= row; i += 1) {
          pins.push({ x: W / 2 - row * 15 + i * 30, y: 70 + row * 26, up: true });
        }
      }
      pinsRef.current = pins;
    };
    resetPins();

    let raf = 0;
    let last = performance.now();
    let direction = 1;
    let nextAt = 0;

    const loop = (time: number) => {
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;

      const p = phaseRef.current;
      if (p === "power" || p === "angle") {
        barRef.current += direction * dt * 1.35;
        if (barRef.current > 1) {
          barRef.current = 1;
          direction = -1;
        }
        if (barRef.current < 0) {
          barRef.current = 0;
          direction = 1;
        }
      }

      if (p === "roll") {
        ballRef.current.t = Math.min(1, (time - rollStartRef.current) / 900);
        if (ballRef.current.t >= 1) {
          // 핀 처리
          const quality = 1 - Math.abs(angleRef.current - 0.5) * 2;
          const powerBonus = 1 - Math.abs(powerRef.current - 0.75) * 1.4;
          const raw = 10 * Math.max(0, Math.min(1, 0.3 + quality * 0.5 + powerBonus * 0.3));
          const knocked = Math.max(0, Math.min(10, Math.round(raw + (Math.random() * 2 - 1))));
          const standing = pinsRef.current.filter((pin) => pin.up);
          for (let i = 0; i < Math.min(knocked, standing.length); i += 1) {
            const index = Math.floor(Math.random() * standing.length);
            standing[index].up = false;
            standing.splice(index, 1);
          }
          scoreRef.current += knocked;
          setScore(scoreRef.current);
          setMessage(knocked === 10 ? "STRIKE!" : `${knocked}핀 쓰러뜨림`);
          nextAt = time + 1100;
          phaseRef.current = "wait";
          setPhase("wait");
        }
      }

      if (phaseRef.current === "wait" && time >= nextAt) {
        if (frameRef.current >= FRAMES) {
          phaseRef.current = "done";
          setPhase("done");
          setBest(saveBest("bowling", scoreRef.current));
        } else {
          frameRef.current += 1;
          setFrame(frameRef.current);
          resetPins();
          ballRef.current.t = 0;
          barRef.current = 0;
          direction = 1;
          phaseRef.current = "power";
          setPhase("power");
          setMessage("파워를 맞춰 클릭하세요");
        }
      }

      // 렌더
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.moveTo(W / 2 - 90, H);
      ctx.lineTo(W / 2 + 90, H);
      ctx.lineTo(W / 2 + 46, 40);
      ctx.lineTo(W / 2 - 46, 40);
      ctx.closePath();
      ctx.fill();

      for (const pin of pinsRef.current) {
        if (!pin.up) continue;
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ef4444";
        ctx.beginPath();
        ctx.arc(pin.x, pin.y - 3, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (phaseRef.current === "roll" || phaseRef.current === "wait") {
        const t = phaseRef.current === "wait" ? 1 : ballRef.current.t;
        const bx = W / 2 + (angleRef.current - 0.5) * 120 * t;
        const by = H - 30 - t * (H - 100);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.arc(bx, by, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#64748b";
        ctx.beginPath();
        ctx.arc(bx - 3, by - 3, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(bx + 3, by - 3, 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // 게이지
      if (phaseRef.current === "power" || phaseRef.current === "angle") {
        const isPower = phaseRef.current === "power";
        ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
        ctx.fillRect(30, H - 26, W - 60, 12);
        ctx.fillStyle = isPower ? "#b45309" : "#0f766e";
        ctx.fillRect(30, H - 26, (W - 60) * (isPower ? barRef.current : angleRef.current), 12);
        ctx.fillStyle = "#334155";
        ctx.font = "600 11px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(isPower ? "파워" : "각도", 30, H - 32);
      }

      if (phaseRef.current === "done") {
        ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 24px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`${scoreRef.current}점`, W / 2, H / 2);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const click = () => {
    if (phaseRef.current === "power") {
      powerRef.current = barRef.current;
      phaseRef.current = "angle";
      setPhase("angle");
      setMessage("각도를 맞춰 다시 클릭하세요");
    } else if (phaseRef.current === "angle") {
      angleRef.current = barRef.current;
      phaseRef.current = "roll";
      setPhase("roll");
      ballRef.current.t = 0;
      setMessage("굴러갑니다…");
      rollStartRef.current = performance.now();
    } else if (phaseRef.current === "done") {
      phaseRef.current = "power";
      frameRef.current = 1;
      scoreRef.current = 0;
      barRef.current = 0;
      ballRef.current.t = 0;
      setPhase("power");
      setFrame(1);
      setScore(0);
      setMessage("파워를 맞춰 클릭하세요");
    }
  };

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>프레임 <b>{frame}/10</b></span>
        <span>점수 <b>{score}</b></span>
        <span>최고 <b>{best || "-"}</b></span>
      </div>
      <canvas ref={canvasRef} className="mg-canvas" style={{ width: W, height: H }} />
      <p className="mg-note">{message}</p>
      <button className="mt-btn mt-btn-accent" onClick={click}>
        {phase === "power" ? "파워 결정" : phase === "angle" ? "각도 결정" : phase === "done" ? "다시 시작" : "…"}
      </button>
    </div>
  );
}
