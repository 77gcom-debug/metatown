"use client";

import { useEffect, useState } from "react";
import { GAMES, readBest, type GameId } from "@/lib/games";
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

export default function GameHub({ onClose, initialGame }: { onClose: () => void; initialGame?: GameId | null }) {
  const [active, setActive] = useState<GameId | null>(initialGame ?? null);
  const [best, setBest] = useState<Record<string, number>>({});

  useEffect(() => {
    setBest(readAllBest());
  }, []);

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

  const renderGame = () => {
    switch (active) {
      case "tetris":
        return <TetrisGame />;
      case "tt":
        return <TableTennisGame />;
      case "badminton":
        return <BadmintonGame />;
      case "bowling":
        return <BowlingGame />;
      case "basketball":
        return <BasketballGame />;
      case "futsal":
        return <FutsalGame />;
      case "billiards":
        return <BilliardsGame />;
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
              <button className="mt-btn" onClick={() => setActive(null)}>
                ← 게임 목록
              </button>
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
                onClick={() => setActive(game.id)}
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
