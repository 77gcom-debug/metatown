"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

// 볼링 — 정확도·파워·투구 특성이 매 경기 랜덤으로 배정되고, 그 능력치로 던진다.
const W = 440;
const H = 320;
const FRAMES = 10;

type Phase = "power" | "angle" | "roll" | "wait" | "done";

type Trait = {
  id: string;
  name: string;
  emoji: string;
  desc: string;
  curve: number; // 궤도 휘어짐 계수
  acc: number; // 정확도 보정
  pow: number; // 파워 보정
  gauge: number; // 게이지 속도 배율
};

const TRAITS: Trait[] = [
  { id: "twohand", name: "투핸드", emoji: "🙌", desc: "양손 투구 · 안정적인 파워, 살짝 휘는 궤도", curve: 0.3, acc: 4, pow: 14, gauge: 1.05 },
  { id: "straight", name: "스트레이트", emoji: "🎯", desc: "일자로만 던짐 · 정확도 최상, 커브 없음", curve: 0, acc: 20, pow: -4, gauge: 1.0 },
  { id: "curve", name: "커브", emoji: "🌀", desc: "공이 크게 휘어져 포켓으로 파고듭니다", curve: 1, acc: -6, pow: 0, gauge: 1.25 },
  { id: "power", name: "파워형", emoji: "💥", desc: "강속구 · 파워 최상, 정확도 낮음", curve: 0.15, acc: -16, pow: 26, gauge: 1.45 },
];

type Profile = { trait: Trait; accuracy: number; power: number };

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

function rollProfile(): Profile {
  const trait = TRAITS[Math.floor(Math.random() * TRAITS.length)];
  const accuracy = Math.round(Math.max(25, Math.min(98, rand(50, 82) + trait.acc)));
  const power = Math.round(Math.max(25, Math.min(98, rand(50, 82) + trait.pow)));
  return { trait, accuracy, power };
}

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
  const profileRef = useRef<Profile>({ trait: TRAITS[0], accuracy: 60, power: 60 });
  const [profile, setProfile] = useState<Profile>(profileRef.current);
  const [phase, setPhase] = useState<Phase>("power");
  const [frame, setFrame] = useState(1);
  const [score, setScore] = useState(0);
  const [message, setMessage] = useState("파워를 맞춰 클릭하세요");
  const [best, setBest] = useState(0);

  useEffect(() => {
    setBest(readBest("bowling"));
    const next = rollProfile();
    profileRef.current = next;
    setProfile(next);
    setMessage(`${next.trait.emoji} ${next.trait.name} 배정! 파워를 맞춰 클릭하세요`);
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
        barRef.current += direction * dt * 1.35 * profileRef.current.trait.gauge;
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
          // 배정된 정확도·파워·특성으로 결과를 계산한다.
          const mine = profileRef.current;
          const effectivePower = clamp01((mine.power / 100) * 0.55 + powerRef.current * 0.45);
          const lateral = (angleRef.current - 0.5) * 130 * (1 - mine.trait.curve * 0.55);
          const accuracyNoise = (Math.random() * 2 - 1) * (100 - mine.accuracy) * 0.5;
          const miss = Math.abs(lateral + accuracyNoise);
          const quality = clamp01(1 - miss / 48);
          const raw =
            quality * 6.2 +
            effectivePower * 4.2 +
            (Math.random() * 2 - 1) * ((100 - mine.accuracy) / 70);
          let knocked = Math.round(Math.max(0, Math.min(10, raw)));
          if (quality > 0.9 && effectivePower > 0.72) knocked = 10;

          const standing = pinsRef.current.filter((pin) => pin.up);
          for (let i = 0; i < Math.min(knocked, standing.length); i += 1) {
            const index = Math.floor(Math.random() * standing.length);
            standing[index].up = false;
            standing.splice(index, 1);
          }
          scoreRef.current += knocked;
          setScore(scoreRef.current);
          setMessage(
            knocked === 10
              ? `STRIKE! ${mine.trait.name} 투구 성공 🎳`
              : `${knocked}핀 쓰러뜨림 · ${mine.trait.name}${knocked === 0 ? " · 아쉽습니다" : ""}`
          );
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
          setMessage(`${profileRef.current.trait.emoji} ${profileRef.current.trait.name} · 파워를 맞춰 클릭하세요`);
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
        const trait = profileRef.current.trait;
        const t = phaseRef.current === "wait" ? 1 : ballRef.current.t;
        const lateralFull = (angleRef.current - 0.5) * 130 * (1 - trait.curve * 0.55);
        const ballAt = (progress: number) => {
          const hook = Math.sin(Math.PI * progress) * trait.curve * (angleRef.current - 0.5) * 60;
          return {
            x: W / 2 + lateralFull * progress + hook,
            y: H - 30 - progress * (H - 100),
          };
        };
        // 궤도 잔상 — 커브 특성일수록 휘는 모습이 보인다.
        for (let i = 1; i <= 5; i += 1) {
          const back = Math.max(0, t - i * 0.035);
          const pos = ballAt(back);
          ctx.fillStyle = `rgba(30, 41, 59, ${0.06 + (5 - i) * 0.02})`;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 9 - i, 0, Math.PI * 2);
          ctx.fill();
        }
        const pos = ballAt(t);
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#64748b";
        ctx.beginPath();
        ctx.arc(pos.x - 3, pos.y - 3, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pos.x + 3, pos.y - 3, 2, 0, Math.PI * 2);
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
      setMessage(`${profileRef.current.trait.name} 투구! 굴러갑니다…`);
      rollStartRef.current = performance.now();
    } else if (phaseRef.current === "done") {
      const next = rollProfile();
      profileRef.current = next;
      setProfile(next);
      phaseRef.current = "power";
      frameRef.current = 1;
      scoreRef.current = 0;
      barRef.current = 0;
      ballRef.current.t = 0;
      setPhase("power");
      setFrame(1);
      setScore(0);
      setMessage(`${next.trait.emoji} ${next.trait.name} 배정! 파워를 맞춰 클릭하세요`);
    }
  };

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>
          프레임 <b>{frame}/10</b>
        </span>
        <span>
          점수 <b>{score}</b>
        </span>
        <span>
          최고 <b>{best || "-"}</b>
        </span>
      </div>

      <div className="bw-profile">
        <span className="bw-trait">
          {profile.trait.emoji} {profile.trait.name}
        </span>
        <span className="bw-desc">{profile.trait.desc}</span>
        <div className="bw-stats">
          <span>
            정확도 <b>{profile.accuracy}</b>
            <i>
              <em style={{ width: `${profile.accuracy}%` }} data-kind="acc" />
            </i>
          </span>
          <span>
            파워 <b>{profile.power}</b>
            <i>
              <em style={{ width: `${profile.power}%` }} data-kind="pow" />
            </i>
          </span>
        </div>
      </div>

      <canvas ref={canvasRef} className="mg-canvas" style={{ width: W, height: H }} />
      <p className="mg-note">{message}</p>
      <button className="mt-btn mt-btn-accent" onClick={click}>
        {phase === "power" ? "파워 결정" : phase === "angle" ? "각도 결정" : phase === "done" ? "다시 시작" : "…"}
      </button>
    </div>
  );
}
