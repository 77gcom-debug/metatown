// 층별 캔버스 렌더링 — 바닥·벽·가구·경기장·입구 표시
import type { Theme } from "./themes";
import type { AreaKind, Floor, Furniture, Trigger } from "./building";
import { TILE, type Rect } from "./world";
import { conferenceSeats } from "./seating";

function rgba(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const AREA_COLORS: Record<AreaKind, [string, string]> = {
  pavement: ["#e3e7ec", "#dde2e8"],
  road: ["#3d4451", "#39404c"],
  marble: ["#f2f5f9", "#ebf0f6"],
  carpet: ["#e6ebf2", "#e1e7ef"],
  aisle: ["#d6dde8", "#d0d8e4"],
  wood: ["#efe2cd", "#e9dbc4"],
  rubber: ["#dfe4e9", "#d9dfe5"],
  concrete: ["#e2e5e9", "#dce0e5"],
  grass: ["#7fcf8c", "#74c582"],
};

function fillRect(context: CanvasRenderingContext2D, r: Rect, color: string) {
  context.fillStyle = color;
  context.fillRect(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE);
}

function drawAreas(context: CanvasRenderingContext2D, floor: Floor) {
  for (const area of floor.areas) {
    const [a, b] = AREA_COLORS[area.kind];
    const x0 = Math.max(0, Math.floor(area.rect.x));
    const y0 = Math.max(0, Math.floor(area.rect.y));
    const x1 = Math.min(floor.world.w, Math.ceil(area.rect.x + area.rect.w));
    const y1 = Math.min(floor.world.h, Math.ceil(area.rect.y + area.rect.h));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        context.fillStyle = (x + y) % 2 === 0 ? a : b;
        context.fillRect(x * TILE, y * TILE, TILE, TILE);
      }
    }
  }
}

function drawWalls(context: CanvasRenderingContext2D, walls: Rect[]) {
  for (const wall of walls) {
    const x = wall.x * TILE;
    const y = wall.y * TILE;
    const w = wall.w * TILE;
    const h = wall.h * TILE;
    context.fillStyle = "#c7d0db";
    context.fillRect(x, y, w, h);
    context.fillStyle = "rgba(255,255,255,0.45)";
    context.fillRect(x, y, w, 2);
    context.fillStyle = "rgba(15,23,42,0.12)";
    context.fillRect(x, y + h - 2, w, 2);
  }
}

function px(rect: Rect) {
  return { x: rect.x * TILE, y: rect.y * TILE, w: rect.w * TILE, h: rect.h * TILE };
}

function drawElevator(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "#9aa7b6";
  context.beginPath();
  context.roundRect(x, y, w, h, 6);
  context.fill();
  context.fillStyle = "#38404c";
  context.fillRect(x + 4, y + 4, w - 8, h - 12);
  const mid = x + w / 2;
  context.fillStyle = "#cbd5e1";
  context.fillRect(x + 6, y + 8, mid - x - 8, h - 20);
  context.fillRect(mid + 2, y + 8, x + w - mid - 8, h - 20);
  context.fillStyle = "rgba(15,23,42,0.25)";
  context.fillRect(mid - 1, y + 8, 2, h - 20);
  // 층 표시등
  context.fillStyle = "#fbbf24";
  context.beginPath();
  context.arc(x + w / 2, y + h - 7, 2.4, 0, Math.PI * 2);
  context.fill();
}

function drawStairLane(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  dir: "up" | "down"
) {
  context.fillStyle = "#e9eef5";
  context.beginPath();
  context.roundRect(x, y, w, h, 5);
  context.fill();

  const labelH = 16;
  // 계단 단
  const steps = Math.max(4, Math.floor((h - labelH - 8) / 12));
  const stepH = (h - labelH - 8) / steps;
  for (let i = 0; i < steps; i += 1) {
    context.fillStyle = i % 2 === 0 ? "#f3f6fa" : "#e2e9f2";
    context.fillRect(x + 4, y + labelH + i * stepH, w - 8, Math.max(1, stepH - 1));
  }

  // 방향 화살표
  const cx = x + w / 2;
  const top = y + labelH + 6;
  const bottom = y + h - 8;
  const color = dir === "up" ? "#2f6fed" : "#d97706";
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(cx, dir === "up" ? bottom : top);
  context.lineTo(cx, dir === "up" ? top + 8 : bottom - 8);
  context.stroke();
  const tipY = dir === "up" ? top : bottom;
  const s = dir === "up" ? 1 : -1;
  context.beginPath();
  context.moveTo(cx, tipY);
  context.lineTo(cx - 6, tipY + s * 8);
  context.lineTo(cx + 6, tipY + s * 8);
  context.closePath();
  context.fill();

  // 라벨
  context.font = "700 9px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = color;
  context.fillText(dir === "up" ? "올라가기" : "내려가기", cx, y + 9);
  context.textBaseline = "top";
  context.textAlign = "left";
}

function drawStairs(context: CanvasRenderingContext2D, rect: Rect, up: boolean, down: boolean) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "#c9d3df";
  context.beginPath();
  context.roundRect(x + 2, y + 2, w - 4, h - 4, 8);
  context.fill();
  if (!up && !down) return;
  if (up && down) {
    const gap = 6;
    const laneW = (w - 12 - gap) / 2;
    drawStairLane(context, x + 6, y + 6, laneW, h - 12, "up");
    drawStairLane(context, x + 6 + laneW + gap, y + 6, laneW, h - 12, "down");
    context.fillStyle = "rgba(15,23,42,0.12)";
    context.fillRect(x + 6 + laneW + gap / 2 - 1, y + 6, 2, h - 12);
  } else {
    // 위/아래로 갈 곳이 없으면 남은 방향 하나만 크게 표시한다.
    drawStairLane(context, x + 6, y + 6, w - 12, h - 12, up ? "up" : "down");
  }
}

function drawInfoDesk(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "#e2e8f0";
  context.beginPath();
  context.roundRect(x, y, w, h, 5);
  context.fill();
  context.fillStyle = "#f8fafc";
  context.fillRect(x, y, w, h * 0.55);
  context.fillStyle = "#94a3b8";
  context.fillRect(x, y + h * 0.55, w, 2);
  // 모니터
  context.fillStyle = "#1e293b";
  context.fillRect(x + w / 2 - 14, y + 4, 28, 12);
  context.fillStyle = "#60a5fa";
  context.fillRect(x + w / 2 - 12, y + 6, 24, 8);
  // 명패
  context.fillStyle = "#2f6fed";
  context.fillRect(x + 12, y + h - 8, 34, 4);
}

function drawCounter(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "#f1f5f9";
  context.fillRect(x, y, w, h);
  context.fillStyle = "#cbd5e1";
  context.fillRect(x, y + h - 5, w, 5);
  context.fillStyle = "#94a3b8";
  context.fillRect(x, y, w, 3);
}

