"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createGame,
  dayChatter,
  resolveNight,
  resolveVote,
  roleEmoji,
  roleLabel,
  type MafiaPlayer,
  type MafiaRole,
  type MafiaState,
} from "@/lib/mafia";

// 참가 후보(로스터)는 원래 맵의 실제 캐릭터들로부터 전달받는다.
const PREP_SECONDS = 30; // 게임 시작 후 준비(참가 마감) 시간
const PHASE_TITLE: Record<MafiaState["phase"], string> = {
  night: "🌙 밤",
  day: "☀️ 낮",
  vote: "🗳️ 투표",
  result: "🏁 결과",
};

export default function MafiaGame({
  roster,
  autoJoin = false,
  minimized,
  onMinimize,
  onExit,
  onStatus,
}: {
  roster: { id: string; name: string }[];
  /** 초대를 수락해 들어왔으면 로비에서 바로 '참가함' 상태로 시작한다. */
  autoJoin?: boolean;
  minimized: boolean;
  onMinimize: () => void;
  onExit: () => void;
  onStatus: (running: boolean, ids: string[]) => void;
}) {
  const [lobby, setLobby] = useState<{ joined: string[]; feed: string[] }>(() =>
    autoJoin
      ? { joined: ["self"], feed: ["초대를 수락해 참가했습니다 — 곧 게임을 시작할 수 있습니다"] }
      : { joined: [], feed: [] }
  );
  const [game, setGame] = useState<MafiaState | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [activeIds, setActiveIds] = useState<string[]>([]);
  const [prepEndsAt, setPrepEndsAt] = useState<number | null>(null);
  const [prepLeft, setPrepLeft] = useState(PREP_SECONDS);

  const lobbyRef = useRef(lobby);
  useEffect(() => {
    lobbyRef.current = lobby;
  }, [lobby]);

  const beginGame = useCallback(() => {
    setPrepEndsAt(null);
    const participants = roster.filter((r) => lobbyRef.current.joined.includes(r.id));
    if (!lobbyRef.current.joined.includes("self") || participants.length < 4) {
      setLobby((prev) => ({
        ...prev,
        feed: [...prev.feed, "인원이 부족해 시작하지 못했습니다. 각자 참가를 눌러주세요."].slice(-5),
      }));
      return;
    }
    const names = participants.map((p) => p.name);
    const myIndex = Math.max(0, participants.findIndex((p) => p.id === "self"));
    setTarget(null);
    setActiveIds(participants.map((p) => p.id));
    setGame(createGame(names, myIndex));
  }, [roster]);

  // 게임 시작 후 30초 준비 시간 — 그동안 각자 참가를 마칠 수 있다.
  useEffect(() => {
    if (prepEndsAt == null) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((prepEndsAt - Date.now()) / 1000));
      setPrepLeft(left);
      if (left <= 0) beginGame();
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [prepEndsAt, beginGame]);

  useEffect(() => {
    const running = game != null && game.winner === null;
    onStatus(running, running ? activeIds : []);
  }, [game, activeIds, onStatus]);

  // 봇들은 각자 스스로 '참가'한다 — 플레이어가 대신 눌러주지 않는다.
  useEffect(() => {
    if (game) return; // 게임 중에는 참가 시뮬레이션 중지
    const botIds = roster.filter((r) => r.id !== "self").map((r) => r.id);
    const nameOf = (id: string) => roster.find((r) => r.id === id)?.name ?? "참가자";
    const timer = setInterval(() => {
      setLobby((prev) => {
        const botsIn = prev.joined.filter((id) => id !== "self").length;
        if (botsIn >= 5) return prev;
        const remaining = botIds.filter((id) => !prev.joined.includes(id));
        if (!remaining.length) return prev;
        const id = remaining[Math.floor(Math.random() * remaining.length)];
        return {
          joined: [...prev.joined, id],
          feed: [...prev.feed, `${nameOf(id)} 님이 참가했습니다`].slice(-5),
        };
      });
    }, 700);
    return () => clearInterval(timer);
  }, [game, roster]);

  if (minimized) return null;

  const joinSelf = () => {
    setLobby((prev) =>
      prev.joined.includes("self")
        ? {
            joined: prev.joined.filter((id) => id !== "self"),
            feed: [...prev.feed, "내가 참가를 취소했습니다"].slice(-5),
          }
        : {
            joined: [...prev.joined, "self"],
            feed: [...prev.feed, "내가 참가했습니다"].slice(-5),
          }
    );
  };

  const startPrep = () => {
    if (prepEndsAt != null) return;
    setPrepLeft(PREP_SECONDS);
    setPrepEndsAt(Date.now() + PREP_SECONDS * 1000);
    setLobby((prev) => ({
      ...prev,
      feed: [...prev.feed, `${PREP_SECONDS}초 준비 시간을 시작합니다. 각자 참가하세요!`].slice(-5),
    }));
  };

  const cancelPrep = () => {
    setPrepEndsAt(null);
    setPrepLeft(PREP_SECONDS);
    setLobby((prev) => ({ ...prev, feed: [...prev.feed, "준비 시간을 취소했습니다"].slice(-5) }));
  };

  const canStart = lobby.joined.includes("self") && lobby.joined.length >= 4;

  return (
    <div
      className="mt-backdrop"
      onClick={(event) => {
        if (event.target !== event.currentTarget) return;
        if (game && game.winner === null) onMinimize();
        else onExit();
      }}
    >
      <div className="mt-modal mf-modal" role="dialog" aria-modal="true" aria-labelledby="mf-title">
        <div className="mt-modal-head">
          <div>
            <h2 id="mf-title">🕵️ 마피아 게임</h2>
            <p>
              {game
                ? `${PHASE_TITLE[game.phase]} · ${game.day}일차 · 생존 ${game.players.filter((p) => p.alive).length}명`
                : prepEndsAt != null
                  ? `⏳ 준비 시간 ${prepLeft}초 · 곧 게임이 시작됩니다`
                  : "각자 참가를 누른 사람만 같은 맵의 개인 방에 배정됩니다. 시작 후 30초 준비 시간이 있습니다."}
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {game && game.winner === null && (
              <button className="mt-btn" style={{ padding: "4px 10px", fontSize: 12 }} onClick={onMinimize}>
                지도 보기
              </button>
            )}
            <button className="mt-close" onClick={onExit} aria-label="닫기">
              ×
            </button>
          </div>
        </div>

        {game ? (
          <GameView
            game={game}
            target={target}
            onTarget={setTarget}
            setGame={(next) => {
              setTarget(null);
              setGame(next);
            }}
            onRestart={() => setGame(null)}
          />
        ) : (
          <LobbyView
            roster={roster}
            joined={lobby.joined}
            feed={lobby.feed}
            canStart={canStart}
            prepLeft={prepEndsAt != null ? prepLeft : null}
            onJoinSelf={joinSelf}
            onStart={startPrep}
            onStartNow={beginGame}
            onCancelPrep={cancelPrep}
            onClose={onExit}
          />
        )}
      </div>
    </div>
  );
}

