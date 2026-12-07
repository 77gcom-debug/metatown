// 아바타 외형 데이터 — 사람 형태 캐릭터의 옷·모자·표정·스타일 조합
export type CharacterStyle = "classic" | "chibi" | "slim" | "pixel" | "maple";

export type Look = {
  skin: string;
  hair: string;
  hairStyle: number;
  top: string;
  bottom: string;
  hat: number;
  face: number;
  style: CharacterStyle;
};

export const SKIN_TONES = ["#f6d7bd", "#eac09a", "#d9a878", "#b98055"];
export const HAIR_COLORS = ["#1f2937", "#4b2e1e", "#a16207", "#7c3aed"];
export const HAIR_STYLES = ["짧은 머리", "긴 머리", "포니테일"];
export const TOP_COLORS = ["#2f6fed", "#ef6b8f", "#0ea5a4", "#f59e0b", "#7c5cff", "#334155", "#f8fafc", "#facc15", "#e879f9"];
export const BOTTOM_COLORS = ["#1e293b", "#475569", "#2f6fed", "#7c3aed", "#0f766e", "#92400e"];

export const CHARACTER_STYLES: { id: CharacterStyle; name: string; desc: string }[] = [
  { id: "classic", name: "클래식", desc: "기본 3등신" },
  { id: "chibi", name: "치비", desc: "큰 머리 2등신" },
  { id: "slim", name: "슬림", desc: "긴 다리 8등신" },
  { id: "pixel", name: "픽셀", desc: "16비트 도트" },
  { id: "maple", name: "큐트", desc: "풍성한 헤어" },
];

export type Cosmetic = { name: string; premium?: boolean; price?: string };

export const HAT_ITEMS: Cosmetic[] = [
  { name: "없음" },
  { name: "캡" },
  { name: "비니" },
  { name: "헤드셋" },
  { name: "왕관", premium: true, price: "2,900원" },
  { name: "마법사 모자", premium: true, price: "2,900원" },
  { name: "고양이 귀", premium: true, price: "1,900원" },
];

export const FACE_ITEMS: Cosmetic[] = [
  { name: "웃음" },
  { name: "무표정" },
  { name: "활짝" },
  { name: "윙크" },
  { name: "놀람" },
  { name: "하트눈", premium: true, price: "1,900원" },
  { name: "선글라스", premium: true, price: "1,900원" },
];

/** 유료 상의 색상 — 추후 결제로 해제 */
export const PREMIUM_TOPS = new Set(["#facc15", "#e879f9"]);
export const isPremiumTop = (color: string) => PREMIUM_TOPS.has(color);

export const DEFAULT_LOOK: Look = {
  skin: SKIN_TONES[1],
  hair: HAIR_COLORS[0],
  hairStyle: 0,
  top: TOP_COLORS[0],
  bottom: BOTTOM_COLORS[0],
  hat: 0,
  face: 0,
  style: "classic",
};

/** NPC마다 겹치지 않도록 인덱스 기반으로 외형을 조합한다. */
export function lookFor(index: number): Look {
  return {
    skin: SKIN_TONES[index % SKIN_TONES.length],
    hair: HAIR_COLORS[(index * 3) % HAIR_COLORS.length],
    hairStyle: index % HAIR_STYLES.length,
    top: TOP_COLORS[index % TOP_COLORS.length],
    bottom: BOTTOM_COLORS[(index * 2) % BOTTOM_COLORS.length],
    hat: index % 4,
    face: index % 5,
    style: CHARACTER_STYLES[index % CHARACTER_STYLES.length].id,
  };
}

