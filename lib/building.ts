// 메타타운 메인 빌딩 — 층별 레이아웃 데이터
import { GAMES, type GameId } from "./games";
import type { Desk, Rect, World } from "./world";

export const BW = 40;
export const BH = 26;

export type FloorId =
  | "city"
  | "lobby"
  | "office"
  | "exec"
  | "games"
  | "roof"
  | "ceo"
  | "meeting"
  | "lounge"
  | "huddle"
  | "cafeShop"
  | "burgerShop"
  | "chickenShop"
  | "maratangShop"
  | "storeShop";

export type AreaKind = "pavement" | "road" | "marble" | "carpet" | "aisle" | "wood" | "rubber" | "concrete" | "grass";

export type Area = { rect: Rect; kind: AreaKind };

export type Furniture =
  | { type: "elevator"; rect: Rect }
  | { type: "stairs"; rect: Rect }
  | { type: "infoDesk"; rect: Rect }
  | { type: "counter"; rect: Rect }
  | { type: "fridge"; rect: Rect }
  | { type: "coffee"; rect: Rect }
  | { type: "table"; rect: Rect }
  | { type: "sofa"; rect: Rect; accent?: string }
  | { type: "plant"; x: number; y: number }
  | { type: "ashtray"; x: number; y: number }
  | { type: "building"; rect: Rect; label: string; main?: boolean; accent?: string; face?: "left" | "right"; door?: "top" | "bottom" }
  | { type: "mountain"; rect: Rect; label: string }
  | { type: "stream"; rect: Rect }
  | { type: "bridge"; rect: Rect }
  | { type: "tree"; x: number; y: number }
  | { type: "bench"; rect: Rect; accent?: string }
  | { type: "board"; rect: Rect }
  | { type: "notice"; rect: Rect }
  | { type: "pad"; rect: Rect; accent?: string }
  | { type: "shelf"; rect: Rect }
  | { type: "court"; game: GameId; rect: Rect }
  | { type: "label"; x: number; y: number; text: string; accent?: string };

export type Trigger =
  | { type: "elevator"; rect: Rect }
  | { type: "stairs"; rect: Rect; dir?: "up" | "down" }
  | { type: "info"; rect: Rect }
  | { type: "board"; rect: Rect }
  | { type: "notice"; rect: Rect }
  | { type: "enter"; rect: Rect; target: FloorId; at?: Point }
  | { type: "exit"; rect: Rect; target: FloorId; at?: Point }
  | { type: "game"; rect: Rect; game: GameId };

export type Point = { x: number; y: number };

export type Floor = {
  id: FloorId;
  label: string;
  name: string;
  world: World;
  spawn: Point;
  arrivals: { elevator: Point; stairs: Point; enter: Point };
  areas: Area[];
  walls: Rect[];
  furniture: Furniture[];
  triggers: Trigger[];
};

export const FLOOR_ORDER: FloorId[] = ["lobby", "office", "exec", "games", "roof"];

export const ELEVATOR_FLOORS: { id: FloorId; label: string; name: string }[] = [
  { id: "lobby", label: "1F", name: "로비" },
  { id: "office", label: "2F", name: "오피스" },
  { id: "exec", label: "3F", name: "임원실" },
  { id: "games", label: "4F", name: "게임존" },
  { id: "roof", label: "R", name: "옥상" },
];

const TH = 0.5;

function outerWalls(gap?: { x: number; w: number }): Rect[] {
  const walls: Rect[] = [
    { x: 0, y: 0, w: BW, h: TH },
    { x: 0, y: 0, w: TH, h: BH },
    { x: BW - TH, y: 0, w: TH, h: BH },
  ];
  if (gap) {
    if (gap.x > 0) walls.push({ x: 0, y: BH - TH, w: gap.x, h: TH });
    const right = gap.x + gap.w;
    if (right < BW) walls.push({ x: right, y: BH - TH, w: BW - right, h: TH });
  } else {
    walls.push({ x: 0, y: BH - TH, w: BW, h: TH });
  }
  return walls;
}

/** 방 벽 — 상/하단에 문 구멍을 낼 수 있다. */
function roomWalls(r: Rect, door?: { at: number; w: number; side?: "top" | "bottom" }): Rect[] {
  const walls: Rect[] = [
    { x: r.x, y: r.y + r.h - TH, w: r.w, h: TH },
    { x: r.x, y: r.y, w: r.w, h: TH },
    { x: r.x, y: r.y, w: TH, h: r.h },
    { x: r.x + r.w - TH, y: r.y, w: TH, h: r.h },
  ];
  if (!door) return walls;
  const side = door.side ?? "bottom";
  const y = side === "bottom" ? r.y + r.h - TH : r.y;
  walls[side === "bottom" ? 0 : 1] = { x: r.x, y, w: door.at - r.x, h: TH };
  const rightLen = r.x + r.w - (door.at + door.w);
  if (rightLen > 0) walls.push({ x: door.at + door.w, y, w: rightLen, h: TH });
  return walls;
}

function makeWorld(solids: Rect[], desks: Desk[] = []): World {
  return { w: BW, h: BH, tiles: new Uint8Array(BW * BH), solids, desks };
}

function gameName(game: GameId) {
  return GAMES.find((item) => item.id === game) ?? GAMES[0];
}

