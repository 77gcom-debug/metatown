"use client";

import { useCallback, useEffect, useState } from "react";
import { GAMES, multiSpot, readBest, readRank, type GameId, type RankEntry } from "@/lib/games";
import TetrisGame from "./TetrisGame";
import TableTennisGame from "./TableTennisGame";
import BadmintonGame from "./BadmintonGame";
import BowlingGame from "./BowlingGame";
import BasketballGame from "./BasketballGame";
import FutsalGame from "./FutsalGame";
import BilliardsGame from "./BilliardsGame";
import HikingGame from "./HikingGame";
import StoreHeistGame from "./StoreHeistGame";

function readAllBest(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const game of GAMES) map[game.id] = readBest(game.id);
  return map;
}

function readAllRank(): Record<string, RankEntry[]> {
  const map: Record<string, RankEntry[]> = {};
  for (const game of GAMES) map[game.id] = readRank(game.id);
  return map;
}

export default function GameHub({
  onClose,
  initialGame,
  roomId,
  myName,
  opponents,
  onScore,
  onOpenGame,
}: {
  onClose: () => void;
  initialGame?: GameId | null;
  /** 같은 대전 방 id — 참가자끼리 점수를 공유한다. */
  roomId?: string | null;
  myName?: string;
  opponents?: Record<string, { name: string; score: number; done: boolean }>;
  onScore?: (score: number, done: boolean) => void;
  /** 2인 이상 게임을 열면 전체 공지 초대를 보낸다. */
  onOpenGame?: (id: GameId) => void;
}) {
  const [active, setActive] = useState<GameId | null>(initialGame ?? null);
  const [best, setBest] = useState<Record<string, number>>({});
  const [rank, setRank] = useState<Record<string, RankEntry[]>>({});
  const [myScore, setMyScore] = useState<{ score: number; done: boolean } | null>(null);

  const report = useCallback(
    (score: number, done: boolean) => {
      setMyScore({ score, done });
      onScore?.(score, done);
    },
    [onScore]
  );

  useEffect(() => {
    setBest(readAllBest());
    setRank(readAllRank());
  }, []);

  // 게임을 마치고 목록/다른 게임으로 돌아올 때 기록을 다시 읽는다.
  useEffect(() => {
    setBest(readAllBest());
    setRank(readAllRank());
  }, [active]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (active) setActive(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, onClose]);

  const meta = active ? GAMES.find((game) => game.id === active) ?? null : null;
  const inDuel = Boolean(roomId && active && multiSpot(active));
  const rivals = Object.entries(opponents ?? {}).map(([id, value]) => ({ id, ...value }));
  const allDone = Boolean(myScore?.done) && rivals.length > 0 && rivals.every((rival) => rival.done);
  const bestRival = rivals.reduce((max, rival) => Math.max(max, rival.score), 0);
  const verdict = allDone
    ? (myScore as { score: number }).score > bestRival
      ? "🏆 대전 승리!"
      : (myScore as { score: number }).score === bestRival
        ? "🤝 무승부"
        : "😢 대전 패배"
    : null;

  const renderGame = () => {
    switch (active) {
      case "tetris":
        return <TetrisGame />;
      case "tt":
        return <TableTennisGame onScore={report} />;
      case "badminton":
        return <BadmintonGame onScore={report} />;
      case "bowling":
        return <BowlingGame />;
      case "basketball":
        return <BasketballGame />;
      case "futsal":
        return <FutsalGame onScore={report} />;
      case "billiards":
        return <BilliardsGame onScore={report} />;
      case "hiking":
        return <HikingGame />;
      case "storeHeist":
        return <StoreHeistGame />;
      default:
        return null;
    }
  };

  return (
    <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="mt-modal mg-modal" role="dialog" aria-modal="true" aria-labelledby="mg-title">
        <div className="mt-modal-head">
          <div>
            <h2 id="mg-title">{meta ? `${meta.emoji} ${meta.name}` : "🎮 미니게임"}</h2>
            <p>{meta ? meta.hint : "9가지 미니게임. 최고 기록은 이 기기에 저장됩니다."}</p>
          </div>
          <button className="mt-close" onClick={active ? () => setActive(null) : onClose} aria-label="닫기">
            ×
          </button>
        </div>

        {active ? (
          <>
            <div className="mt-actions mg-back-row">
              <button
                className="mt-btn"
                onClick={() => {
                  setActive(null);
                  setMyScore(null);
                }}
              >
                ← 게임 목록
              </button>
            </div>
            {inDuel && (
              <div className="mg-duel">
                <div className="mg-duel-head">⚔️ 실시간 대전 · 점수 동기화</div>
                <div className="mg-duel-row" data-me>
                  <span>나{myName ? ` (${myName})` : ""}</span>
                  <b>{myScore ? myScore.score : "-"}</b>
                </div>
                {rivals.map((rival) => (
                  <div className="mg-duel-row" key={rival.id} data-done={rival.done}>
                    <span>
                      {rival.name}
                      {rival.done ? " · 종료" : ""}
                    </span>
                    <b>{rival.score}</b>
                  </div>
                ))}
                {rivals.length === 0 && <p className="mg-duel-empty">상대 참가를 기다리는 중…</p>}
                {verdict && <div className="mg-duel-result">{verdict}</div>}
              </div>
            )}
            <div className="mg-rank">
              <div className="mg-rank-head">🏆 랭킹 Top 5</div>
              {(rank[active] ?? []).length > 0 ? (
                <ol className="mg-rank-list">
                  {(rank[active] ?? []).map((entry, index) => (
                    <li key={`${entry.name}-${index}`}>
                      <span>
                        {index + 1}위 {entry.name}
                      </span>
                      <b>{entry.score}</b>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="mg-rank-empty">아직 기록이 없습니다 — 한 판 플레이해 보세요.</p>
              )}
            </div>
            {renderGame()}
          </>
        ) : (
          <div className="mg-grid">
            {GAMES.map((game) => (
              <button
                key={game.id}
                className="mg-card"
                style={{ borderColor: `${game.accent}55` }}
                onClick={() => {
                  setActive(game.id);
                  setMyScore(null);
                  onOpenGame?.(game.id);
                }}
              >
                <span className="mg-card-emoji" style={{ background: `${game.accent}18` }}>
                  {game.emoji}
                </span>
                <span className="mg-card-body">
                  <b>{game.name}</b>
                  <span>{game.desc}</span>
                </span>
                <span className="mg-card-best">{best[game.id] ? `최고 ${best[game.id]}` : "기록 없음"}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
