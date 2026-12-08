"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

// 4구 당구 — 2인 경기. 내 큐볼로 빨간 공 2개를 모두 맞히면 1점, 쿠션 3회 이상 경유하면 2점.
const W = 520;
const H = 300;
const R = 9;

type Role = "cueA" | "cueB" | "red";
type Ball = { x: number; y: number; vx: number; vy: number; role: Role; color: string; label?: string };
type Player = { name: string; score: number; shots: number };
type Phase = "lobby" | "play" | "over";
type Shot = {
  active: boolean;
  cushions: number;
  hitReds: number[];
  firstContact: "none" | "red" | "opponent";
  foul: boolean;
  success: boolean;
  points: number;
};

const freshShot = (): Shot => ({
  active: false,
  cushions: 0,
  hitReds: [],
  firstContact: "none",
  foul: false,
  success: false,
  points: 0,
});

const fmtTime = (seconds: number) =>
  `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

export default function BilliardsGame({ onScore }: { onScore?: (score: number, done: boolean) => void }) {
  const onScoreRef = useRef(onScore);
  onScoreRef.current = onScore;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<Ball[]>([]);
  const aimRef = useRef(-Math.PI / 4);
  const powerRef = useRef(0);
  const phaseRef = useRef<Phase>("lobby");
  const playersRef = useRef<Player[]>([]);
  const turnRef = useRef(0);
  const shotRef = useRef<Shot>(freshShot());
  const startTimeRef = useRef(0);
  const botTimerRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<Phase>("lobby");
  const [players, setPlayers] = useState<Player[]>([]);
  const [turn, setTurn] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [winner, setWinner] = useState<string | null>(null);
  const [message, setMessage] = useState("4구는 2인 경기 — 시작을 눌러주세요");
  const [best, setBest] = useState(0);

  useEffect(() => {
    setBest(readBest("billiards"));
  }, []);

  const resetTable = () => {
    ballsRef.current = [
      { x: 120, y: H / 2 - 22, vx: 0, vy: 0, role: "cueA", color: "#f8fafc" },
      { x: 120, y: H / 2 + 22, vx: 0, vy: 0, role: "cueB", color: "#facc15" },
      { x: 358, y: H / 2 - 44, vx: 0, vy: 0, role: "red", color: "#ef4444", label: "1" },
      { x: 358, y: H / 2 + 44, vx: 0, vy: 0, role: "red", color: "#ef4444", label: "2" },
    ];
    aimRef.current = -0.35;
    shotRef.current = freshShot();
  };

  const currentCue = () => ballsRef.current.find((ball) => ball.role === (turnRef.current === 0 ? "cueA" : "cueB"));

  const startGame = () => {
    const nextPlayers: Player[] = [
      { name: "나", score: 0, shots: 0 },
      { name: "상대", score: 0, shots: 0 },
    ];
    playersRef.current = nextPlayers;
    setPlayers(nextPlayers);
    turnRef.current = 0;
    setTurn(0);
    setWinner(null);
    resetTable();
    startTimeRef.current = performance.now();
    setElapsed(0);
    phaseRef.current = "play";
    setPhase("play");
    setMessage("내 차례 — 흰 큐볼로 빨간 공 두 개를 노리세요!");
  };

  const endMatch = (byQuit: boolean) => {
    if (phaseRef.current !== "play") return;
    phaseRef.current = "over";
    setPhase("over");
    setWinner(null);
    setMessage(byQuit ? "경기를 종료했습니다" : "경기 종료");
    shotRef.current = freshShot();
    if (botTimerRef.current) {
      window.clearTimeout(botTimerRef.current);
      botTimerRef.current = null;
    }
  };

  const applyShot = (angle: number, power: number) => {
    if (phaseRef.current !== "play" || shotRef.current.active) return;
    const cue = currentCue();
    if (!cue) return;
    const moving = ballsRef.current.some((ball) => Math.abs(ball.vx) > 1 || Math.abs(ball.vy) > 1);
    if (moving) return;
    const speed = 300 + power * 430;
    cue.vx = Math.cos(angle) * speed;
    cue.vy = Math.sin(angle) * speed;
    shotRef.current = freshShot();
    shotRef.current.active = true;
  };

  const scheduleBot = (index: number) => {
    if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    botTimerRef.current = window.setTimeout(() => {
      if (phaseRef.current !== "play" || turnRef.current !== index || shotRef.current.active) return;
      const cue = currentCue();
      const reds = ballsRef.current.filter((ball) => ball.role === "red");
      if (!cue || reds.length < 2) return;
      // 두 빨간 공의 중간 지점을 노려 4구 성공 확률을 높인다.
      const tx = (reds[0].x + reds[1].x) / 2 + (Math.random() - 0.5) * 60;
      const ty = (reds[0].y + reds[1].y) / 2 + (Math.random() - 0.5) * 60;
      const angle = Math.atan2(ty - cue.y, tx - cue.x) + (Math.random() - 0.5) * 0.35;
      applyShot(angle, 0.55 + Math.random() * 0.4);
    }, 900 + Math.random() * 700);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    resetTable();

    const LEFT = 40 + R;
    const RIGHT = W - 40 - R;
    const TOP = 40 + R;
    const BOTTOM = H - 40 - R;

    let raf = 0;
    let last = performance.now();
    let shownSec = -1;

    const finishShot = () => {
      const shot = shotRef.current;
      if (!shot.active) return;
      shot.active = false;
      const list = playersRef.current;
      const idx = turnRef.current;
      if (!list[idx]) return;
      list[idx].shots += 1;
      setPlayers(list.map((player) => ({ ...player })));

      if (shot.success) {
        list[idx].score += shot.points;
        setPlayers(list.map((player) => ({ ...player })));
        setWinner(list[idx].name);
        setMessage(
          shot.points >= 2
            ? `${list[idx].name} 4구 성공! 쿠션 3회 경유로 2점 🎯`
            : `${list[idx].name} 4구 성공! 1점 🎯`
        );
        setBest(saveBest("billiards", list[idx].score));
        onScoreRef.current?.(list[0]?.score ?? 0, true);
        phaseRef.current = "over";
        setPhase("over");
        return;
      }

      const detail = shot.foul
        ? "파울 — 상대 큐볼을 먼저 맞혔습니다"
        : shot.hitReds.length === 0
          ? "빨간 공을 맞히지 못했습니다"
          : shot.hitReds.length === 1
            ? "빨간 공 하나만 맞혔습니다"
            : shot.cushions < 3
              ? "두 공을 맞혔지만 득점 조건이 아닙니다"
              : "득점 실패";
      const next = (idx + 1) % list.length;
      turnRef.current = next;
      setTurn(next);
      shotRef.current = freshShot();
      if (next === 0) {
        setMessage(`${detail} · 내 차례 — 조준 후 클릭!`);
      } else {
        setMessage(`${detail} · ${list[next].name} 차례…`);
        scheduleBot(next);
      }
      onScoreRef.current?.(list[0]?.score ?? 0, false);
    };

    const loop = (time: number) => {
      const dt = Math.min(0.033, (time - last) / 1000);
      last = time;

      if (phaseRef.current === "play") {
        powerRef.current = (Math.sin(time / 420) + 1) / 2;
        const sec = Math.floor((time - startTimeRef.current) / 1000);
        if (sec !== shownSec) {
          shownSec = sec;
          setElapsed(Math.max(0, sec));
        }
      }

      const balls = ballsRef.current;
      const shot = shotRef.current;
      const cue = currentCue();
      const friction = 1 - 1.6 * dt;
      for (const ball of balls) {
        ball.x += ball.vx * dt;
        ball.y += ball.vy * dt;
        ball.vx *= friction;
        ball.vy *= friction;
        if (Math.abs(ball.vx) < 3) ball.vx = 0;
        if (Math.abs(ball.vy) < 3) ball.vy = 0;

        if (ball.x < LEFT) {
          ball.x = LEFT;
          ball.vx = Math.abs(ball.vx) * 0.85;
          if (cue && ball === cue && shot.active) shot.cushions += 1;
        }
        if (ball.x > RIGHT) {
          ball.x = RIGHT;
          ball.vx = -Math.abs(ball.vx) * 0.85;
          if (cue && ball === cue && shot.active) shot.cushions += 1;
        }
        if (ball.y < TOP) {
          ball.y = TOP;
          ball.vy = Math.abs(ball.vy) * 0.85;
          if (cue && ball === cue && shot.active) shot.cushions += 1;
        }
        if (ball.y > BOTTOM) {
          ball.y = BOTTOM;
          ball.vy = -Math.abs(ball.vy) * 0.85;
          if (cue && ball === cue && shot.active) shot.cushions += 1;
        }
      }

      // 공끼리 충돌
      for (let i = 0; i < balls.length; i += 1) {
        for (let j = i + 1; j < balls.length; j += 1) {
          const a = balls[i];
          const b = balls[j];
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

          // 4구 판정: 내 큐볼이 빨간 공 2개를 모두 맞히면 득점
          if (shot.active && cue && (a === cue || b === cue)) {
            const cueIsA = a === cue;
            const other = cueIsA ? b : a;
            const otherIndex = cueIsA ? j : i;
            if (shot.firstContact === "none") {
              shot.firstContact = other.role === "red" ? "red" : "opponent";
              if (other.role !== "red") shot.foul = true;
            }
            if (!shot.foul && other.role === "red" && !shot.hitReds.includes(otherIndex)) {
              shot.hitReds.push(otherIndex);
              if (shot.hitReds.length === 2) {
                shot.success = true;
                shot.points = shot.cushions >= 3 ? 2 : 1;
              }
            }
          }
        }
      }

      const moving = balls.some((ball) => Math.abs(ball.vx) > 1 || Math.abs(ball.vy) > 1);
      if (shot.active && !moving) finishShot();

      // 렌더
      ctx.fillStyle = "#0b3d2e";
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#134e3a";
      ctx.fillRect(40, 40, W - 80, H - 80);
      ctx.strokeStyle = "#7c5a34";
      ctx.lineWidth = 14;
      ctx.strokeRect(36, 36, W - 72, H - 72);

      for (const ball of balls) {
        ctx.fillStyle = ball.color;
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, R, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(15, 23, 42, 0.25)";
        ctx.lineWidth = 1;
        ctx.stroke();
        if (ball.label) {
          ctx.fillStyle = "#ffffff";
          ctx.font = "700 9px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(ball.label, ball.x, ball.y);
          ctx.textAlign = "left";
          ctx.textBaseline = "top";
        } else if (ball.role === "cueB") {
          ctx.fillStyle = "#b45309";
          ctx.beginPath();
          ctx.arc(ball.x + 2, ball.y - 2, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const myTurn = phaseRef.current === "play" && turnRef.current === 0 && !shot.active && !moving;
      if (myTurn && cue) {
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

      if (shot.active) {
        ctx.fillStyle = "rgba(15, 23, 42, 0.55)";
        ctx.beginPath();
        ctx.roundRect(46, 44, 120, 22, 8);
        ctx.fill();
        ctx.fillStyle = "#fde68a";
        ctx.font = "700 12px system-ui, sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(`쿠션 ${shot.cushions}회 · 적구 ${shot.hitReds.length}/2`, 56, 59);
      }

      // 파워 게이지
      ctx.fillStyle = "rgba(255, 255, 255, 0.15)";
      ctx.fillRect(40, H - 22, W - 80, 8);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(40, H - 22, (W - 80) * powerRef.current, 8);

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    };
  }, []);

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const cue = currentCue();
    if (!cue) return;
    const x = ((event.clientX - rect.left) / rect.width) * W;
    const y = ((event.clientY - rect.top) / rect.height) * H;
    aimRef.current = Math.atan2(y - cue.y, x - cue.x);
  };

  const handleShoot = () => {
    if (phaseRef.current !== "play" || turnRef.current !== 0) return;
    applyShot(aimRef.current, powerRef.current);
  };

  const turnName = players[turn]?.name ?? "-";

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>
          경과 <b>{fmtTime(elapsed)}</b>
        </span>
        <span>
          차례 <b>{phase === "play" ? turnName : "-"}</b>
        </span>
        <span>
          최고 <b>{best || "-"}</b>
        </span>
      </div>

      {players.length > 0 && (
        <div className="bil-players">
          {players.map((player, index) => (
            <span key={player.name} className="bil-player" data-turn={phase === "play" && index === turn}>
              <b>
                {player.name}
                {index === 0 ? " (흰)" : " (노랑)"}
              </b>
              <span>
                {player.score}점 · {player.shots}샷
              </span>
            </span>
          ))}
        </div>
      )}

      <div className="mg-stairs">
        <canvas
          ref={canvasRef}
          className="mg-canvas mg-wide"
          style={{ width: W, height: H }}
          onPointerMove={onPointerMove}
          onClick={handleShoot}
        />

        {phase === "lobby" && (
          <div className="mg-stairs-overlay">
            <b>🎱 4구 당구</b>
            <p>내 큐볼로 빨간 공 2개를 모두 맞히면 1점, 쿠션 3회 이상 경유하면 2점!</p>
            <p>4구는 2인 경기 · 횟수 제한 없음 · 중간에 나가도 됩니다.</p>
            <button className="mt-btn mt-btn-accent" onClick={startGame}>
              2인 시작
            </button>
          </div>
        )}

        {phase === "over" && (
          <div className="mg-stairs-overlay">
            <b>{winner ? `🏆 ${winner} 득점!` : "🎱 경기 종료"}</b>
            <p>경과 시간 {fmtTime(elapsed)}</p>
            <div className="bil-result">
              {players.map((player) => (
                <span key={player.name}>
                  {player.name} · {player.score}점 · {player.shots}샷
                </span>
              ))}
            </div>
            <button
              className="mt-btn mt-btn-accent"
              onClick={() => {
                phaseRef.current = "lobby";
                setPhase("lobby");
                setMessage("4구는 2인 경기 — 시작을 눌러주세요");
              }}
            >
              다시 시작
            </button>
          </div>
        )}
      </div>

      <p className="mg-note">{message}</p>

      <div className="mt-actions">
        {phase === "play" && (
          <button className="mt-btn" onClick={() => endMatch(true)}>
            그만하기
          </button>
        )}
        <button className="mt-btn mt-btn-accent" onClick={handleShoot} disabled={phase !== "play" || turn !== 0}>
          샷!
        </button>
      </div>
    </div>
  );
}