function drawFridge(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "#e2e8f0";
  context.beginPath();
  context.roundRect(x + 2, y + 2, w - 4, h - 4, 3);
  context.fill();
  context.strokeStyle = "#94a3b8";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x + 2, y + h * 0.4);
  context.lineTo(x + w - 2, y + h * 0.4);
  context.stroke();
  context.fillStyle = "#64748b";
  context.fillRect(x + w - 8, y + 6, 2, 8);
}

function drawCoffee(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "#475569";
  context.beginPath();
  context.roundRect(x + 4, y + 4, w - 8, h - 8, 3);
  context.fill();
  context.fillStyle = "#f8fafc";
  context.fillRect(x + 8, y + h - 12, w - 16, 4);
  context.fillStyle = "#ef4444";
  context.beginPath();
  context.arc(x + w / 2, y + 10, 2, 0, Math.PI * 2);
  context.fill();
}

function drawChair(context: CanvasRenderingContext2D, cx: number, cy: number, side: "up" | "down" | "left" | "right") {
  const w = 24;
  const h = 20;
  // 다리
  context.fillStyle = "#6f4f30";
  for (const [ox, oy] of [
    [-8, 6],
    [6, 6],
    [-8, -4],
    [6, -4],
  ]) {
    context.fillRect(cx + ox, cy + oy, 2.4, 8);
  }
  // 좌석
  context.fillStyle = "#e7d0ad";
  context.strokeStyle = "rgba(90,60,30,0.35)";
  context.lineWidth = 1;
  context.beginPath();
  context.roundRect(cx - w / 2, cy - h / 2, w, h, 6);
  context.fill();
  context.stroke();
  // 쿠션 하이라이트
  context.fillStyle = "rgba(255,255,255,0.45)";
  context.beginPath();
  context.roundRect(cx - w / 2 + 3, cy - h / 2 + 3, w - 6, h / 2 - 3, 4);
  context.fill();
  // 등받이 — 테이블 반대쪽
  context.fillStyle = "#b9895a";
  context.beginPath();
  if (side === "up") context.roundRect(cx - w / 2, cy - h / 2 - 6, w, 7, 3);
  else if (side === "down") context.roundRect(cx - w / 2, cy + h / 2 - 1, w, 7, 3);
  else if (side === "left") context.roundRect(cx - w / 2 - 6, cy - h / 2, 7, h, 3);
  else context.roundRect(cx + w / 2 - 1, cy - h / 2, 7, h, 3);
  context.fill();
}

function drawTable(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const gap = 0.66 * TILE;

  // 4인석 의자
  drawChair(context, cx, cy - ry - gap, "up");
  drawChair(context, cx, cy + ry + gap, "down");
  drawChair(context, cx - rx - gap, cy, "left");
  drawChair(context, cx + rx + gap, cy, "right");

  // 테이블 그림자
  context.fillStyle = "rgba(15,23,42,0.14)";
  context.beginPath();
  context.ellipse(cx + 3, cy + ry + 4, rx * 0.96, Math.max(6, ry * 0.5), 0, 0, Math.PI * 2);
  context.fill();

  // 테이블 다리 4개
  context.fillStyle = "#8a6a4a";
  const legX = Math.max(6, rx * 0.6);
  const legY = Math.max(4, ry * 0.55);
  for (const [dx, dy] of [
    [-legX, -legY],
    [legX, -legY],
    [-legX, legY],
    [legX, legY],
  ]) {
    context.fillRect(cx + dx - 2, cy + dy + 2, 4, 11);
  }

  // 상판 두께
  context.fillStyle = "#c9a87f";
  context.beginPath();
  context.ellipse(cx, cy + 5, rx, ry, 0, 0, Math.PI * 2);
  context.fill();

  // 상판
  context.fillStyle = "#efe2cd";
  context.beginPath();
  context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "rgba(120,80,40,0.28)";
  context.lineWidth = 1.5;
  context.stroke();

  // 상판 하이라이트
  context.fillStyle = "rgba(255,255,255,0.35)";
  context.beginPath();
  context.ellipse(cx - rx * 0.2, cy - ry * 0.32, rx * 0.48, ry * 0.32, 0, 0, Math.PI * 2);
  context.fill();
}

/** 긴 사각 회의 테이블 — 의자는 그리지 않고 테이블만 3D로 그린다. */
function drawConferenceTable(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  const r = 12;
  // 그림자
  context.fillStyle = "rgba(15,23,42,0.14)";
  context.beginPath();
  context.roundRect(x + 4, y + h - 2, w, 12, r);
  context.fill();
  // 다리 4개
  context.fillStyle = "#8a6a4a";
  for (const [lx, ly] of [
    [x + 20, y + h - 6],
    [x + w - 28, y + h - 6],
    [x + 20, y + 6],
    [x + w - 28, y + 6],
  ]) {
    context.fillRect(lx, ly, 6, 14);
  }
  // 상판 두께(옆면)
  context.fillStyle = "#c9a87f";
  context.beginPath();
  context.roundRect(x, y + 6, w, h, r);
  context.fill();
  // 상판
  context.fillStyle = "#efe2cd";
  context.beginPath();
  context.roundRect(x, y, w, h, r);
  context.fill();
  context.strokeStyle = "rgba(120,80,40,0.28)";
  context.lineWidth = 1.5;
  context.stroke();
  // 하이라이트
  context.fillStyle = "rgba(255,255,255,0.32)";
  context.beginPath();
  context.roundRect(x + 12, y + 8, w - 24, Math.max(5, h * 0.34), 8);
  context.fill();
}

