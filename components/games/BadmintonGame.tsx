"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

// 배드민턴 — 내 코트를 앞에서 바라보는 3인칭 뷰. WASD/방향키 이동, Space 점프,
// 좌클릭 약타 · 우클릭 강타. 캐릭터가 셔틀콕 근처에 있어야 타격된다.
const W = 560;
const H = 400;
const CX = W / 2;
const NEAR_Y = 350;
const FAR_Y = 150;
const NEAR_HALF = 196;
const FAR_HALF = 124;
const G = 2.2;
const NET_H = 0.16;
const MOVE_SPEED = 0.5;
const CHAR_REACH = 0.22;
const HIT_RADIUS = 0.13;

type Shuttle = { x: number; z: number; h: number; vx: number; vz: number; vh: number };
type Phase = "serve" | "rally" | "point" | "over";
type Char = { x: number; z: number; jumpH: number; vh: number };

const freshShuttle = (): Shuttle => ({ x: 0, z: 0.3, h: 0.2, vx: 0, vz: 0, vh: 0 });
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export default function BadmintonGame({ onScore }: { onScore?: (score: number, done: boolean) => void }) {
  const onScoreRef = useRef(onScore);
  onScoreRef.current = onScore;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shuttleRef = useRef<Shuttle>(freshShuttle());
  const charRef = useRef<Char>({ x: 0, z: 0.3, jumpH: 0, vh: 0 });
  const keysRef = useRef<Set<string>>(new Set());
  const phaseRef = useRef<Phase>("serve");
  const serverRef = useRef<"me" | "ai">("me");
  const lastHitterRef = useRef<"me" | "ai">("me");
  const aiTriedRef = useRef(false);
  const aiSwingRef = useRef(0);
  const aiXRef = useRef(0);
  const scoreRef = useRef({ me: 0, ai: 0 });
  const timeoutRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<Phase>("serve");
  const [score, setScore] = useState({ me: 0, ai: 0 });
  const [server, setServer] = useState<"me" | "ai">("me");
  const [message, setMessage] = useState("내 서브 — 좌클릭 약타 / 우클릭 강타");
  const [lastHit, setLastHit] = useState<"weak" | "strong" | null>(null);
  const [best, setBest] = useState(0);

  useEffect(() => {
    setBest(readBest("badminton"));
  }, []);

  const clearTimer = () => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const launch = (targetZ: number, vhBase: number, boost = 1) => {
    const shuttle = shuttleRef.current;
    const h0 = Math.max(0.05, shuttle.h);
    const dir = targetZ > shuttle.z ? 1 : -1;
    let vh = vhBase;
    let vz = 1;
    for (let i = 0; i < 5; i += 1) {
      const tGround = (vh + Math.sqrt(vh * vh + 2 * G * h0)) / G;
      vz = (Math.abs(targetZ - shuttle.z) / Math.max(0.18, tGround)) * boost;
      const tNet = Math.abs(0.5 - shuttle.z) / Math.max(0.1, vz);
      const hNet = h0 + vh * tNet - 0.5 * G * tNet * tNet;
      if (hNet >= 0.26) break;
      vh += (0.26 - hNet) * 1.6;
    }
    shuttle.vz = dir * vz;
    shuttle.vh = vh;
    shuttle.vx = (Math.random() - 0.5) * 0.15;
  };

  const resetShuttleForServe = (who: "me" | "ai") => {
    const shuttle = shuttleRef.current;
    const char = charRef.current;
    lastHitterRef.current = who;
    aiTriedRef.current = false;
    if (who === "me") {
      shuttle.x = char.x;
      shuttle.z = char.z;
      shuttle.h = 0.2;
      shuttle.vx = 0;
      shuttle.vz = 0;
      shuttle.vh = 0;
      phaseRef.current = "serve";
      setPhase("serve");
      setMessage("내 서브 — 좌클릭 약타 / 우클릭 강타");
    } else {
      shuttle.x = (Math.random() - 0.5) * 0.25;
      shuttle.z = 0.85;
      shuttle.h = 0.24;
      shuttle.vx = 0;
      shuttle.vz = 0;
      shuttle.vh = 0;
      phaseRef.current = "serve";
      setPhase("serve");
      setMessage("상대 서브…");
      clearTimer();
      timeoutRef.current = window.setTimeout(() => {
        if (phaseRef.current !== "serve" || serverRef.current !== "ai") return;
        launch(0.2 + Math.random() * 0.2, 0.7);
        lastHitterRef.current = "ai";
        aiSwingRef.current = 1;
        phaseRef.current = "rally";
        setPhase("rally");
        setMessage("상대 서브!");
      }, 900);
    }
  };

  const startMatch = () => {
    clearTimer();
    scoreRef.current = { me: 0, ai: 0 };
    setScore({ me: 0, ai: 0 });
    serverRef.current = "me";
    setServer("me");
    setLastHit(null);
    charRef.current = { x: 0, z: 0.3, jumpH: 0, vh: 0 };
    aiXRef.current = 0;
    resetShuttleForServe("me");
  };

  useEffect(() => {
    startMatch();
    return () => clearTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const award = (winner: "me" | "ai", reason: string) => {
    if (phaseRef.current === "over" || phaseRef.current === "point") return;
    phaseRef.current = "point";
    setPhase("point");
    const next = { ...scoreRef.current };
    next[winner] += 1;
    scoreRef.current = next;
    setScore(next);
    setMessage(reason);
    const total = next.me + next.ai;
    const over = (next.me >= 11 || next.ai >= 11) && Math.abs(next.me - next.ai) >= 2;
    onScoreRef.current?.(next.me, over);
    clearTimer();
    timeoutRef.current = window.setTimeout(() => {
      if (over) {
        phaseRef.current = "over";
        setPhase("over");
        setBest(saveBest("badminton", next.me));
        return;
      }
      const nextServer: "me" | "ai" = Math.floor(total / 2) % 2 === 0 ? "me" : "ai";
      serverRef.current = nextServer;
      setServer(nextServer);
      resetShuttleForServe(nextServer);
    }, 1150);
  };

  const aiReturn = () => {
    if (phaseRef.current !== "rally") return;
    const shuttle = shuttleRef.current;
    launch(0.18 + Math.random() * 0.2, 0.65);
    shuttle.x = clamp(shuttle.x + (Math.random() - 0.5) * 0.12, -0.22, 0.22);
    lastHitterRef.current = "ai";
    aiTriedRef.current = true;
    aiSwingRef.current = 1;
    setMessage("상대 리턴!");
  };

  const hit = (power: "weak" | "strong") => {
    const shuttle = shuttleRef.current;
    const char = charRef.current;

    if (phaseRef.current === "serve") {
      if (serverRef.current !== "me") return;
      shuttle.x = char.x;
      shuttle.z = char.z;
      shuttle.h = 0.2;
      launch(power === "strong" ? 0.88 : 0.7, power === "strong" ? 0.5 : 0.7, power === "strong" ? 1.05 : 1);
      lastHitterRef.current = "me";
      aiTriedRef.current = false;
      phaseRef.current = "rally";
      setPhase("rally");
      setLastHit(power);
      setMessage(power === "strong" ? "내 강타 서브!" : "내 약타 서브!");
      return;
    }
    if (phaseRef.current !== "rally") return;
    if (shuttle.z > 0.5) return;

    const reach = CHAR_REACH + char.jumpH;
    const near =
      Math.hypot(shuttle.x - char.x, (shuttle.z - char.z) * 0.85) < HIT_RADIUS && shuttle.h <= reach;
    if (!near) {
      setMessage("셔틀콕 근처로 이동해야 칩니다!");
      return;
    }

    launch(power === "strong" ? 0.86 + Math.random() * 0.12 : 0.68 + Math.random() * 0.12, power === "strong" ? 0.5 : 0.7, power === "strong" ? 1.05 : 1);
    lastHitterRef.current = "me";
    aiTriedRef.current = false;
    setLastHit(power);
    setMessage(power === "strong" ? "내 강타!" : "내 약타!");
  };

  // 키보드: 이동 + 점프
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " ", "w", "a", "s", "d"].includes(key)) {
        event.preventDefault();
      }
      keysRef.current.add(key);
      if (event.code === "Space" && phaseRef.current !== "over" && charRef.current.jumpH <= 0.001) {
        charRef.current.vh = 2.2;
      }
    };
    const up = (event: KeyboardEvent) => keysRef.current.delete(event.key.toLowerCase());
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let raf = 0;
    let last = performance.now();

    const project = (x: number, z: number, h: number) => {
      const t = clamp(z, -0.1, 1.1);
      const half = NEAR_HALF + (FAR_HALF - NEAR_HALF) * t;
      const yBase = NEAR_Y + (FAR_Y - NEAR_Y) * t;
      const scale = 1 - 0.38 * t;
      return { x: CX + (x / 0.25) * half, y: yBase - h * 300 * scale, scale, ground: yBase };
    };

    const loop = (time: number) => {
      const dt = Math.min(0.033, (time - last) / 1000);
      last = time;
      const char = charRef.current;
      const shuttle = shuttleRef.current;

      // 이동
      const keys = keysRef.current;
      let mx = 0;
      let mz = 0;
      if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
      if (keys.has("d") || keys.has("arrowright")) mx += 1;
      if (keys.has("w") || keys.has("arrowup")) mz += 1;
      if (keys.has("s") || keys.has("arrowdown")) mz -= 1;
      const len = Math.hypot(mx, mz);
      if (len > 0 && (phaseRef.current === "rally" || phaseRef.current === "serve" || phaseRef.current === "point")) {
        char.x = clamp(char.x + (mx / len) * MOVE_SPEED * dt, -0.22, 0.22);
        char.z = clamp(char.z + (mz / len) * MOVE_SPEED * dt * 0.7, 0.08, 0.42);
      }
      // 점프
      if (char.jumpH > 0 || char.vh > 0) {
        char.vh -= 9 * dt;
        char.jumpH += char.vh * dt;
        if (char.jumpH <= 0) {
          char.jumpH = 0;
          char.vh = 0;
        }
      }

      // 서브 대기 중에는 셔틀콕이 캐릭터 위에 떠 있다.
      if (phaseRef.current === "serve" && serverRef.current === "me") {
        shuttle.x = char.x;
        shuttle.z = char.z;
        shuttle.h = 0.2 + char.jumpH;
      }

      if (phaseRef.current === "rally") {
        const prevZ = shuttle.z;
        shuttle.x += shuttle.vx * dt;
        shuttle.z += shuttle.vz * dt;
        shuttle.vh -= G * dt;
        shuttle.h += shuttle.vh * dt;
        // 셔틀콕 항력 — 일반 공보다 훨씬 빨리 감속한다.
        const drag = Math.exp(-0.45 * dt);
        shuttle.vz *= drag;

        if ((prevZ - 0.5) * (shuttle.z - 0.5) < 0 && shuttle.h < NET_H - 0.04) {
          award(lastHitterRef.current === "me" ? "ai" : "me", "네트에 걸렸습니다");
        }

        if (shuttle.h <= 0 && shuttle.vh < 0) {
          shuttle.h = 0;
          const inBounds = Math.abs(shuttle.x) <= 0.27 && shuttle.z >= 0 && shuttle.z <= 1;
          if (!inBounds) {
            award(lastHitterRef.current === "me" ? "ai" : "me", "코트 아웃");
          } else if (shuttle.z < 0.5) {
            award("ai", "내 코트에 떨어졌습니다");
          } else {
            award("me", "상대 코트에 떨어졌습니다! 득점");
          }
        }
        if (shuttle.z < -0.2) award("ai", "셔틀콕을 놓쳤습니다");
        if (shuttle.z > 1.15) award("me", "상대가 받지 못했습니다");

        // 상대 AI 리턴
        if (
          phaseRef.current === "rally" &&
          lastHitterRef.current === "me" &&
          shuttle.vz > 0 &&
          shuttle.z > 0.62 &&
          !aiTriedRef.current
        ) {
          aiTriedRef.current = true;
          aiSwingRef.current = 1;
          window.setTimeout(() => {
            if (phaseRef.current !== "rally" || lastHitterRef.current !== "me") return;
            if (shuttleRef.current.z < 1.05 && Math.random() < 0.86) aiReturn();
          }, 180);
        }
        aiXRef.current += (shuttle.x - aiXRef.current) * Math.min(1, dt * 6);
      }

      if (aiSwingRef.current > 0) aiSwingRef.current = Math.max(0, aiSwingRef.current - dt * 3);

      // 렌더
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#dbeafe");
      bg.addColorStop(1, "#f8fafc");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = "#bae6fd";
      ctx.beginPath();
      ctx.moveTo(CX - NEAR_HALF - 40, NEAR_Y + 30);
      ctx.lineTo(CX + NEAR_HALF + 40, NEAR_Y + 30);
      ctx.lineTo(CX + FAR_HALF + 60, FAR_Y - 20);
      ctx.lineTo(CX - FAR_HALF - 60, FAR_Y - 20);
      ctx.closePath();
      ctx.fill();

      // 코트
      ctx.fillStyle = "#16a34a";
      ctx.beginPath();
      ctx.moveTo(CX - NEAR_HALF, NEAR_Y);
      ctx.lineTo(CX + NEAR_HALF, NEAR_Y);
      ctx.lineTo(CX + FAR_HALF, FAR_Y);
      ctx.lineTo(CX - FAR_HALF, FAR_Y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 3;
      ctx.stroke();

      // 서비스 라인
      ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
      ctx.lineWidth = 1.5;
      const serviceZ = 0.28;
      const sHalf = NEAR_HALF + (FAR_HALF - NEAR_HALF) * serviceZ;
      const sY = NEAR_Y + (FAR_Y - NEAR_Y) * serviceZ;
      ctx.beginPath();
      ctx.moveTo(CX - sHalf, sY);
      ctx.lineTo(CX + sHalf, sY);
      ctx.stroke();

      // 네트
      const netY = (NEAR_Y + FAR_Y) / 2;
      const netHalf = (NEAR_HALF + FAR_HALF) / 2;
      ctx.fillStyle = "rgba(241, 245, 249, 0.9)";
      ctx.fillRect(CX - netHalf, netY - 40, netHalf * 2, 40);
      ctx.strokeStyle = "rgba(100, 116, 139, 0.45)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 24; i += 1) {
        const x = CX - netHalf + (netHalf * 2 * i) / 24;
        ctx.beginPath();
        ctx.moveTo(x, netY - 40);
        ctx.lineTo(x, netY);
        ctx.stroke();
      }
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(CX - netHalf, netY - 40);
      ctx.lineTo(CX + netHalf, netY - 40);
      ctx.stroke();

      // 상대 캐릭터(상대 코트)
      const aiGround = project(aiXRef.current, 0.78, 0);
      ctx.fillStyle = "rgba(15, 23, 42, 0.15)";
      ctx.beginPath();
      ctx.ellipse(aiGround.x, aiGround.ground, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7c3aed";
      ctx.beginPath();
      ctx.roundRect(aiGround.x - 6, aiGround.ground - 26, 12, 20, 4);
      ctx.fill();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(aiGround.x, aiGround.ground - 32, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(aiGround.x + 9, aiGround.ground - 26);
      ctx.rotate(-0.5 + aiSwingRef.current * 1.2);
      ctx.fillStyle = "#7c3aed";
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 셔틀콕 그림자
      const shadow = project(shuttle.x, shuttle.z, 0);
      ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.ground, 6 * shadow.scale, 2.5 * shadow.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // 셔틀콕
      const sp = project(shuttle.x, shuttle.z, shuttle.h);
      const size = Math.max(3, 5 * sp.scale);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "rgba(100, 116, 139, 0.8)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y - size * 1.7);
      ctx.lineTo(sp.x - size * 0.7, sp.y + size * 0.4);
      ctx.lineTo(sp.x + size * 0.7, sp.y + size * 0.4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.beginPath();
      ctx.arc(sp.x, sp.y + size * 0.5, size * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 내 캐릭터 — 내 코트를 앞에서 바라보는 시점
      const me = project(char.x, char.z, char.jumpH);
      ctx.fillStyle = "rgba(15, 23, 42, 0.2)";
      ctx.beginPath();
      ctx.ellipse(me.x, me.ground, 15 * me.scale, 5 * me.scale, 0, 0, Math.PI * 2);
      ctx.fill();
      const bodyH = 40 * me.scale;
      ctx.fillStyle = "#1d4ed8";
      ctx.beginPath();
      ctx.roundRect(me.x - 11 * me.scale, me.y - bodyH, 22 * me.scale, bodyH * 0.62, 6);
      ctx.fill();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(me.x, me.y - bodyH - 4 * me.scale, 10 * me.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(me.x - 3 * me.scale, me.y - bodyH - 6 * me.scale, 1.6 * me.scale, 0, Math.PI * 2);
      ctx.arc(me.x + 3 * me.scale, me.y - bodyH - 6 * me.scale, 1.6 * me.scale, 0, Math.PI * 2);
      ctx.fill();
      // 라켓
      ctx.strokeStyle = "#1e293b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(me.x + 10 * me.scale, me.y - bodyH * 0.5);
      ctx.lineTo(me.x + 26 * me.scale, me.y - bodyH * 0.8);
      ctx.stroke();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(me.x + 30 * me.scale, me.y - bodyH * 0.85, 9 * me.scale, 6 * me.scale, -0.5, 0, Math.PI * 2);
      ctx.stroke();

      if (phaseRef.current === "over") {
        ctx.fillStyle = "rgba(15, 23, 42, 0.6)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 26px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(scoreRef.current.me > scoreRef.current.ai ? "🏆 승리!" : "패배…", CX, H / 2 - 8);
        ctx.font = "700 14px system-ui, sans-serif";
        ctx.fillText(`${scoreRef.current.me} : ${scoreRef.current.ai}`, CX, H / 2 + 20);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const over = phase === "over";

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>
          나 <b>{score.me}</b> : <b>{score.ai}</b> 상대
        </span>
        <span>
          서브 <b>{server === "me" ? "나" : "상대"}</b>
        </span>
        <span>
          최고 <b>{best || "-"}</b>
        </span>
      </div>

      <div className="mg-stairs">
        <canvas
          ref={canvasRef}
          className="mg-canvas mg-wide"
          style={{ width: W, height: H }}
          onMouseDown={(event) => {
            event.preventDefault();
            hit(event.button === 2 ? "strong" : "weak");
          }}
          onContextMenu={(event) => event.preventDefault()}
        />
        {over && (
          <div className="mg-stairs-overlay">
            <b>{score.me > score.ai ? "🏆 승리!" : "😢 패배"}</b>
            <p>
              최종 스코어 {score.me} : {score.ai}
            </p>
            <button className="mt-btn mt-btn-accent" onClick={startMatch}>
              다시 시작
            </button>
          </div>
        )}
      </div>

      <div className="mt-actions">
        <button className="mt-btn" onClick={() => hit("weak")} disabled={over}>
          약타 (좌클릭)
        </button>
        <button className="mt-btn" onClick={() => hit("strong")} disabled={over}>
          강타 (우클릭)
        </button>
      </div>

      <p className="mg-note">
        {message}
        {lastHit ? ` · 마지막 ${lastHit === "strong" ? "강타" : "약타"}` : ""} · WASD/방향키 이동 · Space 점프
      </p>
    </div>
  );
}