export function gameSpot(game: GameId) {
  const meta = gameName(game);
  return {
    kind: "game" as const,
    game,
    name: meta.name,
    emoji: meta.emoji,
    accent: meta.accent,
    desc: meta.desc,
    action: `${meta.name} 시작`,
  };
}

export function triggerNear(triggers: Trigger[], x: number, y: number): Trigger | null {
  for (const trigger of triggers) {
    const r = trigger.rect;
    if (x >= r.x - 0.15 && x <= r.x + r.w + 0.15 && y >= r.y - 0.15 && y <= r.y + r.h + 0.15) return trigger;
  }
  return null;
}

function cityFloor(): Floor {
  // 가운데 맨 위 산, 좌우로 늘어선 상가, 가운데 길, 앞쪽 대공원 배치
  const shops: Furniture[] = [
    { type: "building", rect: { x: 4, y: 2.5, w: 7, h: 4.5 }, label: "☕ 카페", accent: "#b45309", face: "right" },
    { type: "building", rect: { x: 4, y: 7.9, w: 7, h: 4 }, label: "🍔 버거집", accent: "#ea580c", face: "right" },
    { type: "building", rect: { x: 4, y: 12.8, w: 7, h: 3.9 }, label: "🍗 치킨집", accent: "#b45309", face: "right" },
    { type: "building", rect: { x: 29, y: 7.9, w: 7, h: 4 }, label: "🏪 편의점", accent: "#0ea5a4", face: "left" },
    { type: "building", rect: { x: 29, y: 12.8, w: 7, h: 3.9 }, label: "🌶️ 마라탕", accent: "#dc2626", face: "left" },
  ];
  // 상가 입구 앞 칸(매트) — 이 칸에 닿으면 해당 가게로 들어간다
  const pads: Furniture[] = [
    { type: "pad", rect: { x: 11, y: 4.2, w: 2.2, h: 1.4 }, accent: "#b45309" },
    { type: "pad", rect: { x: 11, y: 9.2, w: 2.2, h: 1.4 }, accent: "#ea580c" },
    { type: "pad", rect: { x: 11, y: 14.1, w: 2.2, h: 1.4 }, accent: "#b45309" },
    { type: "pad", rect: { x: 27, y: 9.2, w: 2.2, h: 1.4 }, accent: "#0ea5a4" },
    { type: "pad", rect: { x: 27, y: 14.1, w: 2.2, h: 1.4 }, accent: "#dc2626" },
  ];
  const buildings: Furniture[] = [
    { type: "mountain", rect: { x: 12, y: 0, w: 26, h: 4 }, label: "⛰️ 계양산" },
    { type: "building", rect: { x: 16, y: 2, w: 8, h: 7 }, label: "메타타워", main: true },
    ...shops,
    ...pads,
  ];
  const trees: Furniture[] = [
    { type: "tree", x: 6, y: 18.2 },
    { type: "tree", x: 11.6, y: 18.2 },
    { type: "tree", x: 29.4, y: 18.2 },
    { type: "tree", x: 34.6, y: 18.2 },
    { type: "tree", x: 6, y: 23.4 },
    { type: "tree", x: 11.6, y: 23.4 },
    { type: "tree", x: 29.4, y: 23.4 },
    { type: "tree", x: 34.6, y: 23.4 },
  ];
  const furniture: Furniture[] = [
    ...buildings,
    { type: "stream", rect: { x: 3, y: 20.2, w: 34, h: 1.6 } },
    { type: "bridge", rect: { x: 19, y: 19.6, w: 2, h: 2.8 } },
    ...trees,
    { type: "bench", rect: { x: 8, y: 19.2, w: 2, h: 0.7 }, accent: "#8b5e34" },
    { type: "bench", rect: { x: 30, y: 19.2, w: 2, h: 0.7 }, accent: "#8b5e34" },
    { type: "bench", rect: { x: 8, y: 22.1, w: 2, h: 0.7 }, accent: "#8b5e34" },
    { type: "bench", rect: { x: 30, y: 22.1, w: 2, h: 0.7 }, accent: "#8b5e34" },
    { type: "label", x: 29.8, y: 5.7, text: "🥾 등산 입구" },
    { type: "label", x: 25, y: 4.2, text: "⛰️ 계양산" },
  ];
  const solids = [
    ...buildings
      .filter(
        (item): item is Extract<Furniture, { type: "building" | "mountain" }> =>
          item.type === "building" || item.type === "mountain"
      )
      .map((item) => item.rect),
    // 청계천 — 다리(x 19~21) 구간만 걸어서 건널 수 있다
    { x: 3, y: 20.2, w: 16, h: 1.6 },
    { x: 21, y: 20.2, w: 16, h: 1.6 },
  ];
  return {
    id: "city",
    label: "도시",
    name: "메타타워 앞",
    world: makeWorld(solids),
    spawn: { x: 20, y: 13.5 },
    arrivals: { elevator: { x: 20, y: 13.5 }, stairs: { x: 20, y: 13.5 }, enter: { x: 20, y: 13.5 } },
    areas: [
      { rect: { x: 0, y: 0, w: BW, h: BH }, kind: "pavement" },
      { rect: { x: 15, y: 9, w: 10, h: 8.3 }, kind: "road" },
      { rect: { x: 3, y: 17, w: 34, h: 8.3 }, kind: "grass" },
      { rect: { x: 3, y: 19.3, w: 34, h: 0.9 }, kind: "pavement" },
      { rect: { x: 3, y: 21.8, w: 34, h: 0.9 }, kind: "pavement" },
    ],
    walls: [],
    furniture,
    triggers: [
      { type: "enter", rect: { x: 19, y: 10.2, w: 2, h: 1 }, target: "lobby" },
      { type: "enter", rect: { x: 11, y: 4.2, w: 2.2, h: 1.4 }, target: "cafeShop" },
      { type: "enter", rect: { x: 11, y: 9.2, w: 2.2, h: 1.4 }, target: "burgerShop" },
      { type: "enter", rect: { x: 11, y: 14.1, w: 2.2, h: 1.4 }, target: "chickenShop" },
      { type: "enter", rect: { x: 27, y: 9.2, w: 2.2, h: 1.4 }, target: "storeShop" },
      { type: "enter", rect: { x: 27, y: 14.1, w: 2.2, h: 1.4 }, target: "maratangShop" },
      { type: "game", game: "hiking", rect: { x: 30, y: 6.2, w: 3, h: 1 } },
    ],
  };
}

