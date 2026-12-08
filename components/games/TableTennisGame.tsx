"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

// 탁구 — 1:1(2인) 대전. 좌클릭=드라이브, 우클릭=컷(백스핀). 공은 반드시 내 탁구채에 맞아야 되돌아간다.
const W = 560;
const H = 380;
const CX = W / 2;
const NEAR_Y = 330;
const FAR_Y = 140;
const NEAR_HALF = 186;
const FAR_HALF = 118;
const G = 3;
const NET_H = 0.16;

type Kind = "drive" | "chop" | "topspin" | "sidespin";
type Ball = { x: number; z: number; h: number; vx: number; vz: number; vh: number; spin: number; side: number };
type Phase = "serve" | "rally" | "point" | "over";

const KIND_LABEL: Record<Kind, string> = {
  drive: "드라이브",
  chop: "컷(백스핀)",
  topspin: "톱스핀",
  sidespin: "사이드스핀",
};

const freshBall = (): Ball => ({ x: 0, z: 0.04, h: 0.16, vx: 0, vz: 0, vh: 0, spin: 0, side: 0 });
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export default function TableTennisGame({ onScore }: { onScore?: (score: number, done: boolean) => void }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onScoreRef = useRef(onScore);
  onScoreRef.current = onScore;
  const ballRef = useRef<Ball>(freshBall());
  const paddleXRef = useRef(0);
  const paddleVelRef = useRef(0); // 채의 좌우 이동 속도(+오른쪽) — 타격 시 사이드 스핀이 된다
  const lastPointerRef = useRef<{ x: number; at: number } | null>(null);
  const paddleSwingRef = useRef(0);
  const aiPaddleXRef = useRef(0);
  const aiSwingRef = useRef(0);
  const swingRef = useRef<{ kind: Kind; at: number; dir: number } | null>(null);
  const phaseRef = useRef<Phase>("serve");
  const serverRef = useRef<"me" | "ai">("me");
  const lastHitterRef = useRef<"me" | "ai">("me");
  const aiTriedRef = useRef(false);
  const bounceMeRef = useRef(0);
  const bounceAiRef = useRef(0);
  const scoreRef = useRef({ me: 0, ai: 0 });
  const timeoutRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<Phase>("serve");
  const [score, setScore] = useState({ me: 0, ai: 0 });
  const [server, setServer] = useState<"me" | "ai">("me");
  const [message, setMessage] = useState("내 서브 — 좌클릭 드라이브 / 우클릭 컷");
  const [lastKind, setLastKind] = useState<Kind | null>(null);
  const [best, setBest] = useState(0);

  useEffect(() => {
    setBest(readBest("tt"));
  }, []);

  const clearTimer = () => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  // 공이 목표 z 지점에 떨어지도록 속도를 역산한다(네트 통과 높이 보정 포함).
  const solveReturn = (ball: Ball, kind: Kind, targetZ: number) => {
    const dir = targetZ > ball.z ? 1 : -1;
    const h0 = Math.max(0.06, ball.h);
    let vh = kind === "chop" ? 0.95 : kind === "topspin" ? 0.52 : kind === "sidespin" ? 0.72 : 0.66;
    let vz = 1;

    for (let i = 0; i < 3; i += 1) {
      const tGround = (vh + Math.sqrt(vh * vh + 2 * G * h0)) / G;
      vz = Math.abs(targetZ - ball.z) / Math.max(0.15, tGround);
      const tNet = Math.abs(0.5 - ball.z) / Math.max(0.1, vz);
      const hNet = h0 + vh * tNet - 0.5 * G * tNet * tNet;
      if (hNet >= 0.2) break;
      vh += (0.2 - hNet) * 1.4;
    }

    ball.vz = dir * vz;
    ball.vh = vh;
    ball.spin = kind === "chop" ? -1.1 : kind === "topspin" ? 1 : kind === "drive" ? 0.25 : 0.1;
    ball.side = kind === "sidespin" ? (Math.random() - 0.5) * 1.6 : 0;
  };

  const resetBallForServe = (who: "me" | "ai") => {
    const ball = ballRef.current;
    lastHitterRef.current = who;
    aiTriedRef.current = false;
    bounceMeRef.current = 0;
    bounceAiRef.current = 0;
    swingRef.current = null;
    if (who === "me") {
      ball.x = paddleXRef.current;
      ball.z = 0.04;
      ball.h = 0.16;
      ball.vx = 0;
      ball.vz = 0;
      ball.vh = 0;
      ball.spin = 0;
      ball.side = 0;
      phaseRef.current = "serve";
      setPhase("serve");
      setMessage("내 서브 — 좌클릭 드라이브 / 우클릭 컷");
    } else {
      ball.x = (Math.random() - 0.5) * 0.3;
      ball.z = 0.96;
      ball.h = 0.2;
      ball.vx = 0;
      ball.vz = 0;
      ball.vh = 0;
      ball.spin = 0;
      ball.side = 0;
      phaseRef.current = "serve";
      setPhase("serve");
      setMessage("상대 서브…");
      clearTimer();
      timeoutRef.current = window.setTimeout(() => {
        if (phaseRef.current !== "serve" || serverRef.current !== "ai") return;
        solveReturn(ballRef.current, "drive", 0.28 + Math.random() * 0.16);
        ballRef.current.spin = 0.2;
        lastHitterRef.current = "ai";
        phaseRef.current = "rally";
        setPhase("rally");
        setLastKind("drive");
        setMessage("상대 서브: 드라이브");
      }, 900);
    }
  };

  const startMatch = () => {
    clearTimer();
    scoreRef.current = { me: 0, ai: 0 };
    setScore({ me: 0, ai: 0 });
    serverRef.current = "me";
    setServer("me");
    setLastKind(null);
    paddleXRef.current = 0;
    aiPaddleXRef.current = 0;
    resetBallForServe("me");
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
        setBest(saveBest("tt", next.me));
        return;
      }
      const nextServer: "me" | "ai" = Math.floor(total / 2) % 2 === 0 ? "me" : "ai";
      serverRef.current = nextServer;
      setServer(nextServer);
      resetBallForServe(nextServer);
    }, 1150);
  };

  const myReturn = (kind: Kind) => {
    const ball = ballRef.current;
    const targetZ = kind === "chop" ? 0.7 + Math.random() * 0.12 : 0.8 + Math.random() * 0.12;
    solveReturn(ball, kind, targetZ);
    // 채를 좌→우 / 우→좌로 휘두른 방향에 따라 사이드 스핀이 붙는다.
    const dir = clamp(swingRef.current?.dir ?? 0, -1, 1);
    const baseSide = kind === "sidespin" ? ball.side : 0;
    ball.side = clamp(baseSide + dir * 1.1, -1.4, 1.4);
    lastHitterRef.current = "me";
    aiTriedRef.current = false;
    bounceMeRef.current = 0;
    bounceAiRef.current = 0;
    swingRef.current = null;
    phaseRef.current = "rally";
    setPhase("rally");
    setLastKind(kind);
    const sideLabel = dir > 0.25 ? " →사이드" : dir < -0.25 ? " ←사이드" : "";
    setMessage(`내 ${KIND_LABEL[kind]}${sideLabel}!`);
  };

  const aiReturn = () => {
    const ball = ballRef.current;
    if (phaseRef.current !== "rally") return;
    const kinds: Kind[] = ["drive", "chop", "topspin", "sidespin"];
    const kind = kinds[Math.floor(Math.random() * kinds.length)];
    solveReturn(ball, kind, 0.18 + Math.random() * 0.2);
    lastHitterRef.current = "ai";
    bounceMeRef.current = 0;
    bounceAiRef.current = 0;
    aiSwingRef.current = 1;
    setLastKind(kind);
    setMessage(`상대 ${KIND_LABEL[kind]}!`);
  };

  const swing = (kind: Kind) => {
    if (phaseRef.current === "serve") {
      if (serverRef.current !== "me") return;
      const ball = ballRef.current;
      solveReturn(ball, kind, 0.78 + Math.random() * 0.14);
      const serveDir = clamp(paddleVelRef.current, -1, 1);
      ball.side = clamp((kind === "sidespin" ? ball.side : 0) + serveDir * 0.9, -1.3, 1.3);
      lastHitterRef.current = "me";
      aiTriedRef.current = false;
      phaseRef.current = "rally";
      setPhase("rally");
      setLastKind(kind);
      const serveSide = serveDir > 0.25 ? " →사이드" : serveDir < -0.25 ? " ←사이드" : "";
      setMessage(`내 서브: ${KIND_LABEL[kind]}${serveSide}`);
      return;
    }
    if (phaseRef.current !== "rally") return;
    swingRef.current = { kind, at: performance.now(), dir: clamp(paddleVelRef.current, -1, 1) };
    paddleSwingRef.current = 1;
  };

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
      const scale = 1 - 0.35 * t;
      return { x: CX + (x / 0.25) * half, y: yBase - h * 300 * scale, scale };
    };

    const loop = (time: number) => {
      const dt = Math.min(0.033, (time - last) / 1000);
      last = time;
      const now = performance.now();
      const ball = ballRef.current;

      if (phaseRef.current === "rally") {
        const prevZ = ball.z;
        ball.x += ball.vx * dt;
        ball.z += ball.vz * dt;
        ball.vh -= G * dt + ball.spin * 0.55 * dt;
        ball.h += ball.vh * dt;
        ball.vx += ball.side * 0.55 * dt;

        // 네트 판정
        if ((prevZ - 0.5) * (ball.z - 0.5) < 0 && ball.h < NET_H - 0.01) {
          award(lastHitterRef.current === "me" ? "ai" : "me", "네트에 걸렸습니다");
        }

        // 테이블 바운드
        if (ball.h <= 0 && ball.vh < 0) {
          ball.h = 0;
          const onTable = Math.abs(ball.x) <= 0.27 && ball.z >= 0 && ball.z <= 1;
          if (onTable) {
            ball.vh = -ball.vh * 0.72;
            if (ball.spin > 0) ball.vz *= 1 + 0.22 * ball.spin;
            else if (ball.spin < 0) ball.vz *= Math.max(0.4, 1 + 0.4 * ball.spin);
            if (ball.z < 0.5) {
              bounceMeRef.current += 1;
              if (lastHitterRef.current === "me") award("ai", "내 코트에 떨어졌습니다");
              else if (bounceMeRef.current >= 2) award("ai", "내 코트에서 두 번 바운드");
            } else {
              bounceAiRef.current += 1;
              if (lastHitterRef.current === "ai") award("me", "상대 코트에 떨어졌습니다");
              else if (bounceAiRef.current >= 2) award("me", "상대 코트에서 두 번 바운드");
            }
          } else if (ball.z > 1) {
            award("me", "상대 코트 아웃! 내 득점");
          } else if (Math.abs(ball.x) > 0.27) {
            award(lastHitterRef.current === "me" ? "ai" : "me", "사이드 아웃");
          } else {
            award("ai", "내 코트 아웃");
          }
        }

        if (ball.z > 1.07) award("me", "상대가 받지 못했습니다");
        if (ball.z < -0.16) award("ai", "공을 놓쳤습니다");

        // 내 탁구채 맞음 판정 (범위가 좁다 — 정확히 채로 받아야 한다)
        if (
          phaseRef.current === "rally" &&
          ball.vz < 0 &&
          ball.z <= 0.065 &&
          ball.z > -0.06 &&
          ball.h < 0.28 &&
          Math.abs(ball.x - paddleXRef.current) < 0.052
        ) {
          const shot = swingRef.current;
          if (shot && now - shot.at < 300) myReturn(shot.kind);
        }

        // 상대 AI: 공이 상대 코트로 넘어가면 채를 휘두른다.
        if (
          phaseRef.current === "rally" &&
          lastHitterRef.current === "me" &&
          ball.vz > 0 &&
          ball.z > 0.7 &&
          !aiTriedRef.current
        ) {
          aiTriedRef.current = true;
          aiSwingRef.current = 1;
          window.setTimeout(() => {
            if (phaseRef.current !== "rally" || lastHitterRef.current !== "me") return;
            if (ballRef.current.z < 1.02 && Math.random() < 0.86) aiReturn();
          }, 150);
        }
      }

      if (paddleSwingRef.current > 0) paddleSwingRef.current = Math.max(0, paddleSwingRef.current - dt * 4);
      if (aiSwingRef.current > 0) aiSwingRef.current = Math.max(0, aiSwingRef.current - dt * 3);
      paddleVelRef.current *= Math.exp(-5 * dt);
      aiPaddleXRef.current += (ball.x - aiPaddleXRef.current) * Math.min(1, dt * 8);

      // 렌더
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#e2e8f0");
      bg.addColorStop(1, "#f8fafc");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(0, NEAR_Y + 8, W, H - NEAR_Y - 8);

      // 테이블
      ctx.fillStyle = "#1d4ed8";
      ctx.beginPath();
      ctx.moveTo(CX - NEAR_HALF, NEAR_Y);
      ctx.lineTo(CX + NEAR_HALF, NEAR_Y);
      ctx.lineTo(CX + FAR_HALF, FAR_Y);
      ctx.lineTo(CX - FAR_HALF, FAR_Y);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(CX, NEAR_Y);
      ctx.lineTo(CX, FAR_Y);
      ctx.stroke();

      // 네트
      const netY = (NEAR_Y + FAR_Y) / 2;
      const netHalf = (NEAR_HALF + FAR_HALF) / 2;
      ctx.fillStyle = "rgba(241, 245, 249, 0.85)";
      ctx.fillRect(CX - netHalf, netY - 26, netHalf * 2, 26);
      ctx.strokeStyle = "rgba(100, 116, 139, 0.5)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 20; i += 1) {
        const x = CX - netHalf + (netHalf * 2 * i) / 20;
        ctx.beginPath();
        ctx.moveTo(x, netY - 26);
        ctx.lineTo(x, netY);
        ctx.stroke();
      }
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(CX - netHalf, netY - 26);
      ctx.lineTo(CX + netHalf, netY - 26);
      ctx.stroke();

      // 공 그림자
      const shadow = project(ball.x, ball.z, 0);
      ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, 7 * shadow.scale, 3 * shadow.scale, 0, 0, Math.PI * 2);
      ctx.fill();

      // 공
      const p = project(ball.x, ball.z, ball.h);
      const radius = 7 * p.scale;
      ctx.fillStyle = "#fb923c";
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(154, 52, 18, 0.5)";
      ctx.lineWidth = 1;
      ctx.stroke();

      // 상대 탁구채 (상대편에서 날아오는 모션)
      const aiPaddle = project(aiPaddleXRef.current, 0.99, 0.08);
      ctx.save();
      ctx.translate(aiPaddle.x, aiPaddle.y);
      ctx.rotate(-0.35 + aiSwingRef.current * 1.1);
      ctx.fillStyle = "#b91c1c";
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#a16207";
      ctx.fillRect(-2.5, 9, 5, 14);
      ctx.restore();

      // 내 탁구채 — 화면에는 채만 보인다
      const myPaddle = project(paddleXRef.current, 0.015, 0);
      ctx.save();
      ctx.translate(myPaddle.x, myPaddle.y + 46);
      ctx.rotate(-0.3 * paddleSwingRef.current);
      ctx.fillStyle = "#dc2626";
      ctx.beginPath();
      ctx.ellipse(0, 0, 44, 18, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(127, 29, 29, 0.9)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#a16207";
      ctx.fillRect(-5, 20, 10, 34);
      ctx.restore();

      if (phaseRef.current === "over") {
        ctx.fillStyle = "rgba(15, 23, 42, 0.6)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = "#ffffff";
        ctx.font = "900 26px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(
          scoreRef.current.me > scoreRef.current.ai ? "🏆 승리!" : "패배…",
          CX,
          H / 2 - 8
        );
        ctx.font = "700 14px system-ui, sans-serif";
        ctx.fillText(`${scoreRef.current.me} : ${scoreRef.current.ai}`, CX, H / 2 + 20);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const nextX = clamp(x * 0.23, -0.21, 0.21);
    const now = performance.now();
    const last = lastPointerRef.current;
    if (last) {
      const dt = Math.max(0.016, (now - last.at) / 1000);
      const velocity = (nextX - last.x) / dt;
      paddleVelRef.current = paddleVelRef.current * 0.4 + velocity * 0.6;
    }
    lastPointerRef.current = { x: nextX, at: now };
    paddleXRef.current = nextX;
  };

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
          onPointerMove={onPointerMove}
          onMouseDown={(event) => {
            event.preventDefault();
            swing(event.button === 2 ? "chop" : "drive");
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
        <button className="mt-btn" onClick={() => swing("drive")} disabled={over}>
          드라이브 (좌클릭)
        </button>
        <button className="mt-btn" onClick={() => swing("chop")} disabled={over}>
          컷 · 백스핀 (우클릭)
        </button>
      </div>

      <p className="mg-note">
        {message}
        {lastKind ? ` · 마지막 구질 ${KIND_LABEL[lastKind]}` : ""}
      </p>
    </div>
  );
}
