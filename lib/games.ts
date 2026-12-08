// 미니게임 메타데이터와 최고 기록 저장
export type GameId =
  | "tetris"
  | "tt"
  | "badminton"
  | "bowling"
  | "billiards"
  | "basketball"
  | "futsal"
  | "hiking"
  | "storeHeist";

export type GameMeta = {
  id: GameId;
  name: string;
  emoji: string;
  desc: string;
  hint: string;
  accent: string;
};

export const GAMES: GameMeta[] = [
  { id: "futsal", name: "풋살", emoji: "⚽", desc: "옥상 풋살 포탈로 입장 — 2명 이상 모이면 경기 시작", hint: "WASD 이동 · 공에 닿으면 드리블 · 상대와 경합하면 기절 · 코너킥/골킥/스로인 자동", accent: "#16a34a" },
  { id: "basketball", name: "농구", emoji: "🏀", desc: "파워 조절 자유투로 골대를 노리세요", hint: "Space/클릭으로 파워 맞춰 슛 · 라운드마다 골대가 움직여요", accent: "#ea580c" },
  { id: "tetris", name: "테트리스", emoji: "🧱", desc: "블록을 쌓아 줄을 지우세요", hint: "← → 이동 · ↑ 회전 · ↓ 낙하 · Space 즉시 낙하", accent: "#2563eb" },
  { id: "bowling", name: "볼링", emoji: "🎳", desc: "랜덤 배정된 특성으로 투구하세요", hint: "정확도·파워·특성 랜덤 배정 · 두 번 클릭으로 파워·각도 결정", accent: "#b45309" },
  { id: "billiards", name: "당구", emoji: "🎱", desc: "4구 2인 — 빨간 공 2개를 맞히면 득점", hint: "마우스 조준 · 클릭으로 샷 · 쿠션 3회 경유 시 2점 · 경과 시간 표시", accent: "#0f766e" },
  { id: "tt", name: "탁구", emoji: "🏓", desc: "2인 대전 — 좌클릭 드라이브 · 우클릭 컷", hint: "마우스로 채 이동(좌우로 휘두르면 사이드 스핀) · 좌클릭 드라이브 / 우클릭 컷 · 채에 정확히 맞춰야 리턴", accent: "#dc2626" },
  { id: "badminton", name: "배드민턴", emoji: "🏸", desc: "2인 대전 — 이동·점프·약타/강타", hint: "WASD/방향키 이동 · Space 점프 · 좌클릭 약타 / 우클릭 강타 · 셔틀콕 근처에서 타격", accent: "#7c3aed" },
  { id: "hiking", name: "등산", emoji: "⛰️", desc: "끝없는 계단을 좌우로 올라보세요", hint: "← → 번갈아 입력 · 계단을 놓치면 추락", accent: "#0d9488" },
  { id: "storeHeist", name: "물건 훔치기", emoji: "🛒", desc: "편의점 물건을 10초 안에 훔치세요", hint: "물건을 집은 뒤 10초 안에 ← → 를 번갈아 100번", accent: "#0891b2" },
];

/** 2인 이상이 함께하는 게임 — 시작 시 전체 공지로 참가자를 모은다. */
export type MultiGameId = GameId | "mafia";

export type MultiSpot = {
  id: MultiGameId;
  name: string;
  emoji: string;
  /** 방장을 포함한 정원 */
  capacity: number;
  floorId: string;
  /** 참가자가 순간이동할 좌표 */
  x: number;
  y: number;
};

export const MULTI_GAMES: MultiSpot[] = [
  { id: "futsal", name: "풋살", emoji: "⚽", capacity: 2, floorId: "roof", x: 11.5, y: 10 },
  { id: "tt", name: "탁구", emoji: "🏓", capacity: 2, floorId: "games", x: 6, y: 8.8 },
  { id: "badminton", name: "배드민턴", emoji: "🏸", capacity: 2, floorId: "games", x: 17, y: 17.8 },
  { id: "billiards", name: "당구", emoji: "🎱", capacity: 2, floorId: "games", x: 6, y: 17.8 },
  { id: "mafia", name: "마피아", emoji: "🕵️", capacity: 8, floorId: "lobby", x: 20, y: 23 },
];

/** 2인 이상 게임이면 순간이동 정보를 돌려준다. */
export function multiSpot(id: string): MultiSpot | null {
  return MULTI_GAMES.find((game) => game.id === id) ?? null;
}

const BEST_KEY = "metatown:game-best:v1";
const RANK_KEY = "metatown:game-rank:v1";
const RANK_LIMIT = 5;

export type RankEntry = { name: string; score: number; at: number };

/** 사원증 이름(없으면 게스트) — 랭킹에 기록될 이름. */
function readPlayerName(): string {
  try {
    const raw = localStorage.getItem("metatown:profile");
    const profile = raw ? (JSON.parse(raw) as { name?: unknown }) : null;
    if (profile && typeof profile.name === "string" && profile.name.trim()) return profile.name.trim().slice(0, 10);
    const userRaw = localStorage.getItem("metatown:kakao-user");
    const user = userRaw ? (JSON.parse(userRaw) as { nickname?: unknown }) : null;
    if (user && typeof user.nickname === "string" && user.nickname.trim()) return user.nickname.trim().slice(0, 10);
  } catch {
    /* 저장소 접근 실패는 무시 */
  }
  return "게스트";
}

/** 게임별 상위 5위 기록 */
export function readRank(id: GameId): RankEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(RANK_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, RankEntry[]>) : {};
    const list = parsed?.[id];
    return Array.isArray(list) ? list.slice(0, RANK_LIMIT) : [];
  } catch {
    return [];
  }
}

/** 이번 판 점수를 랭킹에 반영하고 상위 5위를 돌려준다. (같은 이름은 최고 점수로 합친다) */
export function saveRank(id: GameId, score: number): RankEntry[] {
  if (typeof window === "undefined") return [];
  const value = Math.round(score);
  if (!Number.isFinite(value) || value <= 0) return readRank(id);
  const name = readPlayerName();
  const list = readRank(id);
  const at = Date.now();
  const found = list.some((entry) => entry.name === name);
  const next = found
    ? list.map((entry) => (entry.name === name ? { ...entry, score: Math.max(entry.score, value), at } : entry))
    : [...list, { name, score: value, at }];
  next.sort((a, b) => b.score - a.score);
  const top = next.slice(0, RANK_LIMIT);
  try {
    const raw = localStorage.getItem(RANK_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, RankEntry[]>) : {};
    parsed[id] = top;
    localStorage.setItem(RANK_KEY, JSON.stringify(parsed));
  } catch {
    /* 저장 실패는 무시 */
  }
  return top;
}

export function readBest(id: GameId): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    return Number(parsed?.[id]) || 0;
  } catch {
    return 0;
  }
}

export function saveBest(id: GameId, score: number): number {
  if (typeof window === "undefined") return score;
  try {
    const raw = localStorage.getItem(BEST_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    const best = Math.max(Number(parsed?.[id]) || 0, Math.round(score));
    parsed[id] = best;
    localStorage.setItem(BEST_KEY, JSON.stringify(parsed));
    saveRank(id, score);
    return best;
  } catch {
    return Math.round(score);
  }
}