function lobbyFloor(): Floor {
  const walls = outerWalls({ x: 19, w: 2 });
  const furniture: Furniture[] = [
    { type: "elevator", rect: { x: 34, y: 3, w: 3, h: 5 } },
    { type: "stairs", rect: { x: 2, y: 3, w: 8, h: 6 } },
    // 안내데스크 — 맨 위 중앙
    { type: "infoDesk", rect: { x: 14, y: 1.4, w: 12, h: 2 } },
    // 사내 카페 — 카운터 + 커피머신 + 테이블 2개 (미니멀)
    { type: "counter", rect: { x: 29, y: 12, w: 7, h: 1 } },
    { type: "coffee", rect: { x: 30, y: 13.3, w: 2, h: 1 } },
    { type: "table", rect: { x: 27, y: 15.5, w: 2, h: 2 } },
    { type: "table", rect: { x: 32, y: 16, w: 2, h: 2 } },
    { type: "notice", rect: { x: 0.55, y: 11.5, w: 2.2, h: 9.2 } },
    { type: "plant", x: 6, y: 10.4 },
    { type: "plant", x: 37.4, y: 10.2 },
    { type: "plant", x: 24, y: 20 },
    { type: "label", x: 15, y: 3.7, text: "안내데스크" },
    { type: "label", x: 28.8, y: 11.2, text: "☕ 사내 카페" },
    { type: "label", x: 33.4, y: 8.4, text: "엘리베이터" },
    { type: "label", x: 2.4, y: 2.2, text: "계단" },
  ];
  const solids = [
    ...walls,
    { x: 34, y: 3, w: 3, h: 5 },
    { x: 2, y: 3, w: 8, h: 6 },
    { x: 14, y: 1.4, w: 12, h: 2 },
    { x: 29, y: 12, w: 7, h: 1 },
    { x: 0.55, y: 11.5, w: 2.2, h: 9.2 },
  ];
  return {
    id: "lobby",
    label: "1F",
    name: "로비",
    world: makeWorld(solids),
    spawn: { x: 20, y: 23 },
    arrivals: { elevator: { x: 32.4, y: 5.5 }, stairs: { x: 4.5, y: 11.2 }, enter: { x: 20, y: 23 } },
    areas: [
      { rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "marble" },
      { rect: { x: 26.5, y: 11.4, w: 10, h: 7.6 }, kind: "wood" },
    ],
    walls,
    furniture,
    triggers: [
      { type: "elevator", rect: { x: 33, y: 4, w: 1, h: 3 } },
      { type: "stairs", dir: "up", rect: { x: 2.6, y: 9.5, w: 6.8, h: 1 } },
      { type: "info", rect: { x: 15, y: 3.6, w: 10, h: 1 } },
      { type: "notice", rect: { x: 2.95, y: 14.9, w: 1.4, h: 2.4 } },
      { type: "exit", rect: { x: 19, y: 24.6, w: 2, h: 1 }, target: "city" },
    ],
  };
}

