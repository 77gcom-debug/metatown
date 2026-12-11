// 2D 메타버스 '메타타운' 월드 엔진 — 바닥·벽 충돌 판정
export const TILE = 32;

export type Rect = { x: number; y: number; w: number; h: number };

export type Desk = { x: number; y: number; variant: number };

export type World = {
  w: number;
  h: number;
  tiles: Uint8Array;
  /** 충돌하는 벽/구조물 (타일 단위) */
  solids: Rect[];
  desks: Desk[];
};

/** 아바타 반경 기준 이동 가능 여부 */
export function walkable(world: World, x: number, y: number, withDesks = false) {
  const radius = 0.34;
  if (x < radius || y < radius || x > world.w - radius || y > world.h - radius) return false;

  for (const solid of world.solids) {
    if (
      x > solid.x - radius &&
      x < solid.x + solid.w + radius &&
      y > solid.y - radius &&
      y < solid.y + solid.h + radius
    ) {
      return false;
    }
  }

  if (withDesks) {
    for (const desk of world.desks) {
      if (Math.hypot(desk.x + 0.5 - x, desk.y + 0.5 - y) < radius + 0.5) return false;
    }
  }
  return true;
}

export type PathPoint = { x: number; y: number };

/**
 * 격자 A*로 장애물을 돌아가는 이동 경로를 만든다.
 * 반환값은 플레이어 위치를 뺀 경유지 목록이며, 도달할 수 없으면 null.
 */
