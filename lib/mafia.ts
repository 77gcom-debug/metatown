// 마피아 게임 엔진 — 순수 로직(화면과 분리)
// 참가자(사람 + AI)에게 역할을 배정하고, 밤→낮→투표 사이클과 승리 조건을 계산한다.

export type MafiaRole = "mafia" | "doctor" | "police" | "citizen";
export type MafiaPhase = "night" | "day" | "vote" | "result";
export type MafiaWinner = "mafia" | "citizen" | null;

export type MafiaPlayer = {
  id: number;
  name: string;
  role: MafiaRole;
  alive: boolean;
  isBot: boolean;
  /** 같은 맵 안에서 배정된 개인 방 번호 (1부터) */
  room: number;
};

export type MafiaState = {
  phase: MafiaPhase;
  day: number;
  players: MafiaPlayer[];
  log: string[];
  myId: number;
  /** 지난 밤 마피아에게 지목된 사람(생존 시) */
  nightVictim: number | null;
  nightSaved: boolean;
  /** 경찰(나)이 조사한 결과 — 대상 id → 역할 */
  investigated: Record<number, MafiaRole>;
  /** 직전 투표로 처형된 사람 */
  executedId: number | null;
  winner: MafiaWinner;
};

export function roleLabel(role: MafiaRole): string {
  switch (role) {
    case "mafia":
      return "마피아";
    case "doctor":
      return "의사";
    case "police":
      return "경찰";
    default:
      return "시민";
  }
}