/** 건물 안 방의 내부 출입문 — 건물 파사드가 아니라 복도 쪽 문 + 간판 + 매트. */
function drawDoor(context: CanvasRenderingContext2D, rect: Rect, label: string, accent: string) {
  const { x, y, w, h } = px(rect);
  // 입구 매트(점선)
  context.fillStyle = rgba(accent, 0.14);
  context.beginPath();
  context.roundRect(x + 6, y + h - 4, w - 12, 16, 6);
  context.fill();
  context.strokeStyle = rgba(accent, 0.6);
  context.lineWidth = 2;
  context.setLineDash([6, 4]);
  context.beginPath();
  context.roundRect(x + 6, y + h - 4, w - 12, 16, 6);
  context.stroke();
  context.setLineDash([]);
  // 문틀
  context.fillStyle = "#cbd5e1";
  context.beginPath();
  context.roundRect(x + 2, y + h - 8, w - 4, h - 6, 6);
  context.fill();
  // 도어 리프 2짝
  const leafW = (w - 16) / 2;
  context.strokeStyle = "rgba(15,23,42,0.35)";
  context.lineWidth = 1;
  for (let i = 0; i < 2; i += 1) {
    context.fillStyle = accent;
    context.beginPath();
    context.roundRect(x + 8 + i * leafW, y + 8, leafW, h - 22, 3);
    context.fill();
    context.stroke();
  }
  // 손잡이
  context.fillStyle = "#f1f5f9";
  context.beginPath();
  context.arc(x + w / 2 - 3, y + h - 14, 1.8, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(x + w / 2 + 3, y + h - 14, 1.8, 0, Math.PI * 2);
  context.fill();
  // 간판
  const plateW = Math.min(w - 10, 18 + label.length * 13);
  context.fillStyle = accent;
  context.beginPath();
  context.roundRect(x + w / 2 - plateW / 2, y - 2, plateW, 20, 6);
  context.fill();
  context.fillStyle = "#ffffff";
  context.font = "700 13px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, x + w / 2, y + 8);
  context.textAlign = "left";
  context.textBaseline = "top";
}

/** 회의실 동적 좌석 — 유저 수+5 의자와 직책(이사·대표·전무) 명패를 그린다. */
export function drawConferenceChairs(
  context: CanvasRenderingContext2D,
  rect: Rect,
  count: number,
  titles: string[]
) {
  const seats = conferenceSeats(rect, count, titles);
  const opposite: Record<"up" | "down" | "left" | "right", "up" | "down" | "left" | "right"> = {
    up: "down",
    down: "up",
    left: "right",
    right: "left",
  };
  for (const seat of seats) {
    const cx = seat.x * TILE;
    const cy = seat.y * TILE;
    drawChair(context, cx, cy, opposite[seat.face]);
    if (seat.title) {
      context.font = "700 11px system-ui, sans-serif";
      const tw = context.measureText(seat.title).width;
      context.fillStyle = "#1e293b";
      context.beginPath();
      context.roundRect(cx - tw / 2 - 7, cy - 24, tw + 14, 16, 8);
      context.fill();
      context.fillStyle = "#fde68a";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(seat.title, cx, cy - 16);
      context.textAlign = "left";
      context.textBaseline = "top";
    }
  }
}

function drawSofa(context: CanvasRenderingContext2D, rect: Rect, accent: string) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = rgba(accent, 0.85);
  context.beginPath();
  context.roundRect(x, y, w, h, 8);
  context.fill();
  context.fillStyle = "rgba(255,255,255,0.35)";
  context.beginPath();
  context.roundRect(x + 4, y + 4, w - 8, h * 0.45, 6);
  context.fill();
}

function drawPlant(context: CanvasRenderingContext2D, x: number, y: number) {
  const cx = x * TILE + TILE / 2;
  const cy = y * TILE + TILE / 2;
  context.fillStyle = "#c9a27a";
  context.beginPath();
  context.moveTo(cx - 7, cy + 3);
  context.lineTo(cx + 7, cy + 3);
  context.lineTo(cx + 5, cy + 12);
  context.lineTo(cx - 5, cy + 12);
  context.closePath();
  context.fill();
  context.fillStyle = "#4caf7d";
  context.beginPath();
  context.arc(cx, cy - 3, 9, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#6ecf9b";
  context.beginPath();
  context.arc(cx - 3, cy - 6, 6, 0, Math.PI * 2);
  context.fill();
}

function drawAshtray(context: CanvasRenderingContext2D, x: number, y: number) {
  const cx = x * TILE + TILE / 2;
  const cy = y * TILE + TILE / 2;
  context.fillStyle = "#94a3b8";
  context.fillRect(cx - 1.5, cy - 2, 3, 12);
  context.fillStyle = "#475569";
  context.beginPath();
  context.ellipse(cx, cy + 10, 7, 4, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#cbd5e1";
  context.beginPath();
  context.ellipse(cx, cy + 9, 5, 2.5, 0, 0, Math.PI * 2);
  context.fill();
}

function drawBuilding(context: CanvasRenderingContext2D, item: Extract<Furniture, { type: "building" }>) {
  const { x, y, w, h } = px(item.rect);
  const accent = item.accent ?? (item.main ? "#2f6fed" : "#64748b");
  const depth = Math.round(Math.min(26, Math.max(14, w * 0.12)));
  const lift = Math.round(depth * 0.55);

  // 도로 쪽 옆면 — 살짝 솟은 사각기둥 느낌
  if (item.face) {
    const points: [number, number][] =
      item.face === "right"
        ? [
            [x + w, y + lift],
            [x + w + depth, y],
            [x + w + depth, y + h - lift],
            [x + w, y + h],
          ]
        : [
            [x, y + lift],
            [x - depth, y],
            [x - depth, y + h - lift],
            [x, y + h],
          ];
    context.save();
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
    context.closePath();
    context.clip();
    const minX = Math.min(...points.map((p) => p[0]));
    const maxX = Math.max(...points.map((p) => p[0]));
    const minY = Math.min(...points.map((p) => p[1]));
    const maxY = Math.max(...points.map((p) => p[1]));
    context.fillStyle = accent;
    context.fillRect(minX, minY, maxX - minX, maxY - minY);
    context.fillStyle = "rgba(15,23,42,0.28)";
    context.fillRect(minX, minY, maxX - minX, maxY - minY);
    // 옆면 창문
    const rows = Math.max(2, Math.floor((h - lift * 2) / 26));
    const startX = item.face === "right" ? x + w + 4 : x - depth + 4;
    const winW = Math.max(3, depth - 8);
    for (let row = 0; row < rows; row += 1) {
      const wy = y + lift + 12 + row * ((h - lift * 2 - 24) / rows);
      context.fillStyle = "rgba(226,240,255,0.6)";
      context.fillRect(startX, wy, winW, 7);
    }
    context.restore();
    // 옆면 윤곽
    context.strokeStyle = "rgba(15,23,42,0.35)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i][0], points[i][1]);
    context.closePath();
    context.stroke();
  }

  context.fillStyle = item.main ? "#dbe4f0" : "#e6ebf1";
  context.fillRect(x, y, w, h);
  // 창문 그리드
  const cols = Math.max(2, Math.floor(w / 46));
  const rows = Math.max(2, Math.floor(h / 34));
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      context.fillStyle = item.main
        ? "rgba(47,111,237,0.28)"
        : item.accent
          ? rgba(item.accent, 0.24)
          : "rgba(100,116,139,0.22)";
      context.fillRect(x + 12 + col * ((w - 24) / cols), y + 14 + row * ((h - 30) / rows), (w - 24) / cols - 8, (h - 30) / rows - 8);
    }
  }
  // 지붕 띠
  context.fillStyle = accent;
  context.fillRect(x, y, w, 8);
  // 간판
  context.fillStyle = item.accent ?? (item.main ? "#1d4ed8" : "#64748b");
  const labelWidth = Math.min(w - 24, 30 + item.label.length * 13);
  context.beginPath();
  context.roundRect(x + w / 2 - labelWidth / 2, y + h - 34, labelWidth, 22, 6);
  context.fill();
  context.fillStyle = "#ffffff";
  context.font = "700 13px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(item.label, x + w / 2, y + h - 23);

  if (item.main) {
    // 정문 — 건물 앞으로 튀어나온 캐노피와 계단
    context.fillStyle = "#1e293b";
    context.fillRect(x + w / 2 - 26, y + h - 12, 52, 12);
    context.fillStyle = "rgba(255,255,255,0.5)";
    context.fillRect(x + w / 2 - 23, y + h - 9, 46, 2);
    context.fillStyle = accent;
    context.beginPath();
    context.roundRect(x + w / 2 - 38, y + h, 76, 14, 5);
    context.fill();
    context.fillStyle = "rgba(255,255,255,0.55)";
    context.fillRect(x + w / 2 - 33, y + h + 4, 66, 3);
    context.fillStyle = "#cfd8e3";
    context.fillRect(x + w / 2 - 30, y + h + 14, 60, 8);
    context.fillStyle = "#b6c2d0";
    context.fillRect(x + w / 2 - 24, y + h + 22, 48, 5);
  } else if (item.face) {
    // 가게 입구 — 도로 쪽으로 튀어나온 어닝
    const dir = item.face === "right" ? 1 : -1;
    const doorX = item.face === "right" ? x + w + depth - 6 : x - depth - 4;
    const doorY = y + h * 0.5;
    context.fillStyle = "#1e293b";
    context.fillRect(doorX, doorY, 10, 20);
    context.fillStyle = accent;
    context.beginPath();
    context.roundRect(doorX - dir * 4 - 6, doorY - 9, 26, 9, 3);
    context.fill();
    context.fillStyle = "rgba(255,255,255,0.6)";
    context.fillRect(doorX - dir * 4 - 3, doorY - 7, 20, 2);
    context.fillStyle = "#cfd8e3";
    context.fillRect(doorX + dir * 12 - 5, doorY + 14, 14, 6);
  } else if (item.door) {
    // 복도 쪽 출입구 — 캐노피와 계단
    const cx = x + w / 2;
    const dir = item.door === "bottom" ? 1 : -1;
    const edgeY = item.door === "bottom" ? y + h : y;
    context.fillStyle = "#1e293b";
    context.fillRect(cx - 26, edgeY - (dir > 0 ? 20 : 2), 52, 18);
    context.fillStyle = "rgba(255,255,255,0.5)";
    context.fillRect(cx - 22, edgeY - (dir > 0 ? 16 : 0), 44, 2);
    context.fillStyle = accent;
    context.beginPath();
    context.roundRect(cx - 36, edgeY + (dir > 0 ? 0 : -12), 72, 12, 5);
    context.fill();
    context.fillStyle = "rgba(255,255,255,0.55)";
    context.fillRect(cx - 30, edgeY + (dir > 0 ? 3 : -9), 60, 2.5);
    context.fillStyle = "#cfd8e3";
    context.fillRect(cx - 30, edgeY + (dir > 0 ? 12 : -19), 60, 7);
    context.fillStyle = "#b6c2d0";
    context.fillRect(cx - 24, edgeY + (dir > 0 ? 19 : -24), 48, 5);
  }
  context.textAlign = "left";
  context.textBaseline = "top";
}

