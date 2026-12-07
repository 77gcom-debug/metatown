// 오피스 좌석 배정 — 날짜가 바뀌면 자리가 다시 섞인다.
export type SeatMember = { id: string; name: string };

export function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function hash(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 같은 날에는 항상 같은 결과가 나오도록 좌석을 배정한다.
 * 다음 날이 되면 시드가 바뀌어 자리가 다시 섞인다.
 */
export function assignSeats(deskCount: number, members: SeatMember[], day = todayKey()): Map<string, number> {
  const seats = Array.from({ length: deskCount }, (_, index) => index);
  const random = mulberry32(hash(`metatown-seat:${day}`));
  for (let i = seats.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [seats[i], seats[j]] = [seats[j], seats[i]];
  }

  const ordered = [...members].sort((a, b) => hash(`${a.id}:${day}`) - hash(`${b.id}:${day}`));
  const result = new Map<string, number>();
  ordered.forEach((member, index) => {
    if (index < seats.length) result.set(member.id, seats[index]);
  });
  return result;
}

/** 좌석 인덱스를 A1~F6 형태의 자리 이름으로 바꾼다. */
export function seatLabel(index: number, cols = 6) {
  const row = Math.floor(index / cols);
  const col = (index % cols) + 1;
  return `${String.fromCharCode(65 + row)}${col}`;
}