export function roleEmoji(role: MafiaRole): string {
  switch (role) {
    case "mafia":
      return "🔪";
    case "doctor":
      return "🩺";
    case "police":
      return "🔍";
    default:
      return "🙂";
  }
}

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pick<T>(arr: T[]): T | null {
  if (!arr.length) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

/** 게임 생성 — 참가자 이름 목록과 나의 인덱스로 역할/방을 배정한다. */
export function createGame(names: string[], myIndex: number): MafiaState {
  const n = names.length;
  const mafiaCount = Math.max(1, Math.round(n / 4));
  const indexList = shuffle([...Array(n).keys()]);
  const mafiaIds = new Set(indexList.slice(0, mafiaCount));
  const others = indexList.slice(mafiaCount);
  const doctorId = others[0] ?? -1;
  const policeId = others[1] ?? -1;

  const players: MafiaPlayer[] = names.map((name, i) => {
    let role: MafiaRole = "citizen";
    if (mafiaIds.has(i)) role = "mafia";
    else if (i === doctorId) role = "doctor";
    else if (i === policeId) role = "police";
    return { id: i, name, role, alive: true, isBot: i !== myIndex, room: i + 1 };
  });

  return {
    phase: "night",
    day: 1,
    players,
    myId: myIndex,
    log: [`🌙 1일차 밤이 시작되었습니다. 모두 자기 방으로 들어갑니다.`],
    nightVictim: null,
    nightSaved: false,
    investigated: {},
    executedId: null,
    winner: null,
  };
}

export function alivePlayers(state: MafiaState): MafiaPlayer[] {
  return state.players.filter((p) => p.alive);
}

function finalize(state: MafiaState): MafiaState {
  const aliveMafia = state.players.filter((p) => p.alive && p.role === "mafia").length;
  const aliveOthers = state.players.filter((p) => p.alive && p.role !== "mafia").length;
  if (aliveMafia === 0) {
    return { ...state, winner: "citizen", phase: "result", log: [...state.log, "🎉 마피아를 모두 잡았습니다. 시민 팀 승리!"] };
  }
  if (aliveMafia >= aliveOthers) {
    return { ...state, winner: "mafia", phase: "result", log: [...state.log, "🔪 마피아가 마을을 장악했습니다. 마피아 팀 승리!"] };
  }
  return state;
}

/** 한 밤을 진행한다. pick 은 나의 역할에 따라 (마피아=지목, 의사=보호, 경찰=조사) 대상 id. */
export function resolveNight(state: MafiaState, pickId: number | null): MafiaState {
  const players = state.players.map((p) => ({ ...p }));
  const me = players[state.myId];
  const alive = players.filter((p) => p.alive);
  const aliveMafia = alive.filter((p) => p.role === "mafia");
  const aliveNonMafia = alive.filter((p) => p.role !== "mafia");
  const investigated = { ...state.investigated };
  const log = [...state.log];

  // 1) 마피아의 지목
  let killTarget: MafiaPlayer | null = null;
  if (aliveMafia.length) {
    const valid = (id: number | null) =>
      id != null && players[id] != null && players[id].alive && players[id].role !== "mafia" ? players[id] : null;
    if (me.alive && me.role === "mafia") {
      killTarget = valid(pickId) ?? pick(aliveNonMafia);
    } else {
      killTarget = pick(aliveNonMafia);
    }
  }

  // 2) 의사의 보호
  let saveTarget: MafiaPlayer | null = null;
  if (alive.some((p) => p.role === "doctor")) {
    if (me.alive && me.role === "doctor") {
      saveTarget = pickId != null && players[pickId]?.alive ? players[pickId] : pick(alive);
    } else {
      saveTarget = pick(alive);
    }
  }

  // 3) 경찰의 조사 (나에게만 결과 공개)
  if (alive.some((p) => p.role === "police")) {
    let target: MafiaPlayer | null = null;
    if (me.alive && me.role === "police") {
      target = pickId != null && players[pickId]?.alive && pickId !== me.id ? players[pickId] : pick(alive.filter((p) => p.id !== me.id));
    } else {
      const cop = alive.find((p) => p.role === "police");
      target = pick(alive.filter((p) => p.id !== (cop?.id ?? -1)));
    }
    if (target) investigated[target.id] = target.role;
  }

  const saved = Boolean(killTarget && saveTarget && killTarget.id === saveTarget.id);
  if (killTarget && saved) {
    log.push(`☀️ ${state.day}일차 아침 — 의사의 활약으로 아무도 죽지 않았습니다.`);
  } else if (killTarget) {
    killTarget.alive = false;
    log.push(`☀️ ${state.day}일차 아침 — ${killTarget.name} 님이 마피아에게 살해당했습니다.`);
  } else {
    log.push(`☀️ ${state.day}일차 아침 — 평화로운 밤이었습니다.`);
  }

  const next: MafiaState = {
    ...state,
    players,
    log,
    investigated,
    phase: "day",
    nightVictim: killTarget && !saved ? killTarget.id : null,
    nightSaved: saved,
    executedId: null,
  };
  return finalize(next);
}

/** 투표를 진행한다. pickId 는 내가 찍은 대상(생존자 중 나 제외). */
export function resolveVote(state: MafiaState, pickId: number | null): MafiaState {
  const players = state.players.map((p) => ({ ...p }));
  const alive = players.filter((p) => p.alive);
  const log = [...state.log, `🗳️ ${state.day}일차 투표를 시작합니다.`];
  const tally: Record<number, number> = {};

  for (const voter of alive) {
    let target: MafiaPlayer | null = null;
    if (voter.id === state.myId) {
      target = pickId != null && players[pickId]?.alive && pickId !== voter.id ? players[pickId] : null;
      if (!target) target = pick(alive.filter((p) => p.id !== voter.id));
    } else if (voter.role === "mafia") {
      target = pick(alive.filter((p) => p.role !== "mafia" && p.id !== voter.id));
    } else {
      target = pick(alive.filter((p) => p.id !== voter.id));
    }
    if (target) {
      tally[target.id] = (tally[target.id] || 0) + 1;
      log.push(`${voter.name} → ${target.name}`);
    }
  }

  let best = 0;
  let bestIds: number[] = [];
  for (const [idStr, count] of Object.entries(tally)) {
    const id = Number(idStr);
    if (count > best) {
      best = count;
      bestIds = [id];
    } else if (count === best) {
      bestIds.push(id);
    }
  }

  let executed: MafiaPlayer | null = null;
  if (best > 0 && bestIds.length === 1) executed = players[bestIds[0]];
  if (executed) {
    executed.alive = false;
    log.push(`⚖️ ${executed.name} 님이 처형되었습니다. (정체: ${roleLabel(executed.role)})`);
  } else {
    log.push("⚖️ 표가 갈려 아무도 처형되지 않았습니다.");
  }

  const next: MafiaState = { ...state, players, log, executedId: executed ? executed.id : null };
  const finalized = finalize(next);
  if (finalized.winner) return finalized;

  return {
    ...finalized,
    phase: "night",
    day: state.day + 1,
    nightVictim: null,
    nightSaved: false,
    investigated: finalized.investigated,
    log: [...finalized.log, `🌙 ${state.day + 1}일차 밤이 시작되었습니다.`],
  };
}

/** 낮(토론) 단계에서 보여줄 AI 참가자들의 추측 대사 */
export function dayChatter(state: MafiaState): string[] {
  const alive = alivePlayers(state).filter((p) => p.id !== state.myId);
  if (alive.length === 0) return [];
  const victim = state.nightVictim != null ? state.players[state.nightVictim] : null;
  const target = pick(alive);
  const lines: string[] = [];
  if (victim) lines.push(`${target?.name}: "${victim.name} 님이 죽었어요. 누가 그랬을까요?"`);
  else if (state.nightSaved) lines.push(`${target?.name}: "의사가 살린 것 같아요. 오늘은 신중히 투표해요."`);
  else lines.push(`${target?.name}: "아무 일도 없었네요. 그래도 방심은 금물이에요."`);
  const suspect = pick(alive.filter((p) => p.id !== target?.id));
  if (suspect) lines.push(`${suspect.name}: "저는 ${target?.name} 님이 조금 수상해 보여요."`);
  return lines;
}
