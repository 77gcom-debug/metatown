// 미니게임 메타데이터와 최고 기록 저장
export type GameId =
  | "tetris"
  | "tt"
  | "badminton"
  | "bowling"
  | "billiards"
  | "basketball"
  | "futsal"
  | "hiking";

export type GameMeta = {
  id: GameId;
  name: string;
  emoji: string;
  desc: string;
  hint: string;
  accent: string;
};

export const GAMES: GameMeta[] = [
  { id: "futsal", name: "풋살", emoji: "⚽", desc: "패널티 킥으로 골을 노려보세요", hint: "클릭으로 조준 → 슛", accent: "#16a34a" },
  { id: "basketball", name: "농구", emoji: "🏀", desc: "파워를 맞춰 슛을 성공시키세요", hint: "클릭으로 슛", accent: "#ea580c" },
  { id: "tetris", name: "테트리스", emoji: "🧱", desc: "블록을 쌓아 줄을 지우세요", hint: "← → 이동 · ↑ 회전 · ↓ 낙하 · Space 즉시 낙하", accent: "#2563eb" },
  { id: "bowling", name: "볼링", emoji: "🎳", desc: "파워와 각도로 핀을 쓰러뜨리세요", hint: "두 번 클릭으로 파워·각도 결정", accent: "#b45309" },
  { id: "billiards", name: "당구", emoji: "🎱", desc: "조준과 힘으로 공을 포켓에 넣으세요", hint: "마우스로 조준 · 클릭으로 샷", accent: "#0f766e" },
  { id: "tt", name: "탁구", emoji: "🏓", desc: "AI와 랠리를 이어가세요", hint: "마우스 또는 ↑ ↓ 로 라켓 이동", accent: "#dc2626" },
  { id: "badminton", name: "배드민턴", emoji: "🏸", desc: "셔틀콕을 놓치지 마세요", hint: "마우스 또는 ↑ ↓ 로 라켓 이동", accent: "#7c3aed" },
  { id: "hiking", name: "등산", emoji: "⛰️", desc: "리듬에 맞춰 정상에 오르세요", hint: "Space 또는 클릭으로 발 디디기", accent: "#0d9488" },
];

const BEST_KEY = "metatown:game-best:v1";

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
    return best;
  } catch {
    return Math.round(score);
  }
}