function officeFloor(): Floor {
  const walls = outerWalls();
  const pantryWalls = roomWalls({ x: 29, y: 2, w: 10, h: 7 }, { at: 32, w: 2 });
  const podA = roomWalls({ x: 2, y: 2, w: 8, h: 5 }, { at: 5, w: 2 });
  const podB = roomWalls({ x: 2, y: 9, w: 8, h: 5 }, { at: 5, w: 2 });
  const deskRows = [4, 7, 10, 14, 17, 20];
  const desks: Desk[] = [];
  for (const y of deskRows) {
    for (const x of [12, 15, 18, 21, 24, 27]) {
      desks.push({ x, y, variant: (x * 7 + y * 13) % 4 });
    }
  }
  const furniture: Furniture[] = [
    { type: "elevator", rect: { x: 36, y: 12, w: 3, h: 6 } },
    { type: "stairs", rect: { x: 1, y: 16, w: 7, h: 6 } },
    { type: "counter", rect: { x: 30, y: 3, w: 8, h: 1 } },
    { type: "fridge", rect: { x: 37, y: 3, w: 1, h: 2 } },
    { type: "coffee", rect: { x: 30, y: 4.4, w: 2, h: 1 } },
    { type: "table", rect: { x: 32, y: 6, w: 3, h: 1.4 } },
    { type: "sofa", rect: { x: 26, y: 18, w: 7, h: 3 }, accent: "#0ea5a4" },
    { type: "plant", x: 2, y: 14 },
    { type: "plant", x: 38, y: 15 },
    { type: "label", x: 2.2, y: 2.2, text: "회의실" },
    { type: "label", x: 30, y: 2.05, text: "탕비실" },
    { type: "label", x: 19, y: 12.5, text: "오픈 오피스" },
    { type: "label", x: 26.4, y: 21.4, text: "라운지" },
  ];
  const solids = [
    ...walls,
    ...pantryWalls,
    ...podA,
    ...podB,
    { x: 36, y: 12, w: 3, h: 6 },
    { x: 1, y: 16, w: 7, h: 6 },
    { x: 30, y: 3, w: 8, h: 1 },
    { x: 37, y: 3, w: 1, h: 2 },
  ];
  return {
    id: "office",
    label: "2F",
    name: "오피스",
    world: makeWorld(solids, desks),
    spawn: { x: 20, y: 23 },
    arrivals: { elevator: { x: 34.4, y: 15 }, stairs: { x: 4.5, y: 14.9 }, enter: { x: 20, y: 23 } },
    areas: [
      { rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "carpet" },
      { rect: { x: 1, y: 12, w: 38, h: 2 }, kind: "aisle" },
      { rect: { x: 19, y: 1, w: 2, h: 24 }, kind: "aisle" },
    ],
    walls: [...walls, ...pantryWalls, ...podA, ...podB],
    furniture,
    triggers: [
      { type: "elevator", rect: { x: 35, y: 13, w: 1, h: 4 } },
      { type: "stairs", dir: "up", rect: { x: 1.6, y: 15.4, w: 2.6, h: 1 } },
      { type: "stairs", dir: "down", rect: { x: 4.4, y: 15.4, w: 2.6, h: 1 } },
    ],
  };
}

function execFloor(): Floor {
  const walls = outerWalls();
  // 복도 양옆으로 대표실·회의실·휴게실·미팅룸 입구만 배치한다. (내부는 별도 층)
  const rooms: Furniture[] = [
    { type: "building", rect: { x: 8, y: 2, w: 13, h: 7.5 }, label: "대표실", accent: "#1e3a8a", door: "bottom" },
    { type: "building", rect: { x: 23, y: 2, w: 13, h: 7.5 }, label: "회의실", accent: "#0f766e", door: "bottom" },
    { type: "building", rect: { x: 8, y: 16.5, w: 13, h: 7.5 }, label: "휴게실", accent: "#b45309", door: "top" },
    { type: "building", rect: { x: 23, y: 16.5, w: 13, h: 7.5 }, label: "미팅룸", accent: "#7c3aed", door: "top" },
  ];
  const roomRects = [
    { x: 8, y: 2, w: 13, h: 7.5 },
    { x: 23, y: 2, w: 13, h: 7.5 },
    { x: 8, y: 16.5, w: 13, h: 7.5 },
    { x: 23, y: 16.5, w: 13, h: 7.5 },
  ];
  const furniture: Furniture[] = [
    { type: "elevator", rect: { x: 36, y: 11, w: 3, h: 5 } },
    { type: "stairs", rect: { x: 1, y: 17, w: 6.5, h: 7 } },
    { type: "board", rect: { x: 8.5, y: 10.2, w: 4.2, h: 1.1 } },
    ...rooms,
    { type: "plant", x: 7, y: 13.6 },
    { type: "plant", x: 20.5, y: 13 },
    { type: "plant", x: 33, y: 13.6 },
  ];
  const solids = [
    ...walls,
    ...roomRects,
    { x: 36, y: 11, w: 3, h: 5 },
    { x: 1, y: 17, w: 6.5, h: 7 },
    { x: 8.5, y: 10.2, w: 4.2, h: 1.1 },
  ];
  return {
    id: "exec",
    label: "3F",
    name: "임원실",
    world: makeWorld(solids),
    spawn: { x: 20, y: 13 },
    arrivals: { elevator: { x: 34.4, y: 13.4 }, stairs: { x: 4.4, y: 15.2 }, enter: { x: 20, y: 13 } },
    areas: [{ rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "wood" }],
    walls,
    furniture,
    triggers: [
      { type: "elevator", rect: { x: 35, y: 12, w: 1, h: 3 } },
      { type: "stairs", dir: "up", rect: { x: 1.4, y: 16, w: 2.5, h: 1 } },
      { type: "stairs", dir: "down", rect: { x: 4.2, y: 16, w: 2.5, h: 1 } },
      { type: "board", rect: { x: 9, y: 11.5, w: 2.6, h: 1 } },
      { type: "enter", rect: { x: 13.5, y: 9.6, w: 2, h: 1 }, target: "ceo" },
      { type: "enter", rect: { x: 28.5, y: 9.6, w: 2, h: 1 }, target: "meeting" },
      { type: "enter", rect: { x: 13.5, y: 15.7, w: 2, h: 1 }, target: "lounge" },
      { type: "enter", rect: { x: 28.5, y: 15.7, w: 2, h: 1 }, target: "huddle" },
    ],
  };
}