function drawMountain(context: CanvasRenderingContext2D, item: Extract<Furniture, { type: "mountain" }>) {
  const { x, y, w, h } = px(item.rect);
  // 완만한 지면
  context.fillStyle = "rgba(88,160,110,0.35)";
  context.beginPath();
  context.moveTo(x, y + h);
  context.lineTo(x + w * 0.12, y + h * 0.72);
  context.lineTo(x + w, y + h * 0.6);
  context.lineTo(x + w, y + h);
  context.closePath();
  context.fill();
  // 산 실루엣
  context.beginPath();
  context.moveTo(x, y + h);
  context.lineTo(x + w * 0.16, y + h * 0.58);
  context.lineTo(x + w * 0.34, y + h * 0.76);
  context.lineTo(x + w * 0.6, y + h * 0.14);
  context.lineTo(x + w * 0.82, y + h * 0.62);
  context.lineTo(x + w, y + h * 0.4);
  context.lineTo(x + w, y + h);
  context.closePath();
  context.fillStyle = "#2f7d4f";
  context.fill();
  // 설산 봉우리
  context.beginPath();
  context.moveTo(x + w * 0.52, y + h * 0.27);
  context.lineTo(x + w * 0.6, y + h * 0.14);
  context.lineTo(x + w * 0.68, y + h * 0.27);
  context.closePath();
  context.fillStyle = "rgba(255,255,255,0.9)";
  context.fill();
  // 등산로
  context.strokeStyle = "rgba(250,240,200,0.8)";
  context.lineWidth = 3;
  context.setLineDash([7, 6]);
  context.beginPath();
  context.moveTo(x + 18, y + h - 14);
  context.bezierCurveTo(x + w * 0.28, y + h * 0.7, x + w * 0.46, y + h * 0.8, x + w * 0.58, y + h * 0.2);
  context.stroke();
  context.setLineDash([]);
  // 정상 깃발
  context.strokeStyle = "#f8fafc";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x + w * 0.58, y + h * 0.2);
  context.lineTo(x + w * 0.58, y + h * 0.06);
  context.stroke();
  context.fillStyle = "#ef4444";
  context.beginPath();
  context.moveTo(x + w * 0.58, y + h * 0.06);
  context.lineTo(x + w * 0.58 + 12, y + h * 0.1);
  context.lineTo(x + w * 0.58, y + h * 0.14);
  context.closePath();
  context.fill();
  // 나무
  for (const [tx, ty] of [
    [0.14, 0.84],
    [0.3, 0.9],
    [0.78, 0.9],
  ]) {
    context.fillStyle = "#1d5a33";
    context.beginPath();
    context.arc(x + w * tx, y + h * ty, 6, 0, Math.PI * 2);
    context.fill();
  }
}