/** 저장된 예전 프로필({ name, color })도 새 형식으로 변환한다. */
export function normalizeLook(value: unknown): Look {
  const raw = (value ?? {}) as Partial<Look> & { color?: string };
  const style = CHARACTER_STYLES.some((item) => item.id === raw.style) ? (raw.style as CharacterStyle) : DEFAULT_LOOK.style;
  return {
    skin: typeof raw.skin === "string" ? raw.skin : DEFAULT_LOOK.skin,
    hair: typeof raw.hair === "string" ? raw.hair : DEFAULT_LOOK.hair,
    hairStyle: Number.isFinite(raw.hairStyle) ? Number(raw.hairStyle) : DEFAULT_LOOK.hairStyle,
    top: typeof raw.top === "string" ? raw.top : raw.color || DEFAULT_LOOK.top,
    bottom: typeof raw.bottom === "string" ? raw.bottom : DEFAULT_LOOK.bottom,
    hat: Number.isFinite(raw.hat) ? Number(raw.hat) : DEFAULT_LOOK.hat,
    face: Number.isFinite(raw.face) ? Number(raw.face) : DEFAULT_LOOK.face,
    style,
  };
}

function shade(hex: string, amount: number) {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const num = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 255) + amount));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 255) + amount));
  const b = Math.max(0, Math.min(255, (num & 255) + amount));
  return `rgb(${r}, ${g}, ${b})`;
}

type HeadFrame = { x: number; y: number; r: number };
type Box = { x: number; y: number; w: number; h: number };

type BodySpec = {
  legs: Box[];
  shoes: Box[];
  arms: Box[];
  torso: Box & { r: number };
  neck: Box;
  head: HeadFrame;
  shadow: { y: number; rx: number; ry: number };
};

const BODY_SPECS: Record<"classic" | "chibi" | "slim", BodySpec> = {
  classic: {
    legs: [
      { x: -4, y: 2, w: 3.8, h: 8 },
      { x: 0.5, y: 2, w: 3.8, h: 8 },
    ],
    shoes: [
      { x: -4.6, y: 8.6, w: 4.6, h: 3.4 },
      { x: 0, y: 8.6, w: 4.6, h: 3.4 },
    ],
    arms: [
      { x: -9.4, y: -2, w: 2.6, h: 8 },
      { x: 7.2, y: -2, w: 2.6, h: 8 },
    ],
    torso: { x: -7, y: -3.5, w: 14, h: 12, r: 3.2 },
    neck: { x: -1.8, y: -5, w: 3.6, h: 3 },
    head: { x: 0, y: -10, r: 6.4 },
    shadow: { y: 12, rx: 9, ry: 4 },
  },
  chibi: {
    legs: [
      { x: -4.6, y: 6, w: 4.4, h: 5 },
      { x: 0.2, y: 6, w: 4.4, h: 5 },
    ],
    shoes: [
      { x: -5.2, y: 10, w: 5.2, h: 3.4 },
      { x: 0, y: 10, w: 5.2, h: 3.4 },
    ],
    arms: [
      { x: -10.6, y: -0.5, w: 3, h: 8 },
      { x: 7.6, y: -0.5, w: 3, h: 8 },
    ],
    torso: { x: -7.6, y: -1, w: 15.2, h: 9, r: 4 },
    neck: { x: -2, y: -2.6, w: 4, h: 2 },
    head: { x: 0, y: -7.8, r: 7.9 },
    shadow: { y: 13.4, rx: 11, ry: 4.5 },
  },
  slim: {
    legs: [
      { x: -3.8, y: -1, w: 3.2, h: 13 },
      { x: 0.6, y: -1, w: 3.2, h: 13 },
    ],
    shoes: [
      { x: -4.4, y: 11.4, w: 4, h: 3 },
      { x: 0.4, y: 11.4, w: 4, h: 3 },
    ],
    arms: [
      { x: -8.2, y: -8, w: 2.4, h: 9 },
      { x: 5.8, y: -8, w: 2.4, h: 9 },
    ],
    torso: { x: -6, y: -9, w: 12, h: 9, r: 3 },
    neck: { x: -1.6, y: -11, w: 3.2, h: 2.4 },
    head: { x: 0, y: -14.4, r: 5.1 },
    shadow: { y: 14, rx: 8, ry: 3.6 },
  },
};