/** 대표실 — 넓은 책상과 응접 소파 */
function ceoFloor(): Floor {
  const walls = outerWalls({ x: 19, w: 2 });
  const furniture: Furniture[] = [
    { type: "infoDesk", rect: { x: 14, y: 4, w: 12, h: 2 } },
    { type: "sofa", rect: { x: 18, y: 1.8, w: 4, h: 1.6 }, accent: "#334155" },
    { type: "board", rect: { x: 4, y: 1.2, w: 5, h: 1.2 } },
    { type: "sofa", rect: { x: 7, y: 13, w: 6, h: 3 }, accent: "#1d4ed8" },
    { type: "sofa", rect: { x: 27, y: 13, w: 6, h: 3 }, accent: "#2f6fed" },
    { type: "table", rect: { x: 18, y: 14, w: 4, h: 2.4 } },
    { type: "plant", x: 4, y: 8 },
    { type: "plant", x: 35, y: 8 },
    { type: "plant", x: 4, y: 21 },
    { type: "plant", x: 35, y: 21 },
    { type: "label", x: 13.6, y: 2.9, text: "대표 책상" },
  ];
  const solids = [...walls, { x: 14, y: 4, w: 12, h: 2 }, { x: 4, y: 1.2, w: 5, h: 1.2 }];
  return {
    id: "ceo",
    label: "3F",
    name: "대표실",
    world: makeWorld(solids),
    spawn: { x: 20, y: 22 },
    arrivals: { elevator: { x: 20, y: 22 }, stairs: { x: 20, y: 22 }, enter: { x: 20, y: 22 } },
    areas: [
      { rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "wood" },
      { rect: { x: 6, y: 11.5, w: 28, h: 8.5 }, kind: "carpet" },
    ],
    walls,
    furniture,
    triggers: [{ type: "exit", rect: { x: 19, y: 24.6, w: 2, h: 1 }, target: "exec", at: { x: 14.5, y: 11.4 } }],
  };
}

/** 회의실 — 긴 회의 테이블과 화이트보드 */
function meetingFloor(): Floor {
  const walls = outerWalls({ x: 19, w: 2 });
  const furniture: Furniture[] = [
    { type: "table", rect: { x: 10, y: 9, w: 20, h: 6 } },
    { type: "board", rect: { x: 13, y: 1.2, w: 6, h: 1.3 } },
    { type: "counter", rect: { x: 31, y: 2.5, w: 6, h: 1 } },
    { type: "coffee", rect: { x: 32, y: 3.7, w: 2, h: 1 } },
    { type: "plant", x: 4, y: 5 },
    { type: "plant", x: 35, y: 20 },
    { type: "label", x: 16, y: 16.4, text: "회의 테이블" },
  ];
  const solids = [...walls, { x: 13, y: 1.2, w: 6, h: 1.3 }, { x: 31, y: 2.5, w: 6, h: 1 }];
  return {
    id: "meeting",
    label: "3F",
    name: "회의실",
    world: makeWorld(solids),
    spawn: { x: 20, y: 22 },
    arrivals: { elevator: { x: 20, y: 22 }, stairs: { x: 20, y: 22 }, enter: { x: 20, y: 22 } },
    areas: [{ rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "carpet" }],
    walls,
    furniture,
    triggers: [{ type: "exit", rect: { x: 19, y: 24.6, w: 2, h: 1 }, target: "exec", at: { x: 29.5, y: 11.4 } }],
  };
}

/** 휴게실 — 소파와 스낵바 */
function loungeFloor(): Floor {
  const walls = outerWalls({ x: 19, w: 2 });
  const furniture: Furniture[] = [
    { type: "counter", rect: { x: 3, y: 2, w: 9, h: 1 } },
    { type: "coffee", rect: { x: 4, y: 3.2, w: 2, h: 1 } },
    { type: "fridge", rect: { x: 13, y: 2, w: 1, h: 2 } },
    { type: "sofa", rect: { x: 6, y: 12, w: 8, h: 3 }, accent: "#0ea5a4" },
    { type: "sofa", rect: { x: 26, y: 12, w: 8, h: 3 }, accent: "#f59e0b" },
    { type: "table", rect: { x: 18, y: 14, w: 4, h: 2.6 } },
    { type: "plant", x: 4, y: 8 },
    { type: "plant", x: 35, y: 8 },
    { type: "plant", x: 20, y: 21 },
    { type: "label", x: 3.4, y: 1.4, text: "스낵바" },
  ];
  const solids = [...walls, { x: 3, y: 2, w: 9, h: 1 }, { x: 13, y: 2, w: 1, h: 2 }];
  return {
    id: "lounge",
    label: "3F",
    name: "휴게실",
    world: makeWorld(solids),
    spawn: { x: 20, y: 22 },
    arrivals: { elevator: { x: 20, y: 22 }, stairs: { x: 20, y: 22 }, enter: { x: 20, y: 22 } },
    areas: [
      { rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "wood" },
      { rect: { x: 5, y: 10.5, w: 30, h: 10 }, kind: "carpet" },
    ],
    walls,
    furniture,
    triggers: [{ type: "exit", rect: { x: 19, y: 24.6, w: 2, h: 1 }, target: "exec", at: { x: 14.5, y: 14.9 } }],
  };
}