function drawStream(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  // 물가 잔디 둑
  context.fillStyle = "#4f9b63";
  context.fillRect(x, y - 7, w, h + 14);
  context.fillStyle = "#6cb87c";
  context.fillRect(x, y - 4, w, 4);
  context.fillRect(x, y + h, w, 4);
  // 물
  const grad = context.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, "#79c2e0");
  grad.addColorStop(0.45, "#a4dcf1");
  grad.addColorStop(1, "#6fb6d6");
  context.fillStyle = grad;
  context.fillRect(x, y, w, h);
  // 물결
  context.strokeStyle = "rgba(255,255,255,0.5)";
  context.lineWidth = 1.6;
  for (let sx = x + 18; sx < x + w - 10; sx += 46) {
    context.beginPath();
    context.moveTo(sx, y + h * 0.36);
    context.quadraticCurveTo(sx + 8, y + h * 0.24, sx + 18, y + h * 0.36);
    context.quadraticCurveTo(sx + 28, y + h * 0.48, sx + 36, y + h * 0.36);
    context.stroke();
    context.beginPath();
    context.moveTo(sx + 12, y + h * 0.72);
    context.quadraticCurveTo(sx + 20, y + h * 0.6, sx + 30, y + h * 0.72);
    context.stroke();
  }
  // 돌다리 느낌의 가장자리
  context.fillStyle = "rgba(148,163,184,0.55)";
  context.fillRect(x, y, w, 2);
  context.fillRect(x, y + h - 2, w, 2);
}

function drawBridge(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "rgba(15,23,42,0.22)";
  context.fillRect(x + 4, y + h - 2, w, 6);
  // 판자
  context.fillStyle = "#c9a06a";
  context.fillRect(x, y, w, h);
  context.strokeStyle = "rgba(110,74,38,0.4)";
  context.lineWidth = 1;
  for (let py = y + 5; py < y + h; py += 7) {
    context.beginPath();
    context.moveTo(x + 2, py);
    context.lineTo(x + w - 2, py);
    context.stroke();
  }
  // 난간
  context.fillStyle = "#9a7748";
  context.fillRect(x, y, 3, h);
  context.fillRect(x + w - 3, y, 3, h);
  context.fillStyle = "#7a5c36";
  context.fillRect(x - 1, y - 2, 5, 3);
  context.fillRect(x + w - 4, y - 2, 5, 3);
}