function LobbyView({
  roster,
  joined,
  feed,
  canStart,
  prepLeft,
  onJoinSelf,
  onStart,
  onStartNow,
  onCancelPrep,
  onClose,
}: {
  roster: { id: string; name: string }[];
  joined: string[];
  feed: string[];
  canStart: boolean;
  prepLeft: number | null;
  onJoinSelf: () => void;
  onStart: () => void;
  onStartNow: () => void;
  onCancelPrep: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <div className="mf-roster">
        {roster.map(({ id, name }) => {
          const isJoined = joined.includes(id);
          const isSelf = id === "self";
          return (
            <button
              key={id}
              className="mf-chip"
              data-joined={isJoined}
              data-me={isSelf}
              onClick={isSelf ? onJoinSelf : undefined}
              disabled={!isSelf}
              style={isSelf ? undefined : { cursor: "default" }}
            >
              <b>
                {name}
                {isSelf ? " (나)" : ""}
              </b>
              <span>{isJoined ? "참가함" : isSelf ? "👉 참가하기" : "대기 중"}</span>
            </button>
          );
        })}
      </div>

      <div className="mf-feed">
        {feed.length ? feed.map((line, i) => <div key={i}>· {line}</div>) : <div>· 각자 참가 버튼을 누르는 중…</div>}
      </div>

      <div className="mt-row">
        <span>참가 인원</span>
        <b>
          {joined.length}명 {joined.length < 4 ? "(최소 4명)" : ""}
        </b>
      </div>

      <div className="mf-rules">
        <b>규칙</b>
        <ul>
          <li>마피아는 매 밤 시민 1명을 지목하고, 의사는 1명을 보호합니다.</li>
          <li>경찰은 밤마다 1명을 조사해 마피아 여부를 알 수 있습니다.</li>
          <li>낮에 모두 투표해 최다 득표자를 처형합니다.</li>
          <li>마피아를 모두 처형하면 시민 승리, 마피아가 수적으로 우세해지면 마피아 승리!</li>
        </ul>
      </div>

      {prepLeft != null && (
        <div className="mf-prep">
          <b>⏳ 준비 시간 {prepLeft}초</b>
          <span>곧 게임이 시작됩니다. 아직이라면 각자 참가를 눌러주세요.</span>
        </div>
      )}

      <div className="mt-actions">
        {prepLeft != null ? (
          <>
            <button className="mt-btn" onClick={onCancelPrep}>
              준비 취소
            </button>
            <button className="mt-btn" onClick={onStartNow}>
              바로 시작
            </button>
            <button className="mt-btn mt-btn-accent" disabled>
              ⏳ 준비 중… {prepLeft}s
            </button>
          </>
        ) : (
          <>
            <button className="mt-btn" onClick={onClose}>
              닫기
            </button>
            <button className="mt-btn mt-btn-accent" onClick={onStart} disabled={!canStart}>
              게임 시작 ({joined.length}명) →
            </button>
          </>
        )}
      </div>
    </>
  );
}