/** 미팅룸 — 작은 회의 공간 */
function huddleFloor(): Floor {
  const walls = outerWalls({ x: 19, w: 2 });
  const furniture: Furniture[] = [
    { type: "table", rect: { x: 14, y: 10, w: 12, h: 5 } },
    { type: "board", rect: { x: 16, y: 1.2, w: 5, h: 1.2 } },
    { type: "coffee", rect: { x: 33, y: 3, w: 2, h: 1 } },
    { type: "plant", x: 4, y: 4 },
    { type: "plant", x: 35, y: 20 },
    { type: "label", x: 18.2, y: 16, text: "미팅룸" },
  ];
  const solids = [...walls, { x: 16, y: 1.2, w: 5, h: 1.2 }];
  return {
    id: "huddle",
    label: "3F",
    name: "미팅룸",
    world: makeWorld(solids),
    spawn: { x: 20, y: 22 },
    arrivals: { elevator: { x: 20, y: 22 }, stairs: { x: 20, y: 22 }, enter: { x: 20, y: 22 } },
    areas: [{ rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "carpet" }],
    walls,
    furniture,
    triggers: [{ type: "exit", rect: { x: 19, y: 24.6, w: 2, h: 1 }, target: "exec", at: { x: 29.5, y: 14.9 } }],
  };
}

/** 상가 공통 뼈대 — 아래쪽 출구로 도시의 해당 입구 앞으로 돌아간다. */
function shopFloor(
  id: FloorId,
  name: string,
  furniture: Furniture[],
  solids: Rect[],
  areas: Area[],
  exitAt: Point
): Floor {
  const walls = outerWalls({ x: 19, w: 2 });
  return {
    id,
    label: "1F",
    name,
    world: makeWorld([...walls, ...solids]),
    spawn: { x: 20, y: 22 },
    arrivals: { elevator: { x: 20, y: 22 }, stairs: { x: 20, y: 22 }, enter: { x: 20, y: 22 } },
    areas,
    walls,
    furniture,
    triggers: [{ type: "exit", rect: { x: 19, y: 24.6, w: 2, h: 1 }, target: "city", at: exitAt }],
  };
}

/** ☕ 카페 내부 */
function cafeShopFloor(): Floor {
  return shopFloor(
    "cafeShop",
    "카페",
    [
      { type: "counter", rect: { x: 4, y: 2, w: 12, h: 1.2 } },
      { type: "coffee", rect: { x: 5, y: 3.4, w: 2, h: 1 } },
      { type: "fridge", rect: { x: 16, y: 2, w: 1, h: 2 } },
      { type: "table", rect: { x: 8, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 20, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 14, y: 15, w: 3, h: 3 } },
      { type: "plant", x: 3, y: 8 },
      { type: "plant", x: 36, y: 8 },
      { type: "plant", x: 4, y: 21 },
      { type: "plant", x: 35, y: 21 },
      { type: "label", x: 4.2, y: 1.2, text: "☕ 카페" },
    ],
    [
      { x: 4, y: 2, w: 12, h: 1.2 },
      { x: 16, y: 2, w: 1, h: 2 },
    ],
    [
      { rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "wood" },
      { rect: { x: 6, y: 7, w: 28, h: 13 }, kind: "carpet" },
    ],
    { x: 15.3, y: 4.9 }
  );
}

/** 🍔 버거집 내부 */
function burgerShopFloor(): Floor {
  return shopFloor(
    "burgerShop",
    "버거집",
    [
      { type: "counter", rect: { x: 4, y: 2, w: 16, h: 1.2 } },
      { type: "coffee", rect: { x: 5, y: 3.4, w: 2, h: 1 } },
      { type: "fridge", rect: { x: 20, y: 2, w: 1, h: 2 } },
      { type: "table", rect: { x: 6, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 15, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 24, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 10, y: 16, w: 3, h: 3 } },
      { type: "table", rect: { x: 20, y: 16, w: 3, h: 3 } },
      { type: "plant", x: 36, y: 20 },
      { type: "label", x: 4.2, y: 1.2, text: "🍔 버거" },
    ],
    [
      { x: 4, y: 2, w: 16, h: 1.2 },
      { x: 20, y: 2, w: 1, h: 2 },
    ],
    [{ rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "concrete" }],
    { x: 15.3, y: 9.9 }
  );
}

/** 🍗 치킨집 내부 */
function chickenShopFloor(): Floor {
  return shopFloor(
    "chickenShop",
    "치킨집",
    [
      { type: "counter", rect: { x: 4, y: 2, w: 14, h: 1.2 } },
      { type: "fridge", rect: { x: 19, y: 2, w: 1, h: 2 } },
      { type: "coffee", rect: { x: 5, y: 3.4, w: 2, h: 1 } },
      { type: "table", rect: { x: 7, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 17, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 27, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 11, y: 16, w: 3, h: 3 } },
      { type: "table", rect: { x: 22, y: 16, w: 3, h: 3 } },
      { type: "plant", x: 3, y: 8 },
      { type: "plant", x: 36, y: 8 },
      { type: "plant", x: 35, y: 21 },
      { type: "label", x: 4.2, y: 1.2, text: "🍗 치킨" },
    ],
    [
      { x: 4, y: 2, w: 14, h: 1.2 },
      { x: 19, y: 2, w: 1, h: 2 },
    ],
    [{ rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "wood" }],
    { x: 15.3, y: 14.8 }
  );
}

