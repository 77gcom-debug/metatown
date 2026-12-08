"use client";

import { useEffect, useRef, useState } from "react";
import { readBest, saveBest } from "@/lib/games";

// 편의점 물건 훔치기 — 물건을 집은 뒤 10초 안에 ← → 를 번갈아 100번 눌러야 성공.
const TARGET = 100;
const LIMIT = 10; // 초

const ITEMS = [
  { emoji: "🍫", name: "초콜릿" },
  { emoji: "🥤", name: "콜라" },
  { emoji: "🍙", name: "삼각김밥" },
  { emoji: "🍜", name: "컵라면" },
  { emoji: "🍦", name: "아이스크림" },
  { emoji: "🧻", name: "휴지" },
];

type Phase = "pick" | "steal" | "success" | "fail";

export default function StoreHeistGame() {
  const [phase, setPhase] = useState<Phase>("pick");
  const [item, setItem] = useState(ITEMS[0]);
  const [count, setCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(LIMIT);
  const [best, setBest] = useState(0);
  const [score, setScore] = useState(0);
  const [notice, setNotice] = useState("훔칠 물건을 고르세요. 집는 순간 10초가 시작됩니다.");
  const [lastDir, setLastDir] = useState<-1 | 1 | null>(null);

  const phaseRef = useRef<Phase>("pick");
  const countRef = useRef(0);
  const lastDirRef = useRef<-1 | 1 | null>(null);
  const startRef = useRef(0);
  const tapRef = useRef<(dir: -1 | 1) => void>(() => {});

  useEffect(() => {
    setBest(readBest("storeHeist"));
  }, []);

  const succeed = () => {
    const elapsed = (performance.now() - startRef.current) / 1000;
    const earned = Math.max(0, Math.round((LIMIT - elapsed) * 10));
    setScore(earned);
    setBest(saveBest("storeHeist", earned));
    phaseRef.current = "success";
    setPhase("success");
    setNotice("성공! 계산대를 유유히 빠져나왔습니다.");
  };

  const tap = (dir: -1 | 1) => {
    if (phaseRef.current !== "steal") return;
    if (lastDirRef.current === dir) {
      setNotice("같은 방향은 안 됩니다! 번갈아 누르세요");
      return;
    }
    lastDirRef.current = dir;
    setLastDir(dir);
    countRef.current += 1;
    setCount(countRef.current);
    if (countRef.current >= TARGET) succeed();
  };
  tapRef.current = tap;

  const startSteal = (next: (typeof ITEMS)[number]) => {
    setItem(next);
    setPhase("steal");
    phaseRef.current = "steal";
    countRef.current = 0;
    setCount(0);
    lastDirRef.current = null;
    setLastDir(null);
    setTimeLeft(LIMIT);
    startRef.current = performance.now();
    setNotice("← → 를 번갈아 빠르게! 같은 방향은 인정되지 않습니다.");
  };

  // 제한 시간 타이머
  useEffect(() => {
    if (phase !== "steal") return;
    const timer = setInterval(() => {
      if (phaseRef.current !== "steal") return;
      const left = Math.max(0, LIMIT - (performance.now() - startRef.current) / 1000);
      setTimeLeft(left);
      if (left <= 0) {
        phaseRef.current = "fail";
        setPhase("fail");
        setNotice("딱 걸렸습니다… 점원이 쳐다보고 있어요.");
      }
    }, 50);
    return () => clearInterval(timer);
  }, [phase]);

  // 방향키 입력 — 좌우 번갈아 눌러야만 카운트
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (phaseRef.current !== "steal") return;
      let dir: -1 | 1 | null = null;
      if (event.key === "ArrowLeft") dir = -1;
      else if (event.key === "ArrowRight") dir = 1;
      if (dir == null) return;
      event.preventDefault();
      tapRef.current(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const reset = () => {
    phaseRef.current = "pick";
    setPhase("pick");
    countRef.current = 0;
    setCount(0);
    setLastDir(null);
    lastDirRef.current = null;
    setTimeLeft(LIMIT);
    setNotice("훔칠 물건을 고르세요. 집는 순간 10초가 시작됩니다.");
  };

  const nextDir: -1 | 1 = lastDir === -1 ? 1 : -1;
  const progress = Math.min(100, Math.round((count / TARGET) * 100));

  return (
    <div className="mg-stage">
      <div className="mg-hud">
        <span>
          훔친 횟수 <b>{count}/{TARGET}</b>
        </span>
        <span>
          남은 시간 <b>{timeLeft.toFixed(1)}초</b>
        </span>
        <span>
          최고 <b>{best}</b>
        </span>
      </div>

      {phase === "pick" && (
        <>
          <div className="sh-counter">
            <span className="sh-clerk">🧑‍💼 점원이 잠깐 자리를 비웠다…</span>
          </div>
          <div className="sh-items">
            {ITEMS.map((entry) => (
              <button key={entry.name} className="sh-item" onClick={() => startSteal(entry)}>
                <span className="sh-item-emoji">{entry.emoji}</span>
                <b>{entry.name}</b>
                <span>집기</span>
              </button>
            ))}
          </div>
        </>
      )}

      {phase === "steal" && (
        <>
          <div className="sh-steal">
            <span className="sh-steal-emoji">{item.emoji}</span>
            <b>{item.name}을(를) 품에 넣는 중…</b>
            <div className="sh-bar">
              <i style={{ width: `${progress}%` }} data-full={progress >= 100} />
            </div>
            <div className="sh-timer">
              <i style={{ width: `${(timeLeft / LIMIT) * 100}%` }} data-danger={timeLeft <= 3} />
            </div>
          </div>
          <div className="sh-pads">
            <button className="sh-pad" data-next={nextDir === -1} onClick={() => tapRef.current(-1)}>
              ←
            </button>
            <button className="sh-pad" data-next={nextDir === 1} onClick={() => tapRef.current(1)}>
              →
            </button>
          </div>
        </>
      )}

      {phase === "success" && (
        <div className="sh-result" data-kind="success">
          <b>🛒 훔치기 성공!</b>
          <p>
            {item.emoji} {item.name} 획득 · 남은 시간 점수 <b>{score}</b>
          </p>
          <p>최고 기록 {best}</p>
          <button className="mt-btn mt-btn-accent" onClick={reset}>
            다시 도전
          </button>
        </div>
      )}

      {phase === "fail" && (
        <div className="sh-result" data-kind="fail">
          <b>🚨 딱 걸렸습니다</b>
          <p>
            {count} / {TARGET} 번 · 10초 안에 100번을 채우지 못했습니다
          </p>
          <button className="mt-btn mt-btn-accent" onClick={reset}>
            다시 도전
          </button>
        </div>
      )}

      <p className="mg-note">{notice}</p>
    </div>
  );
}
