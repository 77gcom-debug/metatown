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