/** 🌶️ 마라탕집 내부 */
function maratangShopFloor(): Floor {
  return shopFloor(
    "maratangShop",
    "마라탕",
    [
      { type: "counter", rect: { x: 4, y: 2, w: 10, h: 1.2 } },
      { type: "counter", rect: { x: 16, y: 2, w: 6, h: 1.2 } },
      { type: "fridge", rect: { x: 23, y: 2, w: 1, h: 2 } },
      { type: "table", rect: { x: 8, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 17, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 26, y: 9, w: 3, h: 3 } },
      { type: "table", rect: { x: 12, y: 16, w: 3, h: 3 } },
      { type: "table", rect: { x: 22, y: 16, w: 3, h: 3 } },
      { type: "plant", x: 3, y: 8 },
      { type: "plant", x: 36, y: 8 },
      { type: "plant", x: 4, y: 21 },
      { type: "label", x: 4.2, y: 1.2, text: "🌶️ 마라탕" },
    ],
    [
      { x: 4, y: 2, w: 10, h: 1.2 },
      { x: 16, y: 2, w: 6, h: 1.2 },
      { x: 23, y: 2, w: 1, h: 2 },
    ],
    [{ rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "concrete" }],
    { x: 24.7, y: 14.8 }
  );
}

/** 🏪 편의점 내부 */
function storeShopFloor(): Floor {
  return shopFloor(
    "storeShop",
    "편의점",
    [
      { type: "shelf", rect: { x: 5, y: 3, w: 12, h: 1.2 } },
      { type: "shelf", rect: { x: 5, y: 7.5, w: 12, h: 1.2 } },
      { type: "shelf", rect: { x: 5, y: 12, w: 12, h: 1.2 } },
      { type: "shelf", rect: { x: 22, y: 3, w: 1.2, h: 8 } },
      { type: "fridge", rect: { x: 31, y: 3, w: 1, h: 2 } },
      { type: "fridge", rect: { x: 33, y: 3, w: 1, h: 2 } },
      { type: "counter", rect: { x: 28, y: 19, w: 7, h: 1.2 } },
      { type: "coffee", rect: { x: 33, y: 20.5, w: 1.6, h: 1 } },
      { type: "label", x: 5, y: 2.2, text: "🏪 편의점" },
    ],
    [
      { x: 5, y: 3, w: 12, h: 1.2 },
      { x: 5, y: 7.5, w: 12, h: 1.2 },
      { x: 5, y: 12, w: 12, h: 1.2 },
      { x: 22, y: 3, w: 1.2, h: 8 },
      { x: 31, y: 3, w: 1, h: 2 },
      { x: 33, y: 3, w: 1, h: 2 },
      { x: 28, y: 19, w: 7, h: 1.2 },
    ],
    [
      { rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "aisle" },
      { rect: { x: 4, y: 2, w: 20, h: 13 }, kind: "marble" },
    ],
    { x: 24.7, y: 9.9 }
  );
}

function gamesFloor(): Floor {
  const walls = outerWalls();
  const rooms: { game: GameId; rect: Rect; doorX: number; labelY: number }[] = [
    { game: "tt", rect: { x: 2, y: 2, w: 9, h: 6 }, doorX: 5, labelY: 2.15 },
    { game: "billiards", rect: { x: 2, y: 11, w: 9, h: 6 }, doorX: 5, labelY: 11.15 },
    { game: "bowling", rect: { x: 13, y: 2, w: 10, h: 6 }, doorX: 17, labelY: 2.15 },
    { game: "badminton", rect: { x: 13, y: 10, w: 8, h: 7 }, doorX: 16, labelY: 10.15 },
    { game: "tetris", rect: { x: 13, y: 19, w: 8, h: 4 }, doorX: 16, labelY: 19.15 },
    { game: "basketball", rect: { x: 24, y: 2, w: 13, h: 11 }, doorX: 29, labelY: 2.15 },
  ];
  const roomWallList = rooms.flatMap((room) => roomWalls(room.rect, { at: room.doorX, w: 2 }));
  const furniture: Furniture[] = [
    { type: "elevator", rect: { x: 36, y: 16, w: 3, h: 5 } },
    { type: "stairs", rect: { x: 2, y: 19, w: 7, h: 5 } },
    ...rooms.map<Furniture>((room) => ({ type: "court", game: room.game, rect: room.rect })),
    ...rooms.map<Furniture>((room) => {
      const meta = gameName(room.game);
      return { type: "label", x: room.rect.x + 0.4, y: room.labelY, text: `${meta.emoji} ${meta.name}` };
    }),
  ];
  const solids = [
    ...walls,
    ...roomWallList,
    { x: 36, y: 16, w: 3, h: 5 },
    { x: 2, y: 19, w: 7, h: 5 },
  ];
  return {
    id: "games",
    label: "4F",
    name: "게임존",
    world: makeWorld(solids),
    spawn: { x: 20, y: 24.2 },
    arrivals: { elevator: { x: 34.3, y: 18 }, stairs: { x: 9.5, y: 18.9 }, enter: { x: 20, y: 24.2 } },
    areas: [{ rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "rubber" }],
    walls: [...walls, ...roomWallList],
    furniture,
    triggers: [
      { type: "elevator", rect: { x: 35, y: 17, w: 1, h: 3 } },
      { type: "stairs", dir: "up", rect: { x: 2.6, y: 18.4, w: 2.8, h: 1 } },
      { type: "stairs", dir: "down", rect: { x: 5.6, y: 18.4, w: 2.8, h: 1 } },
      ...rooms.map<Trigger>((room) => ({
        type: "game",
        game: room.game,
        rect: { x: room.doorX, y: room.rect.y + room.rect.h + 0.3, w: 2, h: 1 },
      })),
    ],
  };
}

