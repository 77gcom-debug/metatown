// 테이블 4인석 — 테이블 사방에 놓인 의자 위치
import type { Rect } from "./world";

export type SeatDir = "up" | "down" | "left" | "right";

export type SeatSpot = {
  x: number;
  y: number;
  /** 앉았을 때 바라보는 방향 (테이블 쪽) */
  face: SeatDir;
};

/** 테이블을 기준으로 위·아래·왼쪽·오른쪽 네 자리를 돌려준다. */
export function tableSeats(rect: Rect): SeatSpot[] {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const gap = 0.66;
  return [
    { x: cx, y: rect.y - gap, face: "down" },
    { x: cx, y: rect.y + rect.h + gap, face: "up" },
    { x: rect.x - gap, y: cy, face: "right" },
    { x: rect.x + rect.w + gap, y: cy, face: "left" },
  ];
}

export type ConferenceSeat = SeatSpot & { title?: string };

/**
 * 긴 사각 회의 테이블 둘레에 count개 의자를 배치한다.
 * 양 끝(머리) 자리에 직책(titles[0]=왼쪽 끝, titles[1]=오른쪽 끝)을,
 * 상단 가운데 자리에 titles[2]를 표시한다.
 */
export function conferenceSeats(rect: Rect, count: number, titles: string[] = []): ConferenceSeat[] {
  const cy = rect.y + rect.h / 2;
  const gap = 0.66;
  const total = Math.max(2, Math.floor(count));
  const side = Math.max(0, total - 2);
  const topCount = Math.ceil(side / 2);
  const bottomCount = side - topCount;
  const spots: ConferenceSeat[] = [
    { x: rect.x - gap, y: cy, face: "right", title: titles[0] },
    { x: rect.x + rect.w + gap, y: cy, face: "left", title: titles[1] },
  ];
  if (topCount > 0) {
    const step = rect.w / topCount;
    const mid = Math.floor(topCount / 2);
    for (let i = 0; i < topCount; i += 1) {
      spots.push({
        x: rect.x + (i + 0.5) * step,
        y: rect.y - gap,
        face: "down",
        title: i === mid ? titles[2] : undefined,
      });
    }
  }
  if (bottomCount > 0) {
    const step = rect.w / bottomCount;
    for (let i = 0; i < bottomCount; i += 1) {
      spots.push({ x: rect.x + (i + 0.5) * step, y: rect.y + rect.h + gap, face: "up" });
    }
  }
  return spots;
}
