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