/** 사람 형태 아바타를 캔버스에 그린다. (px, py)는 발밑 기준점 */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  look: Look,
  options: { self?: boolean; scale?: number; sitting?: boolean } = {}
) {
  const scale = options.scale ?? 1;
  const sitting = options.sitting === true;
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(scale, scale);

  const style = look.style ?? "classic";
  if (style === "pixel") {
    drawPixelCharacter(ctx, look, options.self === true, sitting);
  } else if (style === "maple") {
    drawMapleCharacter(ctx, look, options.self === true, sitting);
  } else {
    drawRoundCharacter(ctx, look, BODY_SPECS[style] ?? BODY_SPECS.classic, options.self === true, sitting);
  }

  ctx.restore();
}

function drawRoundCharacter(
  ctx: CanvasRenderingContext2D,
  look: Look,
  spec: BodySpec,
  self: boolean,
  sitting: boolean
) {
  const outline = "rgba(15, 23, 42, 0.28)";
  const handR = spec.head.r * 0.22;

  // 그림자
  ctx.fillStyle = "rgba(15, 23, 42, 0.16)";
  ctx.beginPath();
  ctx.ellipse(
    0,
    sitting ? 10 : spec.shadow.y,
    spec.shadow.rx * (sitting ? 0.8 : 1),
    spec.shadow.ry * (sitting ? 0.8 : 1),
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  if (sitting) {
    // 앉은 자세 — 다리 대신 무릎
    ctx.fillStyle = look.bottom;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(spec.torso.x + 1, 3.5, spec.torso.w - 2, 6.5, 2.4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = shade(look.bottom, -30);
    ctx.beginPath();
    ctx.roundRect(spec.torso.x + 2.5, 8.6, spec.torso.w - 5, 3, 1.4);
    ctx.fill();
  } else {
    // 다리
    ctx.fillStyle = look.bottom;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.8;
    for (const leg of spec.legs) {
      ctx.beginPath();
      ctx.roundRect(leg.x, leg.y, leg.w, leg.h, 1.6);
      ctx.fill();
      ctx.stroke();
    }

    // 신발
    ctx.fillStyle = shade(look.bottom, -30);
    for (const shoe of spec.shoes) {
      ctx.beginPath();
      ctx.roundRect(shoe.x, shoe.y, shoe.w, shoe.h, 1.4);
      ctx.fill();
    }
  }

  ctx.save();
  if (sitting) ctx.translate(0, 4);

  // 팔
  ctx.fillStyle = look.top;
  ctx.strokeStyle = outline;
  for (const arm of spec.arms) {
    ctx.beginPath();
    ctx.roundRect(arm.x, arm.y, arm.w, arm.h, 1.3);
    ctx.fill();
    ctx.stroke();
  }

  // 손
  ctx.fillStyle = look.skin;
  for (const arm of spec.arms) {
    ctx.beginPath();
    ctx.arc(arm.x + arm.w / 2, arm.y + arm.h + 0.6, handR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 상의
  ctx.fillStyle = look.top;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.roundRect(spec.torso.x, spec.torso.y, spec.torso.w, spec.torso.h, spec.torso.r);
  ctx.fill();
  ctx.stroke();

  // 목
  ctx.fillStyle = shade(look.skin, -8);
  ctx.fillRect(spec.neck.x, spec.neck.y, spec.neck.w, spec.neck.h);

  // 머리
  ctx.fillStyle = look.skin;
  ctx.strokeStyle = outline;
  ctx.beginPath();
  ctx.arc(spec.head.x, spec.head.y, spec.head.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawHair(ctx, look, spec.head);
  drawHat(ctx, look, spec.head);
  drawFace(ctx, look, spec.head);

  ctx.restore();

  if (self) {
    const shadowY = sitting ? 10 : spec.shadow.y;
    ctx.strokeStyle = "rgba(47, 111, 237, 0.75)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(0, shadowY, spec.shadow.rx * 1.35, spec.shadow.ry * 1.25, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawHair(ctx: CanvasRenderingContext2D, look: Look, head: HeadFrame) {
  const { x, y, r } = head;
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.09, r * 1.03, Math.PI, Math.PI * 2);
  ctx.fill();

  if (look.hairStyle === 0) {
    ctx.beginPath();
    ctx.roundRect(x - r * 1.03, y - r * 0.22, r * 2.06, r * 0.41, r * 0.2);
    ctx.fill();
  } else if (look.hairStyle === 1) {
    ctx.beginPath();
    ctx.roundRect(x - r * 1.09, y - r * 0.25, r * 0.41, r * 1.48, r * 0.2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + r * 0.69, y - r * 0.25, r * 0.41, r * 1.48, r * 0.2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x + r * 1.19, y - r * 0.25, r * 0.41, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + r * 0.84, y - r * 0.41, r * 0.38, r * 0.69, r * 0.19);
    ctx.fill();
  }
}

function drawHat(ctx: CanvasRenderingContext2D, look: Look, head: HeadFrame) {
  const { x, y, r } = head;
  if (look.hat === 1) {
    ctx.fillStyle = "#1f2937";
    ctx.beginPath();
    ctx.arc(x, y - r * 0.375, r * 1.06, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x, y - r * 0.69, r * 1.48, r * 0.375, r * 0.19);
    ctx.fill();
  } else if (look.hat === 2) {
    ctx.fillStyle = "#2f6fed";
    ctx.beginPath();
    ctx.arc(x, y - r * 0.406, r * 1.09, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#dbeafe";
    ctx.beginPath();
    ctx.roundRect(x - r * 1.09, y - r * 0.56, r * 2.19, r * 0.34, r * 0.17);
    ctx.fill();
  } else if (look.hat === 3) {
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = r * 0.28;
    ctx.beginPath();
    ctx.arc(x, y - r * 0.0625, r * 1.06, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.fillStyle = "#334155";
    ctx.beginPath();
    ctx.roundRect(x - r * 1.19, y - r * 0.22, r * 0.375, r * 0.66, r * 0.19);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x + r * 0.81, y - r * 0.22, r * 0.375, r * 0.66, r * 0.19);
    ctx.fill();
  } else if (look.hat === 4) {
    ctx.fillStyle = "#f5c518";
    ctx.beginPath();
    ctx.moveTo(x - r * 0.94, y - r * 0.72);
    ctx.lineTo(x - r * 0.53, y - r * 1.34);
    ctx.lineTo(x - r * 0.19, y - r * 0.81);
    ctx.lineTo(x, y - r * 1.47);
    ctx.lineTo(x + r * 0.19, y - r * 0.81);
    ctx.lineTo(x + r * 0.53, y - r * 1.34);
    ctx.lineTo(x + r * 0.94, y - r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(120, 80, 0, 0.35)";
    ctx.lineWidth = r * 0.09;
    ctx.stroke();
  } else if (look.hat === 5) {
    ctx.fillStyle = "#5b21b6";
    ctx.beginPath();
    ctx.moveTo(x - r, y - r * 0.66);
    ctx.lineTo(x + r, y - r * 0.66);
    ctx.lineTo(x + r * 0.09, y - r * 2.09);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#7c3aed";
    ctx.fillRect(x - r * 1.09, y - r * 0.81, r * 2.19, r * 0.34);
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(x + r * 0.22, y - r * 1.375, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  } else if (look.hat === 6) {
    ctx.fillStyle = look.hair;
    for (const dx of [-0.72, 0.72]) {
      ctx.beginPath();
      ctx.moveTo(x + r * (dx - 0.34), y - r * 0.81);
      ctx.lineTo(x + r * (dx + 0.34), y - r * 0.81);
      ctx.lineTo(x + r * dx, y - r * 1.63);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "#f9a8d4";
    for (const dx of [-0.72, 0.72]) {
      ctx.beginPath();
      ctx.moveTo(x + r * (dx - 0.17), y - r * 0.87);
      ctx.lineTo(x + r * (dx + 0.17), y - r * 0.87);
      ctx.lineTo(x + r * dx, y - r * 1.34);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawFace(ctx: CanvasRenderingContext2D, look: Look, head: HeadFrame) {
  const { x, y, r } = head;
  const eyeY = y - r * 0.0625;
  const eyeDX = r * 0.375;
  const eyeR = r * 0.148;
  const mouthY = y + r * 0.41;

  ctx.fillStyle = "#1f2937";
  if (look.face === 2) {
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = r * 0.17;
    for (const dx of [-eyeDX, eyeDX]) {
      ctx.beginPath();
      ctx.arc(x + dx, eyeY + r * 0.09, r * 0.23, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  } else if (look.face === 3) {
    ctx.beginPath();
    ctx.arc(x - eyeDX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.moveTo(x + eyeDX - r * 0.19, eyeY);
    ctx.lineTo(x + eyeDX + r * 0.16, eyeY);
    ctx.stroke();
  } else if (look.face === 4) {
    ctx.beginPath();
    ctx.arc(x - eyeDX, eyeY, eyeR * 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + eyeDX, eyeY, eyeR * 1.15, 0, Math.PI * 2);
    ctx.fill();
  } else if (look.face === 5) {
    ctx.fillStyle = "#ef4444";
    for (const dx of [-eyeDX, eyeDX]) {
      const hx = x + dx - r * 0.086;
      const hy = eyeY - r * 0.04;
      ctx.beginPath();
      ctx.arc(hx - r * 0.086, hy, r * 0.112, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx + r * 0.086, hy, r * 0.112, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hx - r * 0.203, hy - r * 0.016);
      ctx.lineTo(hx + r * 0.203, hy - r * 0.016);
      ctx.lineTo(hx, hy + r * 0.172);
      ctx.closePath();
      ctx.fill();
    }
  } else if (look.face === 6) {
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(x - r * 0.875, y - r * 0.281, r * 1.75, r * 0.438, r * 0.2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(x - r * 0.75, y - r * 0.187, r * 0.5, r * 0.14);
  } else {
    ctx.beginPath();
    ctx.arc(x - eyeDX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + eyeDX, eyeY, eyeR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 입
  ctx.strokeStyle = "#9f1239";
  ctx.fillStyle = "#be123c";
  ctx.lineWidth = r * 0.156;
  if (look.face === 0) {
    ctx.beginPath();
    ctx.arc(x, mouthY, r * 0.31, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  } else if (look.face === 1) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.25, mouthY + r * 0.078);
    ctx.lineTo(x + r * 0.25, mouthY + r * 0.078);
    ctx.stroke();
  } else if (look.face === 2) {
    ctx.beginPath();
    ctx.arc(x, mouthY - r * 0.03, r * 0.375, 0, Math.PI);
    ctx.fill();
  } else if (look.face === 3) {
    ctx.beginPath();
    ctx.arc(x + r * 0.0625, mouthY, r * 0.28, Math.PI * 0.15, Math.PI * 0.8);
    ctx.stroke();
  } else if (look.face === 5) {
    ctx.beginPath();
    ctx.arc(x, mouthY + r * 0.03, r * 0.34, Math.PI * 0.1, Math.PI * 0.9);
    ctx.stroke();
  } else if (look.face === 6) {
    ctx.beginPath();
    ctx.arc(x, mouthY, r * 0.28, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, mouthY + r * 0.1, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* ── 큐트 스타일 (큰 머리 · 풍성한 헤어) ─────────── */

function drawMapleCharacter(ctx: CanvasRenderingContext2D, look: Look, self: boolean, sitting: boolean) {
  const outline = "rgba(15, 23, 42, 0.28)";
  const hair = look.hair;
  const head = { x: 0, y: -10, r: 8.6 };

  // 그림자
  ctx.fillStyle = "rgba(15, 23, 42, 0.16)";
  ctx.beginPath();
  ctx.ellipse(0, sitting ? 10 : 13, sitting ? 9 : 11, sitting ? 3.4 : 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sitting) {
    // 앉은 자세 — 다리 대신 무릎
    ctx.fillStyle = look.bottom;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.roundRect(-5.4, 3.5, 10.8, 6.5, 2.6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = shade(look.bottom, -30);
    ctx.beginPath();
    ctx.roundRect(-4, 8.6, 8, 3, 1.4);
    ctx.fill();
  } else {
    // 다리 · 신발
    ctx.fillStyle = look.bottom;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 0.8;
    for (const dx of [-3.8, 0.6]) {
      ctx.beginPath();
      ctx.roundRect(dx, 5.5, 3.2, 6, 1.6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = shade(look.bottom, -30);
    ctx.beginPath();
    ctx.roundRect(-4.4, 10.4, 4.2, 3, 1.4);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(0.2, 10.4, 4.2, 3, 1.4);
    ctx.fill();
  }

  ctx.save();
  if (sitting) ctx.translate(0, 3);

  // 뒤쪽 헤어 볼륨
  ctx.fillStyle = shade(hair, -16);
  if (look.hairStyle === 1) {
    ctx.beginPath();
    ctx.roundRect(-9, -13, 18, 21, 9);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.ellipse(0, -10.5, 10.6, 9.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 상의
  ctx.fillStyle = look.top;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.roundRect(-6.2, -3.5, 12.4, 10, 4);
  ctx.fill();
  ctx.stroke();

  // 목
  ctx.fillStyle = shade(look.skin, -8);
  ctx.fillRect(-1.8, -5.2, 3.6, 2.6);

  // 팔 · 손
  ctx.fillStyle = look.top;
  for (const dx of [-8.8, 6]) {
    ctx.beginPath();
    ctx.roundRect(dx, -1.5, 2.8, 8, 1.4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = look.skin;
  ctx.beginPath();
  ctx.arc(-7.4, 7, 1.7, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(7.4, 7, 1.7, 0, Math.PI * 2);
  ctx.fill();

  // 머리
  ctx.fillStyle = look.skin;
  ctx.strokeStyle = outline;
  ctx.beginPath();
  ctx.arc(head.x, head.y, head.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawMapleHair(ctx, look, head);
  drawHat(ctx, look, head);
  drawMapleFace(ctx, look, head);

  ctx.restore();

  if (self) {
    ctx.strokeStyle = "rgba(47, 111, 237, 0.75)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(0, sitting ? 10 : 13, 13, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawMapleHair(ctx: CanvasRenderingContext2D, look: Look, head: HeadFrame) {
  const { x, y, r } = head;
  const light = shade(look.hair, 44);

  // 돔
  ctx.fillStyle = look.hair;
  ctx.beginPath();
  ctx.arc(x, y - r * 0.08, r * 1.03, Math.PI, Math.PI * 2);
  ctx.fill();
  // 앞머리
  ctx.beginPath();
  ctx.roundRect(x - r * 1.02, y - r * 0.62, r * 2.04, r * 0.5, r * 0.24);
  ctx.fill();
  // 하이라이트
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(x - r * 0.38, y - r * 0.62, r * 0.42, r * 0.14, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = look.hair;
  if (look.hairStyle === 0) {
    // 단발 — 옆머리
    for (const dx of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(x + dx * r * 0.86 - r * 0.2, y - r * 0.3, r * 0.4, r * 1.15, r * 0.2);
      ctx.fill();
    }
  } else if (look.hairStyle === 1) {
    // 긴 머리 — 어깨 아래까지
    for (const dx of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(x + dx * r * 0.9 - r * 0.22, y - r * 0.25, r * 0.44, r * 2, r * 0.22);
      ctx.fill();
    }
  } else {
    // 포니테일
    ctx.beginPath();
    ctx.ellipse(x + r * 1.05, y - r * 0.72, r * 0.46, r * 0.8, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ef6b8f";
    ctx.beginPath();
    ctx.arc(x + r * 0.72, y - r * 0.95, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMapleFace(ctx: CanvasRenderingContext2D, look: Look, head: HeadFrame) {
  const { x, y, r } = head;
  const eyeY = y - r * 0.04;
  const eyeDX = r * 0.4;
  const eyeR = r * 0.18;
  const mouthY = y + r * 0.42;

  // 볼터치
  ctx.fillStyle = "rgba(244, 114, 182, 0.22)";
  for (const dx of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * r * 0.62, y + r * 0.28, r * 0.17, r * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const eye = (dx: number) => {
    ctx.fillStyle = "#1f2937";
    ctx.beginPath();
    ctx.ellipse(x + dx * eyeDX, eyeY, eyeR, eyeR * 1.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.beginPath();
    ctx.arc(x + dx * eyeDX - eyeR * 0.3, eyeY - eyeR * 0.45, eyeR * 0.32, 0, Math.PI * 2);
    ctx.fill();
  };

  if (look.face === 2) {
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = r * 0.15;
    for (const dx of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + dx * eyeDX, eyeY + r * 0.06, r * 0.26, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
  } else if (look.face === 3) {
    eye(-1);
    ctx.strokeStyle = "#1f2937";
    ctx.lineWidth = r * 0.15;
    ctx.beginPath();
    ctx.moveTo(x + eyeDX - r * 0.22, eyeY);
    ctx.lineTo(x + eyeDX + r * 0.18, eyeY);
    ctx.stroke();
  } else if (look.face === 5) {
    ctx.fillStyle = "#ef4444";
    for (const dx of [-1, 1]) {
      const hx = x + dx * eyeDX;
      const hy = eyeY - r * 0.04;
      ctx.beginPath();
      ctx.arc(hx - r * 0.1, hy, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hx + r * 0.1, hy, r * 0.13, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(hx - r * 0.23, hy);
      ctx.lineTo(hx + r * 0.23, hy);
      ctx.lineTo(hx, hy + r * 0.2);
      ctx.closePath();
      ctx.fill();
    }
  } else if (look.face === 6) {
    ctx.fillStyle = "#111827";
    ctx.beginPath();
    ctx.roundRect(x - r * 0.82, y - r * 0.28, r * 1.64, r * 0.44, r * 0.2);
    ctx.fill();
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(x - r * 0.7, y - r * 0.2, r * 0.5, r * 0.12);
  } else {
    eye(-1);
    eye(1);
  }

  // 입
  ctx.strokeStyle = "#be123c";
  ctx.fillStyle = "#be123c";
  ctx.lineWidth = r * 0.14;
  if (look.face === 1) {
    ctx.beginPath();
    ctx.moveTo(x - r * 0.2, mouthY);
    ctx.lineTo(x + r * 0.2, mouthY);
    ctx.stroke();
  } else if (look.face === 2 || look.face === 5) {
    ctx.beginPath();
    ctx.arc(x, mouthY - r * 0.04, r * 0.28, 0, Math.PI);
    ctx.fill();
  } else if (look.face === 4) {
    ctx.beginPath();
    ctx.arc(x, mouthY, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.arc(x, mouthY - r * 0.06, r * 0.22, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
}

/* ── 픽셀 스타일 (도트) ─────────────────────────── */

function drawPixelCharacter(ctx: CanvasRenderingContext2D, look: Look, self: boolean, sitting: boolean) {
  const outline = "rgba(15, 23, 42, 0.35)";
  const dark = shade(look.bottom, -30);

  // 그림자
  ctx.fillStyle = "rgba(15, 23, 42, 0.16)";
  ctx.beginPath();
  ctx.ellipse(0, sitting ? 10 : 13, sitting ? 8 : 10, sitting ? 3.4 : 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (sitting) {
    // 앉은 자세 — 다리 대신 무릎
    ctx.fillStyle = look.bottom;
    ctx.fillRect(-5, 5, 10, 5);
    ctx.fillStyle = dark;
    ctx.fillRect(-4, 9, 8, 2);
  } else {
    // 다리 · 신발
    ctx.fillStyle = look.bottom;
    ctx.fillRect(-4, 4, 3, 8);
    ctx.fillRect(1, 4, 3, 8);
    ctx.fillStyle = dark;
    ctx.fillRect(-5, 11, 4, 2);
    ctx.fillRect(1, 11, 4, 2);
  }

  ctx.save();
  if (sitting) ctx.translate(0, 3);

  // 팔 · 손
  ctx.fillStyle = look.top;
  ctx.fillRect(-9, 0, 3, 8);
  ctx.fillRect(6, 0, 3, 8);
  ctx.fillStyle = look.skin;
  ctx.fillRect(-9, 7, 3, 3);
  ctx.fillRect(6, 7, 3, 3);

  // 상의
  ctx.fillStyle = look.top;
  ctx.fillRect(-6, -4, 12, 8);
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1;
  ctx.strokeRect(-6.5, -4.5, 13, 9);

  // 목 · 머리
  ctx.fillStyle = shade(look.skin, -8);
  ctx.fillRect(-1, -6, 2, 2);
  ctx.fillStyle = look.skin;
  ctx.fillRect(-6, -19, 12, 13);
  ctx.strokeStyle = outline;
  ctx.strokeRect(-6.5, -19.5, 13, 14);

  // 머리카락
  ctx.fillStyle = look.hair;
  ctx.fillRect(-6, -19, 12, 5);
  if (look.hairStyle === 0) {
    ctx.fillRect(-6, -15, 12, 1);
  } else if (look.hairStyle === 1) {
    ctx.fillRect(-7, -17, 2, 8);
    ctx.fillRect(5, -17, 2, 8);
  } else {
    ctx.fillRect(6, -17, 3, 6);
  }

  drawPixelHat(ctx, look);
  drawPixelFace(ctx, look);

  ctx.restore();

  if (self) {
    ctx.strokeStyle = "rgba(47, 111, 237, 0.75)";
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(0, sitting ? 10 : 13, 13, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawPixelHat(ctx: CanvasRenderingContext2D, look: Look) {
  if (look.hat === 1) {
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(-6, -21, 12, 3);
    ctx.fillRect(1, -19, 8, 2);
  } else if (look.hat === 2) {
    ctx.fillStyle = "#2f6fed";
    ctx.fillRect(-7, -21, 14, 4);
    ctx.fillStyle = "#dbeafe";
    ctx.fillRect(-7, -18, 14, 1);
  } else if (look.hat === 3) {
    ctx.fillStyle = "#334155";
    ctx.fillRect(-6, -21, 12, 1);
    ctx.fillRect(-7, -16, 2, 4);
    ctx.fillRect(5, -16, 2, 4);
  } else if (look.hat === 4) {
    ctx.fillStyle = "#f5c518";
    ctx.fillRect(-5, -24, 2, 4);
    ctx.fillRect(-1, -25, 2, 5);
    ctx.fillRect(3, -24, 2, 4);
    ctx.fillRect(-5, -21, 10, 1);
  } else if (look.hat === 5) {
    ctx.fillStyle = "#5b21b6";
    ctx.fillRect(-4, -26, 8, 2);
    ctx.fillRect(-3, -24, 6, 2);
    ctx.fillRect(-2, -22, 4, 2);
    ctx.fillStyle = "#7c3aed";
    ctx.fillRect(-6, -20, 12, 1);
    ctx.fillStyle = "#fde68a";
    ctx.fillRect(1, -25, 1, 1);
  } else if (look.hat === 6) {
    ctx.fillStyle = look.hair;
    ctx.fillRect(-5, -23, 2, 3);
    ctx.fillRect(3, -23, 2, 3);
    ctx.fillStyle = "#f9a8d4";
    ctx.fillRect(-5, -22, 1, 1);
    ctx.fillRect(4, -22, 1, 1);
  }
}

function drawPixelFace(ctx: CanvasRenderingContext2D, look: Look) {
  ctx.fillStyle = "#1f2937";
  if (look.face === 3) {
    ctx.fillRect(-4, -13, 2, 2);
    ctx.fillRect(2, -12, 2, 1);
  } else if (look.face === 6) {
    ctx.fillRect(-5, -13, 10, 3);
    ctx.fillStyle = "rgba(255,255,255,0.3)";
    ctx.fillRect(-4, -13, 3, 1);
  } else if (look.face === 5) {
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(-5, -13, 2, 2);
    ctx.fillRect(3, -13, 2, 2);
  } else {
    const size = look.face === 4 ? 3 : 2;
    ctx.fillRect(-4, -13, size, size);
    ctx.fillRect(2, -13, size, size);
  }

  ctx.fillStyle = "#be123c";
  if (look.face === 1) {
    ctx.fillRect(-2, -9, 4, 1);
  } else if (look.face === 2 || look.face === 5) {
    ctx.fillRect(-2, -9, 4, 2);
  } else if (look.face === 4) {
    ctx.fillRect(-1, -9, 2, 2);
  } else {
    ctx.fillRect(-1, -9, 2, 1);
  }
}