export function findPath(
  world: World,
  from: PathPoint,
  to: PathPoint,
  withDesks = false,
  avoid: Rect[] = []
): PathPoint[] | null {
  const cols = world.w;
  const rows = world.h;
  const inside = (x: number, y: number, r: Rect) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  const blocked = (x: number, y: number) => avoid.some((r) => inside(x, y, r));
  const passable = (cx: number, cy: number) =>
    cx >= 0 &&
    cy >= 0 &&
    cx < cols &&
    cy < rows &&
    !blocked(cx + 0.5, cy + 0.5) &&
    walkable(world, cx + 0.5, cy + 0.5, withDesks);

  const cellOf = (p: PathPoint) => ({
    cx: Math.max(0, Math.min(cols - 1, Math.floor(p.x))),
    cy: Math.max(0, Math.min(rows - 1, Math.floor(p.y))),
  });

  // 통행 가능 여부를 칸 단위로 한 번만 계산해 둔다 — 경로 탐색/직선 판정에서 매번
  // 벽 목록을 도는 비용을 없애 클릭 반응(INP)을 빠르게 유지한다.
  const passGrid = new Uint8Array(cols * rows);
  for (let cy = 0; cy < rows; cy += 1) {
    for (let cx = 0; cx < cols; cx += 1) {
      if (passable(cx, cy)) passGrid[cy * cols + cx] = 1;
    }
  }
  const passableCell = (cx: number, cy: number) =>
    cx >= 0 && cy >= 0 && cx < cols && cy < rows && passGrid[cy * cols + cx] === 1;

  /** 클릭 지점이 벽/가구 안이면 가장 가까운 이동 가능 칸을 찾는다. */
  const nearestCell = (p: PathPoint) => {
    const origin = cellOf(p);
    if (passableCell(origin.cx, origin.cy)) return origin;
    for (let r = 1; r <= 12; r += 1) {
      let best: { cx: number; cy: number } | null = null;
      let bestDist = Infinity;
      for (let dy = -r; dy <= r; dy += 1) {
        for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const cx = origin.cx + dx;
          const cy = origin.cy + dy;
          if (!passableCell(cx, cy)) continue;
          const d = Math.hypot(cx + 0.5 - p.x, cy + 0.5 - p.y);
          if (d < bestDist) {
            bestDist = d;
            best = { cx, cy };
          }
        }
      }
      if (best) return best;
    }
    return null;
  };

  const start = nearestCell(from);
  const goal = nearestCell(to);
  if (!start || !goal) return null;

  const startKey = start.cy * cols + start.cx;
  const goalKey = goal.cy * cols + goal.cx;
  const raw: PathPoint[] = [];

  if (startKey !== goalKey) {
    const total = cols * rows;
    const gScore = new Float64Array(total).fill(Infinity);
    const fScore = new Float64Array(total).fill(Infinity);
    const cameFrom = new Int32Array(total).fill(-1);
    const closed = new Uint8Array(total);
    const open: number[] = [startKey];

    const heuristic = (cx: number, cy: number) => {
      const dx = Math.abs(cx - goal.cx);
      const dy = Math.abs(cy - goal.cy);
      return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
    };

    gScore[startKey] = 0;
    fScore[startKey] = heuristic(start.cx, start.cy);

    const dirs: [number, number, number][] = [
      [1, 0, 1],
      [-1, 0, 1],
      [0, 1, 1],
      [0, -1, 1],
      [1, 1, Math.SQRT2],
      [1, -1, Math.SQRT2],
      [-1, 1, Math.SQRT2],
      [-1, -1, Math.SQRT2],
    ];

    while (open.length > 0) {
      let bestIndex = 0;
      for (let i = 1; i < open.length; i += 1) {
        if (fScore[open[i]] < fScore[open[bestIndex]]) bestIndex = i;
      }
      const current = open[bestIndex];
      // 배열 중간 삭제(splice) 대신 마지막 원소로 덮어써 비용을 줄인다.
      open[bestIndex] = open[open.length - 1];
      open.pop();
      if (current === goalKey) break;
      if (closed[current]) continue;
      closed[current] = 1;
      const cx = current % cols;
      const cy = Math.floor(current / cols);
      for (const [dx, dy, cost] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!passableCell(nx, ny)) continue;
        // 대각선 이동 시 모서리를 스치지 않도록 양옆 칸도 확인
        if (dx !== 0 && dy !== 0 && (!passableCell(cx + dx, cy) || !passableCell(cx, cy + dy))) continue;
        const nextKey = ny * cols + nx;
        if (closed[nextKey]) continue;
        const tentative = gScore[current] + cost;
        if (tentative < gScore[nextKey]) {
          gScore[nextKey] = tentative;
          cameFrom[nextKey] = current;
          fScore[nextKey] = tentative + heuristic(nx, ny);
          open.push(nextKey);
        }
      }
    }

    if (gScore[goalKey] === Infinity) return null;

    const cells: PathPoint[] = [];
    let cursor = goalKey;
    while (cursor !== -1 && cursor !== startKey) {
      cells.push({ x: (cursor % cols) + 0.5, y: Math.floor(cursor / cols) + 0.5 });
      cursor = cameFrom[cursor];
    }
    cells.reverse();
    raw.push(...cells);
  }

  const exactGoal = walkable(world, to.x, to.y, withDesks) ? { x: to.x, y: to.y } : null;
  if (raw.length === 0) {
    if (exactGoal) raw.push(exactGoal);
  } else if (exactGoal) {
    raw[raw.length - 1] = exactGoal;
  }

  if (raw.length === 0) return [];

  // 시야가 확보되는 지점까지 건너뛰어 경로를 부드럽게 만든다.
  const lineClear = (a: PathPoint, b: PathPoint) => {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist / 0.2));
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const sx = a.x + (b.x - a.x) * t;
      const sy = a.y + (b.y - a.y) * t;
      if (blocked(sx, sy)) return false;
      if (!passableCell(Math.floor(sx), Math.floor(sy))) return false;
    }
    return true;
  };

  const points: PathPoint[] = [{ x: from.x, y: from.y }, ...raw];
  const smoothed: PathPoint[] = [points[0]];
  let anchor = 0;
  while (anchor < points.length - 1) {
    let next = points.length - 1;
    while (next > anchor + 1 && !lineClear(points[anchor], points[next])) next -= 1;
    smoothed.push(points[next]);
    anchor = next;
  }
  smoothed.shift();
  return smoothed;
}