function roofFloor(): Floor {
  const walls = outerWalls();
  const furniture: Furniture[] = [
    { type: "elevator", rect: { x: 2, y: 20, w: 3, h: 4 } },
    { type: "stairs", rect: { x: 7, y: 19.5, w: 7, h: 4.5 } },
    { type: "court", game: "futsal", rect: { x: 2, y: 2, w: 19, h: 16 } },
    { type: "table", rect: { x: 25, y: 5, w: 2, h: 2 } },
    { type: "table", rect: { x: 30, y: 5, w: 2, h: 2 } },
    { type: "table", rect: { x: 35, y: 5, w: 2, h: 2 } },
    { type: "table", rect: { x: 25, y: 11, w: 2, h: 2 } },
    { type: "table", rect: { x: 30, y: 11, w: 2, h: 2 } },
    { type: "table", rect: { x: 35, y: 11, w: 2, h: 2 } },
    { type: "table", rect: { x: 28, y: 21, w: 2, h: 2 } },
    { type: "table", rect: { x: 33, y: 21, w: 2, h: 2 } },
    { type: "ashtray", x: 31, y: 22 },
    { type: "ashtray", x: 36, y: 22 },
    { type: "ashtray", x: 27, y: 8 },
    { type: "ashtray", x: 32, y: 8 },
    { type: "ashtray", x: 37, y: 8 },
    { type: "plant", x: 23, y: 3 },
    { type: "plant", x: 38, y: 3 },
    { type: "plant", x: 23, y: 15 },
    { type: "plant", x: 38, y: 15 },
    { type: "label", x: 2.4, y: 1.6, text: "⚽ 풋살장" },
    { type: "label", x: 24.4, y: 3.4, text: "테라스 · 흡연" },
    { type: "label", x: 2.4, y: 19.2, text: "🛗 출입구" },
  ];
  const solids = [...walls, { x: 2, y: 20, w: 3, h: 4 }, { x: 7, y: 19.5, w: 7, h: 4.5 }];
  return {
    id: "roof",
    label: "R",
    name: "옥상",
    world: makeWorld(solids),
    spawn: { x: 20, y: 20 },
    arrivals: { elevator: { x: 5.6, y: 19.2 }, stairs: { x: 12, y: 18.4 }, enter: { x: 20, y: 20 } },
    areas: [
      { rect: { x: 1, y: 1, w: 38, h: 24 }, kind: "concrete" },
      { rect: { x: 23, y: 2, w: 15, h: 17 }, kind: "wood" },
      { rect: { x: 24, y: 20, w: 13, h: 4 }, kind: "wood" },
    ],
    walls,
    furniture,
    triggers: [
      { type: "elevator", rect: { x: 2, y: 19.2, w: 2, h: 1 } },
      { type: "stairs", dir: "down", rect: { x: 7.6, y: 18.8, w: 6.1, h: 1 } },
      { type: "game", game: "futsal", rect: { x: 11, y: 16.8, w: 3, h: 1.2 } },
    ],
  };
}

const CACHE = new Map<FloorId, Floor>();

export function getFloor(id: FloorId): Floor {
  const cached = CACHE.get(id);
  if (cached) return cached;
  let floor: Floor;
  switch (id) {
    case "city":
      floor = cityFloor();
      break;
    case "lobby":
      floor = lobbyFloor();
      break;
    case "office":
      floor = officeFloor();
      break;
    case "exec":
      floor = execFloor();
      break;
    case "ceo":
      floor = ceoFloor();
      break;
    case "meeting":
      floor = meetingFloor();
      break;
    case "lounge":
      floor = loungeFloor();
      break;
    case "huddle":
      floor = huddleFloor();
      break;
    case "cafeShop":
      floor = cafeShopFloor();
      break;
    case "burgerShop":
      floor = burgerShopFloor();
      break;
    case "chickenShop":
      floor = chickenShopFloor();
      break;
    case "maratangShop":
      floor = maratangShopFloor();
      break;
    case "storeShop":
      floor = storeShopFloor();
      break;
    case "games":
      floor = gamesFloor();
      break;
    default:
      floor = roofFloor();
  }
  CACHE.set(id, floor);
  return floor;
}