function GameView({
  game,
  target,
  onTarget,
  setGame,
  onRestart,
}: {
  game: MafiaState;
  target: number | null;
  onTarget: (id: number) => void;
  setGame: (next: MafiaState) => void;
  onRestart: () => void;
}) {
  const me = game.players[game.myId];
  const alive = game.players.filter((p) => p.alive);

  const eligible = useMemo(() => {
    if (!me.alive) return new Set<number>();
    if (game.phase === "night") {
      if (me.role === "mafia") return new Set(alive.filter((p) => p.role !== "mafia").map((p) => p.id));
      if (me.role === "doctor") return new Set(alive.map((p) => p.id));
      if (me.role === "police") return new Set(alive.filter((p) => p.id !== me.id).map((p) => p.id));
      return new Set<number>();
    }
    if (game.phase === "vote") return new Set(alive.filter((p) => p.id !== me.id).map((p) => p.id));
    return new Set<number>();
  }, [game.phase, me.alive, me.role, me.id, alive]);

  const needsPick = game.phase === "night" && eligible.size > 0;
  const canConfirm = game.phase === "vote" ? (me.alive ? target != null : true) : needsPick ? target != null : true;

  const roleVisible = (p: MafiaPlayer): MafiaRole | null => {
    if (!p.alive) return p.role;
    if (game.phase === "result") return p.role;
    if (p.id === me.id) return p.role;
    if (me.role === "mafia" && p.role === "mafia") return p.role;
    if (me.role === "police" && game.investigated[p.id]) return game.investigated[p.id];
    return null;
  };

  const actionLabel = () => {
    if (game.phase === "vote") {
      if (!me.alive) return "투표 진행";
      return target != null ? `${game.players[target].name} 님에게 투표` : "대상 선택";
    }
    if (game.phase === "night") {
      if (me.role === "mafia" && me.alive) return target != null ? `${game.players[target].name} 님 지목` : "지목 대상 선택";
      if (me.role === "doctor" && me.alive) return target != null ? `${game.players[target].name} 님 보호` : "보호 대상 선택";
      if (me.role === "police" && me.alive) return target != null ? `${game.players[target].name} 님 조사` : "조사 대상 선택";
      return "밤 보내기";
    }
    return "확인";
  };

  const onMain = () => {
    if (!canConfirm) return;
    if (game.phase === "night") {
      setGame(resolveNight(game, target));
    } else if (game.phase === "vote") {
      setGame(resolveVote(game, target));
    } else if (game.phase === "day") {
      setGame({ ...game, phase: "vote" });
    }
  };

  const policeNotes = Object.entries(game.investigated).map(([idStr, role]) => {
    const p = game.players[Number(idStr)];
    return `${p?.name ?? "?"} → ${roleEmoji(role)} ${roleLabel(role)}`;
  });

  const mapHint =
    game.phase === "vote"
      ? "처형할 사람의 방을 누르세요"
      : game.phase === "night"
        ? me.alive && eligible.size > 0
          ? "방을 눌러 대상을 선택하세요"
          : "밤에는 행동이 없습니다 · 밤을 보내세요"
        : game.phase === "day"
          ? "생존자 현황을 확인하세요"
          : "";

  return (
    <>
      <div className="mf-status">
        <span className="mf-role">
          내 역할 {roleEmoji(me.role)} {roleLabel(me.role)}
          {me.alive ? "" : " · 사망(관전)"}
        </span>
        {me.role === "mafia" && (
          <span className="mf-mates">
            동료:{" "}
            {game.players
              .filter((p) => p.role === "mafia" && p.id !== me.id)
              .map((p) => p.name)
              .join(", ") || "없음"}
          </span>
        )}
      </div>

      {me.role === "police" && policeNotes.length > 0 && (
        <div className="mf-notes">
          <b>🔍 조사 기록</b>
          <span>{policeNotes.join(" · ")}</span>
        </div>
      )}

      <div className="mf-section-title">
        같은 마을 · 각자의 방 <span>{mapHint}</span>
      </div>
      <div className="mf-map">
        {game.players.map((p) => {
          const role = roleVisible(p);
          const selectable = eligible.has(p.id);
          const isTarget = target === p.id;
          return (
            <button
              key={p.id}
              className="mf-room"
              data-me={p.id === me.id}
              data-dead={!p.alive}
              data-selectable={selectable}
              data-pick={isTarget}
              onClick={() => selectable && onTarget(p.id)}
              disabled={!selectable}
            >
              <span className="mf-room-no">방 {p.room}</span>
              <b>{p.name}</b>
              <span className="mf-room-role">
                {!p.alive ? "💀 " : ""}
                {role ? `${roleEmoji(role)} ${roleLabel(role)}` : "❓"}
              </span>
            </button>
          );
        })}
      </div>

      {game.phase === "day" && (
        <div className="mf-day">
          {dayChatter(game).map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}

      <div className="mf-log">
        {game.log.slice(-8).map((line, i) => (
          <div key={i}>{line}</div>
        ))}
      </div>

      {game.phase === "result" ? (
        <div className="mf-result">
          <h3>{game.winner === "mafia" ? "🔪 마피아 팀 승리!" : "🎉 시민 팀 승리!"}</h3>
          <div className="mf-roster">
            {game.players.map((p) => (
              <span key={p.id} className="mf-chip" data-joined data-me={p.id === me.id}>
                <b>{p.name}</b>
                <span>
                  {roleEmoji(p.role)} {roleLabel(p.role)}
                  {p.alive ? "" : " · 사망"}
                </span>
              </span>
            ))}
          </div>
          <div className="mt-actions">
            <button className="mt-btn" onClick={onRestart}>
              다시 하기
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-actions">
          <button className="mt-btn mt-btn-accent" onClick={onMain} disabled={!canConfirm}>
            {game.phase === "day" ? "토론 후 투표 →" : actionLabel()}
          </button>
        </div>
      )}
    </>
  );
}