function drawTree(context: CanvasRenderingContext2D, x: number, y: number) {
  const cx = x * TILE + TILE / 2;
  const cy = y * TILE + TILE / 2;
  context.fillStyle = "rgba(15,23,42,0.14)";
  context.beginPath();
  context.ellipse(cx + 3, cy + 20, 14, 5, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#8a6240";
  context.fillRect(cx - 3, cy + 4, 6, 16);
  context.fillStyle = "#2f7d4f";
  context.beginPath();
  context.arc(cx, cy - 2, 16, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#43a06a";
  context.beginPath();
  context.arc(cx - 8, cy + 4, 11, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(cx + 8, cy + 3, 10, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "rgba(160,230,190,0.55)";
  context.beginPath();
  context.arc(cx - 4, cy - 7, 6, 0, Math.PI * 2);
  context.fill();
}

function drawBench(context: CanvasRenderingContext2D, rect: Rect, accent: string) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "rgba(15,23,42,0.16)";
  context.fillRect(x + 2, y + h - 1, w, 4);
  context.fillStyle = accent;
  context.beginPath();
  context.roundRect(x, y, w, h, 4);
  context.fill();
  context.fillStyle = "rgba(255,255,255,0.28)";
  for (let i = 0; i < 3; i += 1) {
    context.fillRect(x + 3, y + 2 + i * ((h - 4) / 3), w - 6, (h - 4) / 3 - 2);
  }
  context.fillStyle = "#5d4127";
  context.fillRect(x, y + h, 3, 8);
  context.fillRect(x + w - 3, y + h, 3, 8);
}

function drawRoadMarks(context: CanvasRenderingContext2D, floor: Floor) {
  for (const area of floor.areas) {
    if (area.kind !== "road") continue;
    const { x, y, w, h } = px(area.rect);
    // 중앙 점선
    context.strokeStyle = "rgba(250,250,250,0.7)";
    context.lineWidth = 3;
    context.setLineDash([16, 14]);
    context.beginPath();
    context.moveTo(x + w / 2, y + 12);
    context.lineTo(x + w / 2, y + h - 34);
    context.stroke();
    context.setLineDash([]);
    // 횡단보도
    const stripes = 5;
    const sw = (w - 28) / stripes;
    context.fillStyle = "rgba(250,250,250,0.72)";
    for (let i = 0; i < stripes; i += 1) {
      context.fillRect(x + 14 + i * sw + 3, y + h - 28, sw - 6, 16);
    }
    // 연석
    context.fillStyle = "rgba(255,255,255,0.4)";
    context.fillRect(x, y, 3, h);
    context.fillRect(x + w - 3, y, 3, h);
  }
}

function drawNotice(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  // 그림자
  context.fillStyle = "rgba(15,23,42,0.2)";
  context.fillRect(x + 5, y + h - 2, w, 5);
  // 은색 프레임
  context.fillStyle = "#b9c6d6";
  context.beginPath();
  context.roundRect(x - 2, y - 2, w + 4, h + 4, 8);
  context.fill();
  // 파란 패널
  const grad = context.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0, "#3b82f6");
  grad.addColorStop(1, "#1d4ed8");
  context.fillStyle = grad;
  context.beginPath();
  context.roundRect(x, y, w, h, 6);
  context.fill();
  // 헤더
  context.fillStyle = "rgba(15,23,42,0.22)";
  context.fillRect(x, y, w, 18);
  context.fillStyle = "#ffffff";
  context.font = "700 9px system-ui, sans-serif";
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText("📢 공지", x + 6, y + 9.5);

  // 핀으로 고정된 메모지 3장 — 세로 게시판
  const notes = ["#fef3c7", "#ffffff", "#fce7f3"];
  const pad = 6;
  const gap = 7;
  const noteH = (h - 18 - pad * 2 - gap * 2) / 3;
  for (let i = 0; i < 3; i += 1) {
    const nx = x + pad;
    const ny = y + 18 + pad + i * (noteH + gap);
    context.fillStyle = notes[i];
    context.beginPath();
    context.roundRect(nx, ny, w - pad * 2, noteH, 3);
    context.fill();
    // 압정
    context.fillStyle = i === 0 ? "#f59e0b" : i === 1 ? "#60a5fa" : "#ec4899";
    context.beginPath();
    context.arc(nx + (w - pad * 2) / 2, ny + 4, 2, 0, Math.PI * 2);
    context.fill();
    // 글줄
    context.strokeStyle = "rgba(15,23,42,0.18)";
    context.lineWidth = 1;
    const lines = Math.max(2, Math.floor((noteH - 14) / 6));
    for (let line = 0; line < lines; line += 1) {
      const ly = ny + 11 + line * 6;
      if (ly > ny + noteH - 4) break;
      context.beginPath();
      context.moveTo(nx + 5, ly);
      context.lineTo(nx + w - pad * 2 - 5, ly);
      context.stroke();
    }
  }
  context.textBaseline = "top";
}

function drawPad(context: CanvasRenderingContext2D, rect: Rect, accent: string) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = rgba(accent, 0.16);
  context.beginPath();
  context.roundRect(x, y, w, h, 8);
  context.fill();
  context.strokeStyle = rgba(accent, 0.65);
  context.lineWidth = 2;
  context.setLineDash([6, 4]);
  context.beginPath();
  context.roundRect(x + 2, y + 2, w - 4, h - 4, 7);
  context.stroke();
  context.setLineDash([]);
}

function drawShelf(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  context.fillStyle = "rgba(15,23,42,0.14)";
  context.fillRect(x + 3, y + h - 2, w, 4);
  context.fillStyle = "#b6c2d0";
  context.fillRect(x, y, w, h);
  context.fillStyle = "#e2e8f0";
  context.fillRect(x + 2, y + 2, w - 4, h - 4);
  // 상품 진열
  const colors = ["#ef4444", "#f59e0b", "#22c55e", "#38bdf8", "#a78bfa", "#f472b6"];
  let index = 0;
  for (let yy = y + 4; yy < y + h - 6; yy += 14) {
    for (let xx = x + 4; xx < x + w - 8; xx += 12) {
      context.fillStyle = colors[index % colors.length];
      index += 1;
      context.fillRect(xx, yy, 9, 9);
    }
  }
}

function drawBoard(context: CanvasRenderingContext2D, rect: Rect) {
  const { x, y, w, h } = px(rect);
  // 그림자
  context.fillStyle = "rgba(15,23,42,0.18)";
  context.fillRect(x + 3, y + h - 2, w, 4);
  // 프레임
  context.fillStyle = "#475569";
  context.beginPath();
  context.roundRect(x, y, w, h, 4);
  context.fill();
  // 코르크 보드
  context.fillStyle = "#d9c19a";
  context.fillRect(x + 3, y + 3, w - 6, h - 6);
  // 헤더
  context.fillStyle = "#334155";
  context.fillRect(x + 3, y + 3, w - 6, 9);
  context.fillStyle = "#f8fafc";
  context.font = "700 6px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("📋 안내 게시판 · 방명록 · 우수사원 · 채팅 순위", x + w / 2, y + 7.5);
  // 메모 3장
  const notes = ["#fef3c7", "#ffffff", "#fce7f3"];
  for (let i = 0; i < 3; i += 1) {
    const nw = (w - 18) / 3;
    const nx = x + 6 + i * (nw + 3);
    const ny = y + 16;
    context.fillStyle = notes[i];
    context.fillRect(nx, ny, nw, h - 21);
    context.fillStyle = i === 0 ? "#f59e0b" : i === 1 ? "#60a5fa" : "#ec4899";
    context.beginPath();
    context.arc(nx + nw / 2, ny + 2.5, 1.6, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "rgba(15,23,42,0.18)";
    context.lineWidth = 0.8;
    for (let line = 0; line < 3; line += 1) {
      context.beginPath();
      context.moveTo(nx + 3, ny + 7 + line * 4);
      context.lineTo(nx + nw - 3, ny + 7 + line * 4);
      context.stroke();
    }
  }
  context.textAlign = "left";
  context.textBaseline = "top";
}

function drawLabel(context: CanvasRenderingContext2D, item: Extract<Furniture, { type: "label" }>, theme: Theme) {
  context.font = "700 11px system-ui, sans-serif";
  const width = context.measureText(item.text).width;
  const x = item.x * TILE;
  const y = item.y * TILE;
  context.fillStyle = theme.palette.labelBg;
  context.beginPath();
  context.roundRect(x - 2, y - 2, width + 12, 18, 9);
  context.fill();
  context.strokeStyle = rgba(item.accent ?? "#64748b", 0.4);
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = theme.palette.zoneText;
  context.textAlign = "left";
  context.textBaseline = "middle";
  context.fillText(item.text, x + 4, y + 7);
  context.textBaseline = "top";
}

/* ── 경기장 ─────────────────────────────── */

function courtRect(rect: Rect) {
  return {
    x: rect.x * TILE + 5,
    y: rect.y * TILE + 5,
    w: rect.w * TILE - 10,
    h: rect.h * TILE - 10,
  };
}

function drawCourt(context: CanvasRenderingContext2D, item: Extract<Furniture, { type: "court" }>) {
  const { x, y, w, h } = courtRect(item.rect);
  context.save();
  context.beginPath();
  context.roundRect(x, y, w, h, 10);
  context.clip();

  switch (item.game) {
    case "futsal": {
      context.fillStyle = "#1f9d55";
      context.fillRect(x, y, w, h);
      for (let i = 0; i < 8; i += 1) {
        context.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)";
        context.fillRect(x + ((w / 8) * i), y, w / 8, h);
      }
      context.strokeStyle = "rgba(255,255,255,0.75)";
      context.lineWidth = 2;
      context.strokeRect(x + 10, y + 10, w - 20, h - 20);
      context.beginPath();
      context.moveTo(x + w / 2, y + 10);
      context.lineTo(x + w / 2, y + h - 10);
      context.stroke();
      context.beginPath();
      context.arc(x + w / 2, y + h / 2, 26, 0, Math.PI * 2);
      context.stroke();
      const box = Math.min(40, w * 0.16);
      context.strokeRect(x + 10, y + h / 2 - 30, box, 60);
      context.strokeRect(x + w - 10 - box, y + h / 2 - 30, box, 60);
      context.fillStyle = "rgba(255,255,255,0.9)";
      context.fillRect(x + 5, y + h / 2 - 18, 5, 36);
      context.fillRect(x + w - 10, y + h / 2 - 18, 5, 36);
      break;
    }
    case "basketball": {
      context.fillStyle = "#c2703d";
      context.fillRect(x, y, w, h);
      context.strokeStyle = "rgba(255,255,255,0.8)";
      context.lineWidth = 2;
      context.strokeRect(x + 10, y + 10, w - 20, h - 20);
      context.beginPath();
      context.moveTo(x + w / 2, y + 10);
      context.lineTo(x + w / 2, y + h - 10);
      context.stroke();
      context.beginPath();
      context.arc(x + w / 2, y + h / 2, 24, 0, Math.PI * 2);
      context.stroke();
      context.strokeRect(x + 10, y + h / 2 - 40, 52, 80);
      context.strokeRect(x + w - 62, y + h / 2 - 40, 52, 80);
      context.strokeStyle = "#f97316";
      context.lineWidth = 3;
      context.beginPath();
      context.arc(x + 18, y + h / 2, 8, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.arc(x + w - 18, y + h / 2, 8, 0, Math.PI * 2);
      context.stroke();
      break;
    }
    case "billiards": {
      context.fillStyle = "#7c4a1e";
      context.fillRect(x, y, w, h);
      context.fillStyle = "#0f7a4f";
      context.fillRect(x + 12, y + 12, w - 24, h - 24);
      const pockets: [number, number][] = [
        [x + 12, y + 12],
        [x + w / 2, y + 12],
        [x + w - 12, y + 12],
        [x + 12, y + h - 12],
        [x + w / 2, y + h - 12],
        [x + w - 12, y + h - 12],
      ];
      for (const [cx, cy] of pockets) {
        context.fillStyle = "#0b1020";
        context.beginPath();
        context.arc(cx, cy, 8, 0, Math.PI * 2);
        context.fill();
      }
      const balls: [number, number, string][] = [
        [x + w / 2, y + h / 2, "#f8fafc"],
        [x + w / 2 + 18, y + h / 2, "#facc15"],
        [x + w / 2 - 18, y + h / 2, "#ef4444"],
      ];
      for (const [cx, cy, color] of balls) {
        context.fillStyle = color;
        context.beginPath();
        context.arc(cx, cy, 6, 0, Math.PI * 2);
        context.fill();
      }
      break;
    }
    case "bowling": {
      context.fillStyle = "#0b1020";
      context.fillRect(x, y, w, h);
      const laneY = y + 18;
      const laneH = h - 36;
      context.fillStyle = "#c8a06a";
      context.fillRect(x + 16, laneY, w - 32, laneH);
      context.fillStyle = "rgba(120,72,32,0.18)";
      for (let i = 0; i < 5; i += 1) context.fillRect(x + 16, laneY + (laneH / 5) * i, w - 32, 1.5);
      const baseX = x + w - 34;
      for (let row = 0; row < 4; row += 1) {
        for (let k = 0; k <= row; k += 1) {
          context.fillStyle = "#f8fafc";
          context.beginPath();
          context.arc(baseX - row * 10, laneY + laneH / 2 - (row * 11) / 2 + k * 11, 4, 0, Math.PI * 2);
          context.fill();
          context.fillStyle = "#ef4444";
          context.fillRect(baseX - row * 10 - 1.5, laneY + laneH / 2 - (row * 11) / 2 + k * 11 - 2, 3, 1.5);
        }
      }
      context.fillStyle = "#1e293b";
      context.beginPath();
      context.arc(x + 34, laneY + laneH / 2, 8, 0, Math.PI * 2);
      context.fill();
      break;
    }
    case "tt": {
      context.fillStyle = "#14213d";
      context.fillRect(x, y, w, h);
      const tw = Math.min(w - 40, 150);
      const th = Math.min(h - 26, 200);
      const tx = x + (w - tw) / 2;
      const ty = y + (h - th) / 2;
      context.fillStyle = "#1d4ed8";
      context.fillRect(tx, ty, tw, th);
      context.strokeStyle = "rgba(255,255,255,0.85)";
      context.lineWidth = 2;
      context.strokeRect(tx, ty, tw, th);
      const netY = ty + th / 2;
      context.fillStyle = "rgba(226,232,240,0.9)";
      context.fillRect(tx - 5, netY - 2, tw + 10, 4);
      context.fillStyle = "#fbbf24";
      context.beginPath();
      context.arc(tx + tw * 0.7, netY - 22, 4, 0, Math.PI * 2);
      context.fill();
      break;
    }
    case "badminton": {
      context.fillStyle = "#0b3d2e";
      context.fillRect(x, y, w, h);
      context.strokeStyle = "rgba(255,255,255,0.8)";
      context.lineWidth = 2;
      context.strokeRect(x + 12, y + 12, w - 24, h - 24);
      const netY = y + h / 2;
      context.fillStyle = "rgba(248,250,252,0.9)";
      context.fillRect(x + 12, netY - 2, w - 24, 4);
      context.fillStyle = "#f8fafc";
      context.beginPath();
      context.arc(x + w * 0.6, netY - 26, 4, 0, Math.PI * 2);
      context.fill();
      break;
    }
    case "tetris": {
      context.fillStyle = "#0f172a";
      context.fillRect(x, y, w, h);
      const cell = 20;
      context.strokeStyle = "rgba(148,163,184,0.14)";
      context.lineWidth = 1;
      for (let gx = x; gx < x + w; gx += cell) {
        context.beginPath();
        context.moveTo(gx, y);
        context.lineTo(gx, y + h);
        context.stroke();
      }
      for (let gy = y; gy < y + h; gy += cell) {
        context.beginPath();
        context.moveTo(x, gy);
        context.lineTo(x + w, gy);
        context.stroke();
      }
      const colors = ["#38bdf8", "#f472b6", "#facc15", "#a78bfa", "#34d399"];
      const cols = Math.floor(w / cell);
      for (let col = 0; col < cols; col += 1) {
        const stack = 1 + ((col * 5 + 2) % 3);
        for (let row = 0; row < stack; row += 1) {
          context.fillStyle = colors[(col + row) % colors.length];
          context.fillRect(x + col * cell + 1, y + h - (row + 1) * cell + 1, cell - 2, cell - 2);
        }
      }
      break;
    }
    case "hiking": {
      context.fillStyle = "#2f7d4f";
      context.fillRect(x, y, w, h);
      context.beginPath();
      context.moveTo(x, y + h);
      context.lineTo(x + w * 0.32, y + h * 0.3);
      context.lineTo(x + w * 0.5, y + h * 0.6);
      context.lineTo(x + w * 0.72, y + h * 0.18);
      context.lineTo(x + w, y + h);
      context.closePath();
      context.fillStyle = "rgba(15,61,46,0.9)";
      context.fill();
      context.strokeStyle = "rgba(250,240,200,0.7)";
      context.lineWidth = 3;
      context.setLineDash([7, 7]);
      context.beginPath();
      context.moveTo(x + 18, y + h - 14);
      context.bezierCurveTo(x + w * 0.3, y + h * 0.65, x + w * 0.55, y + h * 0.75, x + w * 0.7, y + h * 0.25);
      context.stroke();
      context.setLineDash([]);
      context.strokeStyle = "#f8fafc";
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(x + w * 0.7, y + h * 0.25);
      context.lineTo(x + w * 0.7, y + h * 0.09);
      context.stroke();
      context.fillStyle = "#ef4444";
      context.beginPath();
      context.moveTo(x + w * 0.7, y + h * 0.09);
      context.lineTo(x + w * 0.7 + 12, y + h * 0.13);
      context.lineTo(x + w * 0.7, y + h * 0.17);
      context.closePath();
      context.fill();
      break;
    }
  }

  context.restore();
}

/* ── 입구 표시 ───────────────────────────── */

function drawTrigger(context: CanvasRenderingContext2D, trigger: Trigger) {
  const r = trigger.rect;
  const cx = (r.x + r.w / 2) * TILE;
  const cy = (r.y + r.h / 2) * TILE;

  if (trigger.type === "game") {
    const meta = { pingpong: "🏓", tt: "🏓", billiards: "🎱", bowling: "🎳", badminton: "🏸", tetris: "🧱", basketball: "🏀", futsal: "⚽", hiking: "⛰️", storeHeist: "🛒" } as Record<string, string>;
    const accent = { pingpong: "#dc2626", tt: "#dc2626", billiards: "#0f766e", bowling: "#b45309", badminton: "#7c3aed", tetris: "#2563eb", basketball: "#ea580c", futsal: "#16a34a", hiking: "#0d9488", storeHeist: "#0891b2" } as Record<string, string>;
    context.fillStyle = rgba(accent[trigger.game] ?? "#2f6fed", 0.18);
    context.beginPath();
    context.ellipse(cx, cy + 4, 24, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.font = "18px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(meta[trigger.game] ?? "🎮", cx, cy);
    context.textBaseline = "top";
    context.textAlign = "left";
  } else if (trigger.type === "portal") {
    /* 풋살 포탈 — 바닥에 초록 발광 링 + 축구공 */
    context.fillStyle = "rgba(22,163,74,0.20)";
    context.beginPath();
    context.ellipse(cx, cy, 30, 16, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "rgba(22,163,74,0.85)";
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(cx, cy, 30, 16, 0, 0, Math.PI * 2);
    context.stroke();
    context.font = "18px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("⚽", cx, cy);
    context.textBaseline = "top";
    context.textAlign = "left";
  } else if (trigger.type === "enter" || trigger.type === "exit") {
    context.fillStyle = "rgba(47,111,237,0.16)";
    context.beginPath();
    context.ellipse(cx, cy, 22, 12, 0, 0, Math.PI * 2);
    context.fill();
    context.font = "16px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(trigger.type === "enter" ? "🚪" : "🚪", cx, cy);
    context.textBaseline = "top";
    context.textAlign = "left";
  } else if (trigger.type === "info") {
    context.fillStyle = "rgba(47,111,237,0.12)";
    context.beginPath();
    context.ellipse(cx, cy, 20, 8, 0, 0, Math.PI * 2);
    context.fill();
  } else if (trigger.type === "board") {
    context.fillStyle = "rgba(71,85,105,0.14)";
    context.beginPath();
    context.ellipse(cx, cy, 22, 8, 0, 0, Math.PI * 2);
    context.fill();
    context.font = "13px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("📋", cx, cy);
    context.textBaseline = "top";
    context.textAlign = "left";
  } else if (trigger.type === "notice") {
    context.fillStyle = "rgba(37,99,235,0.16)";
    context.beginPath();
    context.ellipse(cx, cy, 24, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.font = "14px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("📢", cx, cy);
    context.textBaseline = "top";
    context.textAlign = "left";
  }
}

/** 임원실 쪽지함 — 편지 봉투가 그려진 작은 우체통 */
function drawMailbox(context: CanvasRenderingContext2D, rect: Rect, accent: string) {
  const x = rect.x * TILE;
  const y = rect.y * TILE;
  const w = rect.w * TILE;
  const h = rect.h * TILE;

  context.fillStyle = "rgba(15, 23, 42, 0.15)";
  context.beginPath();
  context.ellipse(x + w / 2, y + h + 2, w * 0.42, 5, 0, 0, Math.PI * 2);
  context.fill();

  context.fillStyle = accent;
  context.beginPath();
  context.roundRect(x + 4, y + 5, w - 8, h - 8, 6);
  context.fill();

  context.fillStyle = "rgba(255, 255, 255, 0.3)";
  context.beginPath();
  context.roundRect(x + 9, y + 9, w - 18, 7, 3.5);
  context.fill();

  context.fillStyle = "#f8fafc";
  context.beginPath();
  context.roundRect(x + w / 2 - 9, y + h / 2 - 2, 18, 12, 2.5);
  context.fill();
  context.strokeStyle = accent;
  context.lineWidth = 1.4;
  context.beginPath();
  context.moveTo(x + w / 2 - 9, y + h / 2 - 2);
  context.lineTo(x + w / 2, y + h / 2 + 5);
  context.lineTo(x + w / 2 + 9, y + h / 2 - 2);
  context.stroke();
}

function drawFurniture(
  context: CanvasRenderingContext2D,
  item: Furniture,
  theme: Theme,
  stairs: { up: boolean; down: boolean }
) {
  switch (item.type) {
    case "mailbox":
      drawMailbox(context, item.rect, item.accent ?? "#0f766e");
      break;
    case "elevator":
      drawElevator(context, item.rect);
      break;
    case "stairs":
      drawStairs(context, item.rect, stairs.up, stairs.down);
      break;
    case "infoDesk":
      drawInfoDesk(context, item.rect);
      break;
    case "counter":
      drawCounter(context, item.rect);
      break;
    case "fridge":
      drawFridge(context, item.rect);
      break;
    case "coffee":
      drawCoffee(context, item.rect);
      break;
    case "table":
      drawTable(context, item.rect);
      break;
    case "conferenceTable":
      drawConferenceTable(context, item.rect);
      break;
    case "door":
      drawDoor(context, item.rect, item.label, item.accent ?? "#475569");
      break;
    case "sofa":
      drawSofa(context, item.rect, item.accent ?? "#2f6fed");
      break;
    case "plant":
      drawPlant(context, item.x, item.y);
      break;
    case "ashtray":
      drawAshtray(context, item.x, item.y);
      break;
    case "building":
      drawBuilding(context, item);
      break;
    case "mountain":
      drawMountain(context, item);
      break;
    case "stream":
      drawStream(context, item.rect);
      break;
    case "bridge":
      drawBridge(context, item.rect);
      break;
    case "tree":
      drawTree(context, item.x, item.y);
      break;
    case "bench":
      drawBench(context, item.rect, item.accent ?? "#8b5e34");
      break;
    case "board":
      drawBoard(context, item.rect);
      break;
    case "notice":
      drawNotice(context, item.rect);
      break;
    case "pad":
      drawPad(context, item.rect, item.accent ?? "#2f6fed");
      break;
    case "shelf":
      drawShelf(context, item.rect);
      break;
    case "court":
      drawCourt(context, item);
      break;
    case "label":
      drawLabel(context, item, theme);
      break;
  }
}

export function drawFloorScene(context: CanvasRenderingContext2D, floor: Floor, theme: Theme) {
  context.fillStyle = theme.palette.bg;
  context.fillRect(0, 0, floor.world.w * TILE, floor.world.h * TILE);
  drawAreas(context, floor);
  drawRoadMarks(context, floor);
  drawWalls(context, floor.walls);
  // 최상층(옥상)은 올라가기, 최하층(1F)은 내려가기 레인을 숨긴다.
  const stairs = { up: floor.id !== "roof", down: floor.id !== "lobby" };
  for (const item of floor.furniture) drawFurniture(context, item, theme, stairs);
  for (const trigger of floor.triggers) drawTrigger(context, trigger);
}
