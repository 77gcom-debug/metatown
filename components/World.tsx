"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TILE, findPath, walkable } from "@/lib/world";
import {
  ELEVATOR_FLOORS,
  FLOOR_ORDER,
  gameSpot,
  getFloor,
  triggerNear,
  type FloorId,
  type Trigger,
} from "@/lib/building";
import { drawFloorScene, drawConferenceChairs } from "@/lib/floorDraw";
import { getTheme, type Theme } from "@/lib/themes";
import { GAMES, multiSpot, readBest, type GameId } from "@/lib/games";
import { isOwner, getDeviceId, updateServer, type ServerInfo } from "@/lib/servers";
import ThemePicker from "./ThemePicker";
import GameHub from "./games/GameHub";
import MafiaGame from "./MafiaGame";
import NicknameLogin from "./NicknameLogin";
import { consumeKakaoRedirect, loginAsGuest, readKakaoUser, type KakaoUser } from "@/lib/auth";
import { connectWorldNet, type InviteNotice, type NetPlayerState, type NetStatus, type WorldNet } from "@/lib/realtime";
import {
  cloudAddGuest,
  cloudAddMailNote,
  cloudDeleteMailNote,
  cloudDeskNotes,
  cloudGetNotice,
  cloudListGuestbook,
  cloudListMailNotes,
  cloudSaveDeskNote,
  cloudSaveNotice,
  cloudUpsertMember,
} from "@/lib/cloud";
import { assignSeats, seatLabel, todayKey, type SeatMember } from "@/lib/seats";
import { tableSeats, conferenceSeats, type SeatSpot } from "@/lib/seating";

// 앉을 수 있는 좌석 — 테이블 중심과 직책(회의실)을 함께 담는다.
type TableSeat = SeatSpot & { tableX: number; tableY: number; title?: string };
// 회의실 직책 — 왼쪽 끝, 오른쪽 끝, 상단 가운데 순서
const MEETING_TITLES = ["전무", "대표", "이사"];

import {
  BOTTOM_COLORS,
  CHARACTER_STYLES,
  DEFAULT_LOOK,
  FACE_ITEMS,
  HAIR_COLORS,
  HAIR_STYLES,
  HAT_ITEMS,
  SKIN_TONES,
  TOP_COLORS,
  drawCharacter,
  isPremiumTop,
  normalizeLook,
  type CharacterStyle,
  type Look,
} from "@/lib/look";

type Profile = { name: string; look: Look; position: string };
type GuestEntry = { id: string; name: string; text: string; at: number; authorId?: string };
type DeskNote = { text: string; date: string };
type NoticeContent = { title: string; body: string; updatedAt: number };
type MailNote = { id: string; from: string; text: string; at: number };
type Bot = {
  id: string;
  name: string;
  look: Look;
  x: number;
  y: number;
  dx: number;
  dy: number;
  turnAt: number;
  bubble: string;
  bubbleUntil: number;
};

const PROFILE_KEY = "metatown:profile";
const MAILBOX_KEY = "metatown:mailbox:v1";
// 사원증 직책 — 임원실 쪽지함은 같은 직책만 열람할 수 있다.
const POSITIONS = ["인턴", "사원", "대리", "과장", "차장", "부장", "이사", "전무", "대표"];
const GUESTBOOK_KEY = "metatown:guestbook:v1";
const DESK_NOTE_KEY = "metatown:desk-notes:v1";
const NOTICE_KEY = "metatown:notices:v1";
const DEFAULT_NOTICE: NoticeContent = {
  title: "메타타운 1F 공지",
  body: "이 공지는 서버장이 직접 수정할 수 있습니다.\n\n· 이달의 우수사원 시상: 매월 마지막 주 금요일\n· 시상 내용과 일정을 이곳에 적어 주세요.",
  updatedAt: 0,
};
const SPEED = 4.4;
const BOT_SPEED = 1.3;

/** Presence 키 — 탭마다 고유해야 같은 브라우저의 두 탭도 서로 보인다. (사용자 정보 로딩과 무관하게 고정) */
function tabNetKey(): string {
  if (typeof window === "undefined") return "tab-server";
  try {
    let tab = sessionStorage.getItem("metatown:tab");
    if (!tab) {
      tab = Math.random().toString(36).slice(2, 10);
      sessionStorage.setItem("metatown:tab", tab);
    }
    return `tab-${tab}`;
  } catch {
    return `tab-${Math.random().toString(36).slice(2, 10)}`;
  }
}

/** 계단·엘리베이터를 한눈에 찾을 수 있게 바닥에 발광 포탈과 이름표를 그린다. */
function drawFloorPortal(context: CanvasRenderingContext2D, trigger: Trigger, now: number) {
  if (trigger.type !== "elevator" && trigger.type !== "stairs") return;
  const r = trigger.rect;
  const x = r.x * TILE;
  const y = r.y * TILE;
  const w = r.w * TILE;
  const h = r.h * TILE;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const pulse = 0.5 + 0.5 * Math.sin(now / 380);
  const accent = trigger.type === "elevator" ? "#38bdf8" : "#fbbf24";
  const down = trigger.type === "stairs" && trigger.dir === "down";
  const icon = trigger.type === "elevator" ? "🛗" : down ? "⬇️" : "⬆️";
  const label = trigger.type === "elevator" ? "엘리베이터" : down ? "계단 내려가기" : "계단 올라가기";

  context.save();
  // 바닥 발광
  context.globalAlpha = 0.26 + pulse * 0.24;
  context.fillStyle = accent;
  context.beginPath();
  context.roundRect(x - 2, y - 2, w + 4, h + 4, 10);
  context.fill();
  // 테두리
  context.globalAlpha = 0.7 + pulse * 0.3;
  context.strokeStyle = accent;
  context.lineWidth = 2.5;
  context.beginPath();
  context.roundRect(x - 2, y - 2, w + 4, h + 4, 10);
  context.stroke();
  // 아이콘
  context.globalAlpha = 1;
  context.font = "16px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(icon, cx, cy);
  // 이름표 (내려가는 계단은 아래쪽에 붙여 겹침 방지)
  context.font = "800 10px system-ui, sans-serif";
  const textWidth = context.measureText(label).width;
  const labelY = down ? y + h + 6 : y - 24;
  context.fillStyle = "rgba(15,23,42,0.85)";
  context.beginPath();
  context.roundRect(cx - textWidth / 2 - 7, labelY, textWidth + 14, 16, 8);
  context.fill();
  context.fillStyle = "#ffffff";
  context.fillText(label, cx, labelY + 8);
  context.restore();
}

function rgba(hex: string, alpha: number) {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const num = parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

// C 키 손흔들기 효과음 — Web Audio로 짧은 두 번의 '띵' 소리를 만든다.
let waveAudio: AudioContext | null = null;
function playWaveSound() {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    waveAudio ??= new Ctor();
    const ctx = waveAudio;
    if (ctx.state === "suspended") void ctx.resume();
    const start = ctx.currentTime;
    for (let i = 0; i < 2; i += 1) {
      const at = start + i * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(i === 0 ? 880 : 1180, at);
      osc.frequency.exponentialRampToValueAtTime(i === 0 ? 1180 : 1560, at + 0.1);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.16, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.24);
    }
  } catch {
    /* 소리 재생 실패는 무시 */
  }
}

// NPC는 두지 않는다 — 월드에는 실제 접속자만 존재한다.
function createBots(): Bot[] {
  return [];
}

export default function World({ server }: { server: ServerInfo }) {
  const [floorId, setFloorId] = useState<FloorId>("city");
  const floor = useMemo(() => getFloor(floorId), [floorId]);
  const [themeId, setThemeId] = useState(server.themeId);
  const [serverName, setServerName] = useState(server.name);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [gameStart, setGameStart] = useState<GameId | null>(null);
  const [settingsName, setSettingsName] = useState(server.name);
  const [settingsTheme, setSettingsTheme] = useState(server.themeId);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [kakaoUser, setKakaoUser] = useState<KakaoUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [netOnline, setNetOnline] = useState(false);
  const [netStatus, setNetStatus] = useState("");
  const [members, setMembers] = useState<{ id: string; name: string }[]>([]);
  const [netCount, setNetCount] = useState(0);
  // 탭 고유 id — 초대·대전에서 나를 구분한다. (연결 채널과 같은 값)
  const myNetId = useMemo(() => tabNetKey(), []);
  const myName = profile?.name ?? kakaoUser?.nickname ?? "게스트";
  // 전체 공지 초대 — 방장을 포함한 참가자 목록과 함께 보관한다.
  const [invites, setInvites] = useState<(InviteNotice & { joined: string[] })[]>([]);
  const invitesMapRef = useRef<Map<string, InviteNotice & { joined: string[] }>>(new Map());
  const hostRoomRef = useRef<string | null>(null);
  // 대전 진행 중인 방 — 같은 방 참가자 점수를 공유한다.
  const [duelRoom, setDuelRoom] = useState<string | null>(null);
  const duelRoomRef = useRef<string | null>(null);
  const [duelOpponents, setDuelOpponents] = useState<Record<string, { name: string; score: number; done: boolean }>>({});
  // 마피아 초대 — 버튼을 누르면 참여 여부를 먼저 묻는다.
  const [joinPrompt, setJoinPrompt] = useState<(InviteNotice & { joined: string[] }) | null>(null);
  const [mafiaAutoJoin, setMafiaAutoJoin] = useState(false);
  // 이름에 '나무'가 들어온 사람이 있으면 공원 가운데 나무만 숨긴다.
  const hideBossTree = useMemo(() => {
    const names = [profile?.name ?? "", ...members.map((member) => member.name)];
    return names.some((name) => name.includes("나무"));
  }, [profile?.name, members]);
  const renderFloor = useMemo(() => {
    if (!hideBossTree) return floor;
    return {
      ...floor,
      furniture: floor.furniture.filter(
        (item) =>
          !(item.type === "tree" && item.x === 11.6 && item.y === 18.2) &&
          !(item.type === "label" && item.text === "🌳 나무 부장")
      ),
    };
  }, [floor, hideBossTree]);
  // 렌더 루프는 재시작 없이 최신 바닥(나무 숨김 반영)을 참조한다.
  const renderFloorRef = useRef(renderFloor);
  renderFloorRef.current = renderFloor;
  const [setupOpen, setSetupOpen] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftLook, setDraftLook] = useState<Look>(DEFAULT_LOOK);
  const [draftPosition, setDraftPosition] = useState("사원");
  const [mailboxOpen, setMailboxOpen] = useState<{ room: FloorId; owner: string } | null>(null);
  const [mailboxNotes, setMailboxNotes] = useState<MailNote[]>([]);
  const mailboxNotesRef = useRef<MailNote[]>([]);
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [mafiaMounted, setMafiaMounted] = useState(false);
  const [mafiaMinimized, setMafiaMinimized] = useState(false);
  const [mafiaRunning, setMafiaRunning] = useState(false);
  const mafiaRunningRef = useRef(false);
  const mafiaIdsRef = useRef<Set<string>>(new Set());
  // 옥상 풋살 — 포탈로 입장하고, 코트에 2명 이상 모이면 경기가 활성화된다.
  //  · 공을 사이에 두고 상대 팀 두 명이 경합하면 둘 다 잠시 기절한다.
  //  · 골라인/터치라인 밖으로 나가면 코너킥·골킥·스로인으로 재개한다.
  const ballRef = useRef({ x: 11.5, y: 10, vx: 0, vy: 0 });
  const ballLastTouchRef = useRef<{ id: string; at: number; team: "A" | "B" } | null>(null);
  const ballCooldownRef = useRef<Map<string, number>>(new Map());
  const botStunRef = useRef<Map<string, number>>(new Map());
  const selfStunRef = useRef(0);
  const botTeamRef = useRef<Map<string, "A" | "B">>(new Map());
  const futsalRef = useRef({
    created: false,
    on: false,
    scoreA: 0,
    scoreB: 0,
    lastTeam: null as "A" | "B" | null,
    lastContestAt: 0,
    restart: null as null | { kind: "corner" | "goalkick" | "throwin"; team: "A" | "B"; x: number; y: number; at: number },
  });
  const [elevatorOpen, setElevatorOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [boardOpen, setBoardOpen] = useState(false);
  const [guestbook, setGuestbook] = useState<GuestEntry[]>([]);
  const [deskNotes, setDeskNotes] = useState<Record<string, DeskNote>>({});
  const [deskOpen, setDeskOpen] = useState(false);
  const [notice, setNotice] = useState<NoticeContent>(DEFAULT_NOTICE);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const [dayKey, setDayKey] = useState(() => todayKey());
  const [hint, setHint] = useState("WASD / 방향키로 이동 · 입구에 닿으면 준비창이 열립니다");
  const [toast, setToast] = useState("");

  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const owner = isOwner(server);

  const seatMembers = useMemo<SeatMember[]>(() => {
    const list: SeatMember[] = [];
    if (kakaoUser) list.push({ id: kakaoUser.id, name: kakaoUser.nickname });
    for (const member of members) {
      if (member.id === kakaoUser?.id) continue;
      list.push({ id: member.id, name: member.name });
    }
    return list;
  }, [kakaoUser, members]);

  const seatCount = seatMembers.length + 5;
  // 회의실 좌석은 현재 접속 인원 + 3 으로 항상 맞춘다.
  const meetingSeatCount = seatMembers.length + 3;
  const activeDesks = useMemo(() => floor.world.desks.slice(0, seatCount), [floor, seatCount]);
  const world = useMemo(
    () => (floor.id === "office" ? { ...floor.world, desks: activeDesks } : floor.world),
    [floor, activeDesks]
  );

  // 회의실 긴 테이블 — 의자 수는 접속 인원+3(meetingSeatCount)로 동적 배치한다.
  const meetingTable = useMemo(
    () => floor.furniture.find((f) => f.type === "conferenceTable") ?? null,
    [floor]
  );
  const meetingSeats = useMemo(
    () => (meetingTable ? conferenceSeats(meetingTable.rect, meetingSeatCount, MEETING_TITLES) : []),
    [meetingTable, meetingSeatCount]
  );

  // 테이블 4인석 + 회의실 좌석 중 실제로 걸어가 앉을 수 있는 자리만 추린다.
  const seatSpots = useMemo(() => {
    const withDesks = world.desks.length > 0;
    const list: TableSeat[] = [];
    for (const item of floor.furniture) {
      if (item.type !== "table") continue;
      const tableX = item.rect.x + item.rect.w / 2;
      const tableY = item.rect.y + item.rect.h / 2;
      for (const spot of tableSeats(item.rect)) {
        if (!walkable(world, spot.x, spot.y, withDesks)) continue;
        list.push({ ...spot, tableX, tableY });
      }
    }
    if (meetingTable) {
      const tableX = meetingTable.rect.x + meetingTable.rect.w / 2;
      const tableY = meetingTable.rect.y + meetingTable.rect.h / 2;
      for (const spot of meetingSeats) {
        if (!walkable(world, spot.x, spot.y, withDesks)) continue;
        list.push({ ...spot, tableX, tableY });
      }
    }
    return list;
  }, [floor, world, meetingTable, meetingSeats]);

  const seatNear = useCallback(
    (x: number, y: number) => {
      let best: TableSeat | null = null;
      let bestDist = 1.2;
      for (const spot of seatSpots) {
        const dist = Math.hypot(spot.x - x, spot.y - y);
        if (dist < bestDist) {
          bestDist = dist;
          best = spot;
        }
      }
      return best;
    },
    [seatSpots]
  );

  const seatMap = useMemo(
    () => assignSeats(activeDesks.length, seatMembers, dayKey),
    [activeDesks.length, seatMembers, dayKey]
  );

  const seatOwners = useMemo(() => {
    const owners: ({ name: string; self: boolean } | null)[] = Array.from(
      { length: activeDesks.length },
      () => null
    );
    for (const member of seatMembers) {
      const index = seatMap.get(member.id);
      if (index !== undefined && index < owners.length) {
        owners[index] = { name: member.name, self: member.id === kakaoUser?.id };
      }
    }
    return owners;
  }, [activeDesks.length, seatMap, seatMembers, kakaoUser]);

  const selfSeatIndex = kakaoUser ? seatMap.get(kakaoUser.id) ?? -1 : -1;

  const selfDeskNear = useCallback(
    (x: number, y: number) => {
      if (floor.id !== "office" || selfSeatIndex < 0) return false;
      const desk = activeDesks[selfSeatIndex];
      if (!desk) return false;
      return Math.hypot(x - (desk.x + 0.5), y - (desk.y + 0.5)) < 1.2;
    },
    [floor, activeDesks, selfSeatIndex]
  );

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef({ x: floor.spawn.x, y: floor.spawn.y });
  const keysRef = useRef<Set<string>>(new Set());
  const pathRef = useRef<{ x: number; y: number }[]>([]);
  const profileRef = useRef<Profile | null>(null);
  const camRef = useRef({ x: 0, y: 0 });
  const zoomRef = useRef(1);
  const viewRef = useRef({ w: 1200, h: 800 });
  const joystickRef = useRef({ x: 0, y: 0 });
  const dialogOpenRef = useRef(false);
  const lastHintRef = useRef("");
  const nearTriggerRef = useRef(-1);
  const floorLockRef = useRef(0);
  const seatedRef = useRef<TableSeat | null>(null);
  const seatToastRef = useRef("");
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const botsRef = useRef<Bot[] | null>(null);
  if (!botsRef.current) botsRef.current = createBots();
  // 실시간 접속 — 다른 사람 캐릭터(원격)와 채널 연결 상태를 보관한다.
  const netRef = useRef<WorldNet | null>(null);
  const remoteRef = useRef<
    Map<string, { state: NetPlayerState; x: number; y: number; bubbleUntil: number; waveUntil: number }>
  >(new Map());
  const lastNetTrackRef = useRef(0);
  // 창을 벗어난 상태 — busy(다른일 하는중) / away(30초 이상 자리비움)
  const awayRef = useRef<{ status: NetStatus } | null>(null);
  const awayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // C 키 손흔들기 종료 시각
  const waveUntilRef = useRef(0);
  const floorIdRef = useRef<FloorId>("city");
  useEffect(() => {
    floorIdRef.current = floorId;
  }, [floorId]);

  const sendPresence = useCallback((status: NetStatus) => {
    const net = netRef.current;
    const me = profileRef.current;
    if (!net || !me) return;
    const p = playerRef.current;
    net.update({
      name: me.name,
      floorId: floorIdRef.current,
      x: p.x,
      y: p.y,
      look: me.look,
      status,
    });
  }, []);

  // 마피아 참가 후보 = 나 + 원래 맵의 실제 봇 캐릭터들 (참가 시 같은 맵 캐릭터에 표시/정지 적용)
  const mafiaRoster = useMemo(
    () => [
      { id: "self", name: profile?.name ?? "사원" },
      ...(botsRef.current ?? []).map((bot) => ({ id: bot.id, name: bot.name })),
    ],
    [profile]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(""), 2200);
  }, []);

  const sitDown = useCallback(
    (spot: TableSeat) => {
      playerRef.current = { x: spot.x, y: spot.y };
      pathRef.current = [];
      joystickRef.current = { x: 0, y: 0 };
      keysRef.current.clear();
      seatedRef.current = spot;
      showToast(spot.title ? `${spot.title} 자리에 앉았습니다 · E 키로 일어나기` : "테이블에 앉았습니다 · E 키로 일어나기");
    },
    [showToast]
  );

  const standUp = useCallback(() => {
    const spot = seatedRef.current;
    if (!spot) return;
    seatedRef.current = null;
    // 의자에서 테이블 반대쪽으로 살짝 물러나 일어선다.
    const dx = spot.x - spot.tableX;
    const dy = spot.y - spot.tableY;
    const len = Math.hypot(dx, dy) || 1;
    const out = { x: spot.x + (dx / len) * 0.5, y: spot.y + (dy / len) * 0.5 };
    const withDesks = world.desks.length > 0;
    playerRef.current = walkable(world, out.x, out.y, withDesks) ? out : { x: spot.x, y: spot.y };
    pathRef.current = [];
  }, [world]);

  const enterFloor = useCallback(
    (target: FloorId, arrival: "elevator" | "stairs" | "enter" | "spawn", at?: { x: number; y: number }) => {
      const next = getFloor(target);
      const dest = at ?? (arrival === "spawn" ? next.spawn : next.arrivals[arrival]);
      playerRef.current = { x: dest.x, y: dest.y };
      pathRef.current = [];
      seatedRef.current = null;
      joystickRef.current = { x: 0, y: 0 };
      keysRef.current.clear();
      nearTriggerRef.current = -1;
      // 층 이동 직후에는 트리거가 연속으로 발동하지 않도록 잠깐 잠근다
      floorLockRef.current = performance.now() + 600;
      const view = viewRef.current;
      const worldW = next.world.w * TILE;
      const worldH = next.world.h * TILE;
      camRef.current = {
        x: worldW <= view.w ? (worldW - view.w) / 2 : clamp(dest.x * TILE + TILE / 2 - view.w / 2, 0, worldW - view.w),
        y: worldH <= view.h ? (worldH - view.h) / 2 : clamp(dest.y * TILE + TILE / 2 - view.h / 2, 0, worldH - view.h),
      };
      setFloorId(target);
      setElevatorOpen(false);
      setInfoOpen(false);
      setActiveGame(null);
      lastHintRef.current = "";
      showToast(`${next.label} ${next.name} 도착`);
    },
    [showToast]
  );

  const upsertInvite = useCallback((invite: InviteNotice & { joined: string[] }) => {
    invitesMapRef.current.set(invite.roomId, invite);
    setInvites(Array.from(invitesMapRef.current.values()));
  }, []);

  const removeInvite = useCallback((roomId: string) => {
    if (!invitesMapRef.current.delete(roomId)) return;
    setInvites(Array.from(invitesMapRef.current.values()));
  }, []);

  // 2인 이상 게임 시작 — 전체 공지로 참가자를 모집한다.
  const sendGameInvite = useCallback(
    (id: string) => {
      const spot = multiSpot(id);
      const net = netRef.current;
      if (!spot || !net) return;
      // 이전 모집이 열려 있으면 먼저 닫는다.
      if (hostRoomRef.current) {
        net.cancelInvite(hostRoomRef.current, "closed");
        removeInvite(hostRoomRef.current);
        hostRoomRef.current = null;
      }
      const roomId = `${spot.id}-${myNetId}-${Date.now().toString(36)}`;
      const invite: InviteNotice = {
        roomId,
        gameId: spot.id,
        hostId: myNetId,
        hostName: myName,
        capacity: spot.capacity,
        floorId: spot.floorId,
        x: spot.x,
        y: spot.y,
        expiresAt: Date.now() + 45000,
      };
      hostRoomRef.current = roomId;
      upsertInvite({ ...invite, joined: [myNetId] });
      net.sendInvite(invite);
      duelRoomRef.current = roomId;
      setDuelRoom(roomId);
      setDuelOpponents({});
      showToast(`📢 전체 공지 — ${spot.name} 참가자 모집 (${spot.capacity}명)`);
    },
    [myName, myNetId, removeInvite, showToast, upsertInvite]
  );

  // 전체 공지의 '참가'를 누르면 경기 장소로 순간이동하고 게임을 연다.
  const joinInvite = useCallback(
    (roomId: string) => {
      const room = invitesMapRef.current.get(roomId);
      if (!room) {
        showToast("초대가 이미 마감되었습니다");
        return;
      }
      const spot = multiSpot(room.gameId);
      if (!spot) {
        removeInvite(roomId);
        return;
      }
      // 이미 정원이 찼으면 참가를 취소한다.
      if (room.joined.length >= room.capacity) {
        removeInvite(roomId);
        showToast("정원이 다 찼습니다 — 참가가 취소되었습니다");
        return;
      }
      netRef.current?.sendJoin(roomId, myName);
      removeInvite(roomId);
      enterFloor(spot.floorId as FloorId, "spawn", { x: spot.x, y: spot.y });
      if (spot.id === "futsal") {
        const fs = futsalRef.current;
        fs.created = true;
        fs.restart = null;
        ballRef.current = { x: 11.5, y: 10, vx: 0, vy: 0 };
        ballLastTouchRef.current = null;
      }
      duelRoomRef.current = roomId;
      setDuelRoom(roomId);
      setDuelOpponents({});
      if (spot.id === "mafia") {
        // 초대를 수락하면 로비에서 바로 '참가함' 상태가 된다.
        setMafiaAutoJoin(true);
        setMafiaMounted(true);
        setMafiaMinimized(false);
      } else if (spot.id === "futsal") {
        // 풋살은 옥상 코트에서 바로 뛰는 경기 — 모달을 열지 않는다.
        showToast("⚽ 옥상 풋살 코트로 순간이동했습니다");
        return;
      } else {
        setGameStart(spot.id as GameId);
        setGameOpen(true);
      }
      showToast(`📢 ${spot.name} 참가 — ${spot.floorId === "roof" ? "옥상" : spot.floorId === "lobby" ? "1F 로비" : "4F 게임존"}으로 순간이동했습니다`);
    },
    [enterFloor, myName, removeInvite, showToast]
  );

  // 게임/마피아 창을 닫으면 내가 연 모집도 함께 닫는다.
  const closeGames = useCallback(() => {
    setGameOpen(false);
    setGameStart(null);
    duelRoomRef.current = null;
    setDuelRoom(null);
    setDuelOpponents({});
    if (hostRoomRef.current) {
      netRef.current?.cancelInvite(hostRoomRef.current, "closed");
      removeInvite(hostRoomRef.current);
      hostRoomRef.current = null;
    }
  }, [removeInvite]);

  const handleTrigger = useCallback(
    (trigger: Trigger) => {
      if (trigger.type === "game") setActiveGame(trigger.game);
      else if (trigger.type === "elevator") setElevatorOpen(true);
      else if (trigger.type === "stairs") {
        const index = FLOOR_ORDER.indexOf(floorId);
        const dir = trigger.dir ?? "up";
        const nextIndex = index + (dir === "up" ? 1 : -1);
        if (index < 0 || nextIndex < 0) showToast("여기가 가장 아래층입니다");
        else if (nextIndex >= FLOOR_ORDER.length) showToast("여기가 가장 위층입니다");
        else enterFloor(FLOOR_ORDER[nextIndex], "stairs");
      }
      else if (trigger.type === "info") setInfoOpen(true);
      else if (trigger.type === "board") setBoardOpen(true);
      else if (trigger.type === "notice") setNoticeOpen(true);
      else if (trigger.type === "portal") {
        // 경기 중에는 난입을 막는다 — 밖에서 구경만 가능하다.
        if (futsalRef.current.on) {
          showToast("⚽ 경기 중에는 난입할 수 없습니다 — 밖에서 구경만 하세요");
          return;
        }
        // 풋살 포탈 — 코트 한가운데로 입장시키고 경기장을 생성(공 소환)한다.
        playerRef.current = { x: trigger.at.x, y: trigger.at.y };
        pathRef.current = [];
        seatedRef.current = null;
        keysRef.current.clear();
        floorLockRef.current = performance.now() + 500;
        const fs = futsalRef.current;
        fs.created = true;
        fs.restart = null;
        ballRef.current = { x: 11.5, y: 10, vx: 0, vy: 0 };
        ballLastTouchRef.current = null;
        showToast(`${trigger.label ?? "포탈"} 입장 — 코트에 2명 이상 모이면 경기가 시작됩니다`);
        // 옥상 풋살도 전체 공지로 참가자를 모집한다.
        sendGameInvite("futsal");
      }
      else if (trigger.type === "mailbox") {
        let notes: MailNote[] = [];
        try {
          const raw = localStorage.getItem(`${MAILBOX_KEY}:${trigger.room}`);
          const parsed = raw ? (JSON.parse(raw) as MailNote[]) : [];
          if (Array.isArray(parsed)) notes = parsed.filter((note) => note && typeof note.text === "string");
        } catch {
          /* 저장된 쪽지가 없으면 빈 쪽지함 */
        }
        setMailboxNotes(notes);
        setMailboxOpen({ room: trigger.room, owner: trigger.owner });
      }
      else enterFloor(trigger.target, "enter", trigger.at);
    },
    [enterFloor, floorId, sendGameInvite, showToast]
  );

  const hintForTrigger = (trigger: Trigger) => {
    if (trigger.type === "mailbox") return `📮 ${trigger.owner} 쪽지함 — E 키로 열기`;
    if (trigger.type === "game") {
      const spot = gameSpot(trigger.game);
      return `${spot.emoji} ${spot.name} — E 키로 준비창`;
    }
    if (trigger.type === "elevator") return "🛗 엘리베이터 — E 키로 층 선택";
    if (trigger.type === "stairs") return trigger.dir === "down" ? "⬇️ 계단 — 내려가기" : "⬆️ 계단 — 올라가기";
    if (trigger.type === "info") return "ℹ️ 안내데스크 — E 키로 안내";
    if (trigger.type === "board") return "📋 게시판 — E 키로 방명록·순위 보기";
    if (trigger.type === "notice") return "📢 공지사항 — E 키로 공지 보기";
    if (trigger.type === "portal")
      return futsalRef.current.on
        ? `⚽ 경기 중 — ${trigger.label ?? "포탈"} 난입 금지 · 밖에서 구경만`
        : `${trigger.label ?? "🌀 포탈"} — E 키로 입장`;
    return trigger.type === "enter" ? "🚪 건물 입구 — E 키로 입장" : "🚪 출구 — E 키로 나가기";
  };

  // 게시판 데이터 로드 — Supabase 우선, 없으면 이 기기 저장값으로 대체
  useEffect(() => {
    let alive = true;

    const readLocalGuestbook = (): GuestEntry[] => {
      try {
        const raw = localStorage.getItem(GUESTBOOK_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(
          (item): item is GuestEntry =>
            Boolean(item) && typeof item.name === "string" && typeof item.text === "string"
        );
      } catch {
        return [];
      }
    };

    void (async () => {
      const remoteGuests = await cloudListGuestbook();
      if (alive) setGuestbook(remoteGuests ?? readLocalGuestbook());
    })();

    return () => {
      alive = false;
    };
  }, []);

  const addGuestEntry = useCallback(
    (text: string) => {
      const trimmed = text.trim().slice(0, 80);
      if (!trimmed) return;
      const me = profileRef.current;
      const entry: GuestEntry = {
        id: `gb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: me?.name ?? "사원",
        text: trimmed,
        at: Date.now(),
        authorId: kakaoUser?.id,
      };
      setGuestbook((prev) => {
        const next = [entry, ...prev].slice(0, 30);
        try {
          localStorage.setItem(GUESTBOOK_KEY, JSON.stringify(next));
        } catch {
          /* 저장 실패 무시 */
        }
        return next;
      });
      void cloudAddGuest(entry);
    },
    [kakaoUser]
  );

  // 자리 한줄 메모 로드 + 날짜 변경 감지(매일 자리 재배정)
  useEffect(() => {
    let alive = true;
    void cloudDeskNotes().then((remote) => {
      if (remote) {
        if (alive) setDeskNotes(remote);
        return;
      }
      try {
        const raw = localStorage.getItem(DESK_NOTE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (alive && parsed && typeof parsed === "object") setDeskNotes(parsed as Record<string, DeskNote>);
      } catch {
        /* 저장된 메모 없음 */
      }
    });
    const timer = setInterval(() => {
      const next = todayKey();
      setDayKey((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  const saveDeskNote = useCallback(
    (text: string) => {
      if (!kakaoUser) return;
      const trimmed = text.trim().slice(0, 50);
      setDeskNotes((prev) => {
        const next = { ...prev, [kakaoUser.id]: { text: trimmed, date: dayKey } };
        try {
          localStorage.setItem(DESK_NOTE_KEY, JSON.stringify(next));
        } catch {
          /* 저장 실패 무시 */
        }
        return next;
      });
      void cloudSaveDeskNote(kakaoUser.id, kakaoUser.nickname, trimmed, dayKey);
      setDeskOpen(false);
      showToast(trimmed ? `${seatLabel(selfSeatIndex)} 자리에 한줄을 남겼습니다` : "한줄을 지웠습니다");
    },
    [kakaoUser, dayKey, selfSeatIndex, showToast]
  );

  // 오피스 층에 도착하면 오늘의 자리를 알려준다
  useEffect(() => {
    if (floor.id !== "office" || selfSeatIndex < 0) return;
    const key = `${dayKey}:${selfSeatIndex}`;
    if (seatToastRef.current === key) return;
    seatToastRef.current = key;
    showToast(`오늘의 내 자리 · ${seatLabel(selfSeatIndex)}`);
  }, [floor.id, selfSeatIndex, dayKey, showToast]);

  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  useEffect(() => {
    const mafiaLock = (mafiaMounted && !mafiaMinimized) || mafiaRunning;
    dialogOpenRef.current =
      Boolean(activeGame) ||
      mafiaLock ||
      setupOpen ||
      settingsOpen ||
      gameOpen ||
      elevatorOpen ||
      infoOpen ||
      boardOpen ||
      deskOpen ||
      noticeOpen ||
      Boolean(mailboxOpen);
  }, [activeGame, mafiaMounted, mafiaMinimized, mafiaRunning, setupOpen, settingsOpen, gameOpen, elevatorOpen, infoOpen, boardOpen, deskOpen, noticeOpen, mailboxOpen]);

  useEffect(() => {
    const { user } = consumeKakaoRedirect();
    setKakaoUser(user);
    setAuthReady(true);
  }, []);

  // 로그인한 회원 정보를 클라우드에 남긴다(이미 로그인된 상태로 입장한 경우 포함).
  useEffect(() => {
    if (kakaoUser) void cloudUpsertMember(kakaoUser);
  }, [kakaoUser]);

  // 게시판을 열 때 최신 방명록을 다시 불러온다.
  useEffect(() => {
    if (!boardOpen) return;
    let alive = true;
    void (async () => {
      const guests = await cloudListGuestbook();
      if (alive && guests) setGuestbook(guests);
    })();
    return () => {
      alive = false;
    };
  }, [boardOpen]);

  // 1F 공지문 로드 — Supabase 우선, 없으면 이 기기 저장값
  useEffect(() => {
    let alive = true;
    const readLocal = (): NoticeContent | null => {
      try {
        const raw = localStorage.getItem(NOTICE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Record<string, NoticeContent>;
        const found = parsed?.[server.id];
        if (!found || typeof found.title !== "string" || typeof found.body !== "string") return null;
        return { title: found.title, body: found.body, updatedAt: Number(found.updatedAt) || 0 };
      } catch {
        return null;
      }
    };
    void cloudGetNotice(server.id).then((remote) => {
      if (!alive) return;
      setNotice(remote ?? readLocal() ?? DEFAULT_NOTICE);
    });
    return () => {
      alive = false;
    };
  }, [server.id]);

  const saveNotice = useCallback(
    (title: string, body: string) => {
      const next: NoticeContent = {
        title: title.trim().slice(0, 50) || "공지사항",
        body: body.slice(0, 800),
        updatedAt: Date.now(),
      };
      setNotice(next);
      try {
        const raw = localStorage.getItem(NOTICE_KEY);
        const parsed = raw ? (JSON.parse(raw) as Record<string, NoticeContent>) : {};
        localStorage.setItem(NOTICE_KEY, JSON.stringify({ ...parsed, [server.id]: next }));
      } catch {
        /* 저장 실패 무시 */
      }
      void cloudSaveNotice(server.id, next.title, next.body);
      setNoticeOpen(false);
      showToast("공지사항을 저장했습니다");
    },
    [server.id, showToast]
  );

  // 임원실 쪽지함 — 누구나 넣을 수 있고, 열람은 해당 직책만 가능하다.
  const addMailboxNote = (text: string) => {
    if (!mailboxOpen) return;
    const trimmed = text.trim().slice(0, 200);
    if (!trimmed) return;
    const note: MailNote = {
      id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      from: profileRef.current?.name ?? "사원",
      text: trimmed,
      at: Date.now(),
    };
    const next = [...mailboxNotes, note].slice(-50);
    setMailboxNotes(next);
    try {
      localStorage.setItem(`${MAILBOX_KEY}:${mailboxOpen.room}`, JSON.stringify(next));
    } catch {
      /* 저장 실패 무시 */
    }
    void cloudAddMailNote({
      id: note.id,
      room: mailboxOpen.room,
      owner: mailboxOpen.owner,
      from: note.from,
      text: note.text,
      at: note.at,
    }).then((ok) => {
      if (!ok) showToast("서버에 저장하지 못했습니다 — 이 기기에만 남습니다");
    });
    showToast(`${mailboxOpen.owner} 쪽지함에 쪽지를 넣었습니다`);
  };

  const deleteMailboxNote = (id: string) => {
    if (!mailboxOpen) return;
    if ((profileRef.current?.position ?? "사원") !== mailboxOpen.owner) return;
    const next = mailboxNotes.filter((note) => note.id !== id);
    setMailboxNotes(next);
    try {
      localStorage.setItem(`${MAILBOX_KEY}:${mailboxOpen.room}`, JSON.stringify(next));
    } catch {
      /* 저장 실패 무시 */
    }
    void cloudDeleteMailNote(id);
  };

  // 쪽지함을 열 때 클라우드에서 최신 쪽지를 불러온다 — 다른 기기에서 넣은 쪽지도 보이도록.
  useEffect(() => {
    if (!mailboxOpen) return;
    const { room, owner } = mailboxOpen;
    let alive = true;
    void cloudListMailNotes(room).then((remote) => {
      if (!alive || !remote) return;
      const local = mailboxNotesRef.current;
      const merged = new Map<string, MailNote>(remote.map((note) => [note.id, note]));
      for (const note of local) if (!merged.has(note.id)) merged.set(note.id, note);
      const next = [...merged.values()].sort((a, b) => a.at - b.at).slice(-50);
      setMailboxNotes(next);
      try {
        localStorage.setItem(`${MAILBOX_KEY}:${room}`, JSON.stringify(next));
      } catch {
        /* 저장 실패 무시 */
      }
      // 이 기기에만 남아 있던 쪽지는 클라우드로 올려 다른 기기에서도 보이게 한다.
      for (const note of local) {
        if (!remote.some((item) => item.id === note.id)) {
          void cloudAddMailNote({ id: note.id, room, owner, from: note.from, text: note.text, at: note.at });
        }
      }
    });
    return () => {
      alive = false;
    };
  }, [mailboxOpen]);

  useEffect(() => {
    mailboxNotesRef.current = mailboxNotes;
  }, [mailboxNotes]);

  useEffect(() => {
    const kakao = readKakaoUser();
    try {
      const raw = localStorage.getItem(PROFILE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string; look?: unknown; color?: string; position?: string };
        if (parsed?.name) {
          const look = normalizeLook(parsed.look ?? parsed);
          const position = POSITIONS.includes(parsed.position ?? "") ? (parsed.position as string) : "사원";
          setProfile({ name: parsed.name, look, position });
          setDraftName(parsed.name);
          setDraftLook(look);
          setDraftPosition(position);
          return;
        }
      }
    } catch {
      /* 저장된 프로필이 없으면 설정 창을 연다 */
    }
    if (kakao?.nickname) setDraftName(kakao.nickname.slice(0, 10));
    setSetupOpen(true);
  }, []);

  // 실시간 접속 채널 — Presence로 접속자 상태를 공유하고, 채팅/손흔들기는 broadcast로 주고받는다.
  useEffect(() => {
    const net = connectWorldNet({
      serverId: server.id,
      userId: tabNetKey(),
      onPlayers: (players) => {
        const map = remoteRef.current;
        const seen = new Set(players.map((player) => player.id));
        for (const id of Array.from(map.keys())) if (!seen.has(id)) map.delete(id);
        for (const player of players) {
          const prev = map.get(player.id);
          const bubbleUntil =
            prev && prev.state.bubble !== player.bubble ? performance.now() + 4000 : prev?.bubbleUntil ?? 0;
          map.set(player.id, {
            state: player,
            x: prev?.x ?? player.x,
            y: prev?.y ?? player.y,
            bubbleUntil,
            waveUntil: prev?.waveUntil ?? 0,
          });
        }
        // 접속자 목록이 그대로면 상태를 유지한다 — 매 Presence 동기화마다 렌더 루프가 재시작되어 화면이 깜빡이는 것을 막는다.
        setMembers((prev) => {
          const next = players.map((player) => ({ id: player.id, name: player.name }));
          const same =
            prev.length === next.length &&
            prev.every((member, index) => member.id === next[index].id && member.name === next[index].name);
          return same ? prev : next;
        });
        setNetCount((count) => (count === map.size ? count : map.size));
      },
      onPos: (pos) => {
        const remote = remoteRef.current.get(pos.id);
        if (!remote) return;
        remote.state = { ...remote.state, x: pos.x, y: pos.y, floorId: pos.floorId, status: pos.status };
      },
      onWave: (id) => {
        const remote = remoteRef.current.get(id);
        if (remote) remote.waveUntil = performance.now() + 1600;
      },
      onStatus: (online, status) => {
        setNetOnline(online);
        setNetStatus(status ?? "");
        if (online) sendPresence(awayRef.current?.status ?? "");
      },
      onInvite: (invite) => {
        if (invite.hostId === myNetId) return;
        upsertInvite({ ...invite, joined: [invite.hostId] });
      },
      onInviteJoin: (join) => {
        const room = invitesMapRef.current.get(join.roomId);
        if (!room) return;
        if (!room.joined.includes(join.id)) room.joined = [...room.joined, join.id];
        upsertInvite({ ...room });
        // 내가 방장이면 정원이 찼는지 확인하고 모집을 닫는다.
        if (room.hostId === myNetId && room.joined.length >= room.capacity) {
          netRef.current?.cancelInvite(room.roomId, "full");
          removeInvite(room.roomId);
          if (hostRoomRef.current === room.roomId) hostRoomRef.current = null;
          showToast("정원이 모두 차서 참가 모집을 취소했습니다");
        }
      },
      onInviteCancel: (roomId) => {
        removeInvite(roomId);
      },
      onDuel: (score) => {
        if (score.id === myNetId || score.roomId !== duelRoomRef.current) return;
        setDuelOpponents((prev) => ({
          ...prev,
          [score.id]: { name: score.name, score: score.score, done: score.done },
        }));
      },
    });
    netRef.current = net;
    return () => {
      net?.leave();
      net?.close();
      netRef.current = null;
      remoteRef.current.clear();
      invitesMapRef.current.clear();
      hostRoomRef.current = null;
      setInvites([]);
      setMembers([]);
      setNetCount(0);
      setNetOnline(false);
    };
  }, [server.id, sendPresence, myNetId, upsertInvite, removeInvite, showToast]);

  // 초대는 45초 뒤 자동으로 닫힌다.
  useEffect(() => {
    const timer = setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [roomId, invite] of Array.from(invitesMapRef.current.entries())) {
        if (invite.expiresAt > now) continue;
        invitesMapRef.current.delete(roomId);
        changed = true;
        if (invite.hostId === myNetId) {
          netRef.current?.cancelInvite(roomId, "closed");
          if (hostRoomRef.current === roomId) hostRoomRef.current = null;
        }
      }
      if (changed) setInvites(Array.from(invitesMapRef.current.values()));
    }, 3000);
    return () => clearInterval(timer);
  }, [myNetId]);

  // 창을 벗어나면 '다른일 하는중', 30초 이상 유지되면 '자리비움'으로 표시한다.
  useEffect(() => {
    const markAway = () => {
      if (awayRef.current) return;
      awayRef.current = { status: "busy" };
      sendPresence("busy");
      if (awayTimerRef.current) clearTimeout(awayTimerRef.current);
      awayTimerRef.current = setTimeout(() => {
        if (!awayRef.current) return;
        awayRef.current = { status: "away" };
        sendPresence("away");
      }, 30000);
    };
    const markBack = () => {
      if (!awayRef.current) return;
      awayRef.current = null;
      if (awayTimerRef.current) {
        clearTimeout(awayTimerRef.current);
        awayTimerRef.current = null;
      }
      sendPresence("");
    };
    const onVisibility = () => {
      if (document.hidden) markAway();
      else markBack();
    };
    window.addEventListener("blur", markAway);
    window.addEventListener("focus", markBack);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", markAway);
      window.removeEventListener("focus", markBack);
      document.removeEventListener("visibilitychange", onVisibility);
      if (awayTimerRef.current) clearTimeout(awayTimerRef.current);
    };
  }, [sendPresence]);

  // 창을 닫을 때 즉시 접속 해제 (다른 사람 화면에서 캐릭터가 바로 사라진다)
  useEffect(() => {
    const bye = () => netRef.current?.leave();
    window.addEventListener("pagehide", bye);
    return () => window.removeEventListener("pagehide", bye);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
      keysRef.current.add(key);
      if (key === "c" && !event.repeat && !dialogOpenRef.current) {
        // C 키 — 효과음과 함께 손을 흔든다. (다른 접속자에게도 표시)
        waveUntilRef.current = performance.now() + 1600;
        playWaveSound();
        netRef.current?.sendWave();
      }
      if (key === "e" && !dialogOpenRef.current) {
        if (seatedRef.current) {
          standUp();
          showToast("자리에서 일어났습니다");
          return;
        }
        const player = playerRef.current;
        const trigger = triggerNear(floor.triggers, player.x, player.y);
        if (trigger) handleTrigger(trigger);
        else if (selfDeskNear(player.x, player.y)) setDeskOpen(true);
        else {
          const spot = seatNear(player.x, player.y);
          if (spot) sitDown(spot);
          else showToast("입구나 안내데스크, 내 자리, 의자 앞에서 E를 눌러 주세요");
        }
      }
    };
    const onKeyUp = (event: KeyboardEvent) => keysRef.current.delete(event.key.toLowerCase());
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [floor, handleTrigger, selfDeskNear, seatNear, sitDown, standUp, showToast]);

  // 층이 바뀌면 NPC를 해당 층의 빈 공간에 재배치
  useEffect(() => {
    const bots = botsRef.current;
    if (!bots) return;
    const hasDesks = world.desks.length > 0;
    for (const bot of bots) {
      for (let i = 0; i < 60; i += 1) {
        const x = 1.6 + Math.random() * (floor.world.w - 3.2);
        const y = 1.6 + Math.random() * (floor.world.h - 3.2);
        if (walkable(world, x, y, hasDesks)) {
          bot.x = x;
          bot.y = y;
          break;
        }
      }
      const angle = Math.random() * Math.PI * 2;
      bot.dx = Math.cos(angle);
      bot.dy = Math.sin(angle);
      bot.bubble = "";
      bot.bubbleUntil = 0;
    }
    // 옥상 풋살 상태 초기화 — 팀 배정(나=레드, 봇은 순서대로 레드/블루)과 점수 리셋.
    if (floor.id === "roof") {
      botTeamRef.current = new Map(bots.map((bot, index) => [bot.id, index % 2 === 0 ? "A" : "B"] as const));
    }
    ballRef.current = { x: 11.5, y: 10, vx: 0, vy: 0 };
    ballLastTouchRef.current = null;
    ballCooldownRef.current.clear();
    botStunRef.current.clear();
    selfStunRef.current = 0;
    futsalRef.current = { created: false, on: false, scoreA: 0, scoreB: 0, lastTeam: null, lastContestAt: 0, restart: null };
  }, [floor, world]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let last = performance.now();
    let prevTick = 0;
    let frameAcc = 0;
    const hasDesks = world.desks.length > 0;

    /* 옥상 풋살 코트 경계 — 바닥에 그려진 라인 안쪽을 실제 플레이 영역으로 쓴다. */
    const courtItem = floor.furniture.find((item) => item.type === "court" && item.game === "futsal");
    const court = courtItem && courtItem.type === "court" ? courtItem.rect : { x: 2, y: 2, w: 19, h: 16 };
    const FL = court.x + 0.55;
    const FR = court.x + court.w - 0.55;
    const FT = court.y + 0.55;
    const FB = court.y + court.h - 0.55;
    const FCX = court.x + court.w / 2;
    const FCY = court.y + court.h / 2;
    const GOAL_HALF = 1.05;
    // 코트 안/밖 판정 — 경기 중 난입 차단과 카메라 포커스에 함께 쓴다.
    const inCourtArea = (x: number, y: number) => x > FL && x < FR && y > FT && y < FB;
    let noJoinToastAt = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      viewRef.current = { w: rect.width, h: rect.height };
      // 백킹스토어 픽셀 수에 상한을 둔다 — 큰 화면/고배율에서 프레임 비용이 커져 입력이 밀리는 것을 막는다.
      const pixels = Math.max(1, rect.width * rect.height);
      const budgetDpr = Math.sqrt(3_600_000 / pixels);
      const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1, budgetDpr));
      // 크기가 실제로 바뀔 때만 캔버스를 다시 잡는다 — 매번 width/height를 넣으면 화면이 지워져 깜빡인다.
      const width = Math.max(1, Math.round(rect.width * dpr));
      const height = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== width) canvas.width = width;
      if (canvas.height !== height) canvas.height = height;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    // 정적 바닥(타일·벽·가구)은 오프스크린 캔버스에 한 번만 그려 두고 매 프레임 복사한다.
    // 프레임마다 수천 개 타일을 다시 칠하던 비용을 없애 입력(클릭·키) 반응을 빠르게 유지한다.
    const floorLayer = (() => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.ceil(renderFloor.world.w * TILE));
      const h = Math.max(1, Math.ceil(renderFloor.world.h * TILE));
      const layer = document.createElement("canvas");
      layer.width = Math.round(w * dpr);
      layer.height = Math.round(h * dpr);
      const layerCtx = layer.getContext("2d");
      if (!layerCtx) return null;
      layerCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFloorScene(layerCtx, renderFloor, theme);
      return { layer, w, h };
    })();

    // 비네트 그라디언트도 화면 크기가 바뀔 때만 만든다.
    let vignette: { w: number; h: number; gradient: CanvasGradient } | null = null;

    const tryMove = (dx: number, dy: number) => {
      const player = playerRef.current;
      const nx = player.x + dx;
      const ny = player.y + dy;
      if (!walkable(world, nx, ny, hasDesks)) return;
      // 경기 중에는 코트 안으로 새로 들어올 수 없다(관전만 가능).
      if (floor.id === "roof" && futsalRef.current.on) {
        const wasIn = inCourtArea(player.x, player.y);
        const willIn = inCourtArea(nx, ny);
        if (!wasIn && willIn) {
          if (performance.now() - noJoinToastAt > 1800) {
            noJoinToastAt = performance.now();
            showToast("⚽ 경기 중 — 난입 금지! 밖에서 구경만 가능합니다");
          }
          return;
        }
      }
      player.x = nx;
      player.y = ny;
    };

    const step = (time: number) => {
      // 120·144Hz 화면에서도 60fps(모달 열림 시 30fps)로 제한 — 프레임당 작업을 줄여 포인터 입력 반응을 높인다.
      const frameMs = dialogOpenRef.current ? 1000 / 30 : 1000 / 60;
      frameAcc += prevTick === 0 ? frameMs : Math.min(50, time - prevTick);
      prevTick = time;
      if (frameAcc < frameMs) {
        raf = requestAnimationFrame(step);
        return;
      }
      frameAcc = Math.min(frameAcc - frameMs, frameMs);
      const dt = Math.min(0.05, (time - last) / 1000);
      last = time;

      const keys = keysRef.current;
      const held = (key: string) => keys.has(key);
      let mx = 0;
      let my = 0;

      const now = performance.now();
      // 풋살 경합으로 기절한 동안에는 움직이지 못한다.
      const selfStunned = now < selfStunRef.current;
      if (selfStunned) pathRef.current = [];

      if (!dialogOpenRef.current && !selfStunned) {
        if (held("a") || held("arrowleft")) mx -= 1;
        if (held("d") || held("arrowright")) mx += 1;
        if (held("w") || held("arrowup")) my -= 1;
        if (held("s") || held("arrowdown")) my += 1;
        mx += joystickRef.current.x;
        my += joystickRef.current.y;
      }

      const magnitude = Math.hypot(mx, my);
      // 앉아 있다가 이동 입력이 들어오면 자리에서 일어난다.
      if (seatedRef.current && magnitude > 0.08) standUp();
      const player = playerRef.current;

      if (seatedRef.current) {
        // 테이블에 앉아 있는 동안에는 이동/클릭 이동을 멈춘다.
      } else if (magnitude > 0.08) {
        pathRef.current = [];
        const stepLen = SPEED * dt * Math.min(1, magnitude);
        const nx = (mx / magnitude) * stepLen;
        const ny = (my / magnitude) * stepLen;
        tryMove(nx, 0);
        tryMove(0, ny);
      } else if (!dialogOpenRef.current && pathRef.current.length > 0) {
        const wp = pathRef.current[0];
        const dx = wp.x - player.x;
        const dy = wp.y - player.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 0.16) {
          pathRef.current.shift();
        } else {
          const stepLen = Math.min(SPEED * dt, dist);
          tryMove((dx / dist) * stepLen, 0);
          tryMove(0, (dy / dist) * stepLen);
        }
      }

      const bots = botsRef.current ?? [];

      for (const bot of bots) {
        // 마피아 게임 중인 참가자는 원래 맵에서 이동하지 않는다.
        if (mafiaRunningRef.current && mafiaIdsRef.current.has(bot.id)) continue;
        // 풋살 경합으로 기절한 봇은 잠시 멈춘다.
        if ((botStunRef.current.get(bot.id) ?? 0) > now) continue;
        // 층마다 월드 크기가 다르므로(3F는 축소) 봇이 바닥 밖으로 튀지 않게 범위를 보정한다.
        if (bot.x < 1 || bot.y < 1 || bot.x > world.w - 1 || bot.y > world.h - 1) {
          bot.x = clamp(bot.x, 1, world.w - 1);
          bot.y = clamp(bot.y, 1, world.h - 1);
        }
        if (now > bot.turnAt) {
          const ball = ballRef.current;
          const fs = futsalRef.current;
          // 경기 중에는 코트 안에 있는 봇만 공을 쫓는다(밖의 봇은 관전).
          const chaseBall = floor.id === "roof" && fs.on && inCourtArea(bot.x, bot.y);
          const distToBall = chaseBall ? Math.hypot(bot.x - ball.x, bot.y - ball.y) : Infinity;
          if (distToBall < 12) {
            // 옥상에서는 봇들도 공을 향해 달려들어 유저와 경합한다.
            const angle = Math.atan2(ball.y - bot.y, ball.x - bot.x);
            bot.dx = Math.cos(angle);
            bot.dy = Math.sin(angle);
            bot.turnAt = now + 600 + Math.random() * 800;
          } else if (floor.id === "roof" && fs.created && !fs.on) {
            // 경기 시작 전 — 봇들이 코트로 모여들어 2명 이상 조건을 채운다.
            const tx = FCX + (Math.random() - 0.5) * 6;
            const ty = FCY + (Math.random() - 0.5) * 5;
            const angle = Math.atan2(ty - bot.y, tx - bot.x);
            bot.dx = Math.cos(angle);
            bot.dy = Math.sin(angle);
            bot.turnAt = now + 500 + Math.random() * 600;
          } else {
            const angle = Math.random() * Math.PI * 2;
            bot.dx = Math.cos(angle);
            bot.dy = Math.sin(angle);
            bot.turnAt = now + 1400 + Math.random() * 2600;
          }
        }
        const nextX = bot.x + bot.dx * BOT_SPEED * dt;
        const nextY = bot.y + bot.dy * BOT_SPEED * dt;
        const wasInCourt = floor.id === "roof" && inCourtArea(bot.x, bot.y);
        // 경기 중에는 코트 밖의 봇이 안으로 난입하지 못하게 막는다.
        const noJoin = floor.id === "roof" && futsalRef.current.on && !wasInCourt;
        if (walkable(world, nextX, bot.y, hasDesks) && !(noJoin && inCourtArea(nextX, bot.y))) bot.x = nextX;
        else bot.dx = -bot.dx;
        if (walkable(world, bot.x, nextY, hasDesks) && !(noJoin && inCourtArea(bot.x, nextY))) bot.y = nextY;
        else bot.dy = -bot.dy;
        // 경기 중에는 코트 안에 있던 봇이 밖으로 나가 경기를 멈추지 않게 코트 안에 묶어 둔다.
        if (wasInCourt && futsalRef.current.on) {
          bot.x = clamp(bot.x, FL + 0.25, FR - 0.25);
          bot.y = clamp(bot.y, FT + 0.25, FB - 0.25);
        }
      }

      // 실시간 접속 — 내 위치/상태를 주기적으로 Presence에 올리고, 원격 캐릭터 위치를 보간한다.
      const net = netRef.current;
      if (net) {
        const meNow = profileRef.current;
        if (meNow && now - lastNetTrackRef.current > 700) {
          lastNetTrackRef.current = now;
          net.update({
            name: meNow.name,
            floorId: floor.id,
            x: player.x,
            y: player.y,
            look: meNow.look,
            status: awayRef.current?.status ?? "",
          });
        }
        for (const entry of remoteRef.current.values()) {
          entry.x += (entry.state.x - entry.x) * Math.min(1, dt * 12);
          entry.y += (entry.state.y - entry.y) * Math.min(1, dt * 12);
        }
      }

      // 옥상 풋살 — 코트에 2명 이상 모이면 활성화. 골·코너킥·골킥·스로인·경합 기절 처리.
      if (floor.id === "roof") {
        let ball = ballRef.current;
        const fs = futsalRef.current;
        const teamOf = (id: string): "A" | "B" => (id === "self" ? "A" : botTeamRef.current.get(id) ?? "B");
        const inCourt = (x: number, y: number) => x > FL && x < FR && y > FT && y < FB;

        const inside: { id: string; x: number; y: number; team: "A" | "B" }[] = [];
        if (inCourt(player.x, player.y)) inside.push({ id: "self", x: player.x, y: player.y, team: "A" });
        for (const bot of bots) {
          if (inCourt(bot.x, bot.y)) inside.push({ id: bot.id, x: bot.x, y: bot.y, team: teamOf(bot.id) });
        }
        // 실제 접속자(옥상에 있는 원격 캐릭터)도 경기 인원에 포함한다.
        const roofRemotes: { id: string; x: number; y: number; team: "A" | "B" }[] = [];
        for (const entry of remoteRef.current.values()) {
          if (entry.state.floorId !== "roof") continue;
          const mate = { id: entry.state.id, x: entry.x, y: entry.y, team: teamOf(entry.state.id) };
          roofRemotes.push(mate);
          if (inCourt(mate.x, mate.y)) inside.push(mate);
        }

        if (inside.length > 0 && !fs.created) {
          fs.created = true;
          showToast("⚽ 풋살장 준비 완료 — 코트에 2명 이상 모이면 경기가 시작됩니다");
        }
        const shouldOn = inside.length >= 2;
        if (shouldOn !== fs.on) {
          fs.on = shouldOn;
          fs.restart = null;
          fs.lastTeam = null;
          ballRef.current = { x: FCX, y: FCY, vx: 0, vy: 0 };
          ballLastTouchRef.current = null;
          if (shouldOn) {
            fs.scoreA = 0;
            fs.scoreB = 0;
            showToast(`⚽ 풋살 시작! ${inside.length}명 참가 — 공을 몰아 상대 골대에 넣으세요`);
          } else {
            showToast("⏸ 풋살 대기 — 코트에 2명 이상 모이면 시작됩니다");
          }
        }

        // 활성/비활성 전환으로 공을 새로 소환했을 수 있으니 최신 참조를 다시 잡는다.
        ball = ballRef.current;

        if (fs.created && fs.on) {
          const stun = (id: string) => {
            const until = now + 1500;
            if (id === "self") {
              selfStunRef.current = until;
              pathRef.current = [];
            } else {
              botStunRef.current.set(id, until);
            }
          };

          if (fs.restart) {
            // 세트피스: 공을 지정 위치에 고정하고, 시간이 되면 그 팀 선수가 차서 재개한다.
            ball.x = fs.restart.x;
            ball.y = fs.restart.y;
            ball.vx = 0;
            ball.vy = 0;
            if (now >= fs.restart.at) {
              const team = fs.restart.team;
              const mates = inside.filter((p) => p.team === team);
              const taker = (mates.length ? mates : inside).sort(
                (a, b) => Math.hypot(a.x - ball.x, a.y - ball.y) - Math.hypot(b.x - ball.x, b.y - ball.y)
              )[0];
              const tx = FCX + (Math.random() - 0.5) * 3;
              const ty = FCY + (Math.random() - 0.5) * 3;
              const dx = tx - ball.x;
              const dy = ty - ball.y;
              const len = Math.hypot(dx, dy) || 1;
              ball.vx = (dx / len) * 9.5;
              ball.vy = (dy / len) * 9.5;
              ballLastTouchRef.current = { id: taker?.id ?? "self", at: now, team };
              fs.lastTeam = team;
              fs.restart = null;
            }
          } else {
            ball.x += ball.vx * dt;
            ball.y += ball.vy * dt;
            const damping = Math.exp(-1.7 * dt);
            ball.vx *= damping;
            ball.vy *= damping;

            const overLeft = ball.x <= FL;
            const overRight = ball.x >= FR;
            const overTop = ball.y <= FT;
            const overBottom = ball.y >= FB;

            if (overLeft || overRight) {
              const inGoal = Math.abs(ball.y - FCY) <= GOAL_HALF;
              const defTeam: "A" | "B" = overLeft ? "B" : "A"; // 왼쪽 골대는 블루 수비
              if (inGoal) {
                const scorer: "A" | "B" = overLeft ? "A" : "B";
                if (scorer === "A") fs.scoreA += 1;
                else fs.scoreB += 1;
                fs.lastTeam = null;
                fs.restart = null;
                ballRef.current = { x: FCX, y: FCY, vx: 0, vy: 0 };
                ballLastTouchRef.current = null;
                showToast(`🥅 골! ${scorer === "A" ? "레드" : "블루"} — ${fs.scoreA} : ${fs.scoreB}`);
              } else if (fs.lastTeam === defTeam) {
                // 수비팀이 자기 골라인 밖으로 걷어냄 → 공격팀 코너킥
                const team: "A" | "B" = overLeft ? "A" : "B";
                const cx = overLeft ? FL + 0.25 : FR - 0.25;
                const cy = ball.y < FCY ? FT + 0.25 : FB - 0.25;
                fs.restart = { kind: "corner", team, x: cx, y: cy, at: now + 1200 };
                ballRef.current = { x: cx, y: cy, vx: 0, vy: 0 };
                showToast(`⛳ 코너킥 — ${team === "A" ? "레드" : "블루"}`);
              } else {
                // 공격팀이 밀어냄 → 수비팀 골킥
                const gx = overLeft ? FL + 1.4 : FR - 1.4;
                fs.restart = { kind: "goalkick", team: defTeam, x: gx, y: FCY, at: now + 900 };
                ballRef.current = { x: gx, y: FCY, vx: 0, vy: 0 };
                showToast(`🧤 골킥 — ${defTeam === "A" ? "레드" : "블루"}`);
              }
            } else if (overTop || overBottom) {
              // 터치라인 밖 → 마지막 터치의 반대 팀 스로인
              const team: "A" | "B" = fs.lastTeam === "A" ? "B" : "A";
              const sx = clamp(ball.x, FL + 0.7, FR - 0.7);
              const sy = overTop ? FT + 0.25 : FB - 0.25;
              fs.restart = { kind: "throwin", team, x: sx, y: sy, at: now + 1100 };
              ballRef.current = { x: sx, y: sy, vx: 0, vy: 0 };
              showToast(`🙌 스로인 — ${team === "A" ? "레드" : "블루"}`);
            } else {
              const touchers: { id: string; x: number; y: number; team: "A" | "B" }[] = [];
              if (!selfStunned && Math.hypot(player.x - ball.x, player.y - ball.y) < 0.62) {
                touchers.push({ id: "self", x: player.x, y: player.y, team: "A" });
              }
              for (const bot of bots) {
                if ((botStunRef.current.get(bot.id) ?? 0) > now) continue;
                if (Math.hypot(bot.x - ball.x, bot.y - ball.y) < 0.62) {
                  touchers.push({ id: bot.id, x: bot.x, y: bot.y, team: teamOf(bot.id) });
                }
              }
              // 원격 실제 접속자도 공을 차고 경합한다.
              for (const mate of roofRemotes) {
                if ((botStunRef.current.get(mate.id) ?? 0) > now) continue;
                if (Math.hypot(mate.x - ball.x, mate.y - ball.y) < 0.62) {
                  touchers.push(mate);
                }
              }

              if (touchers.length > 0) {
                const first = touchers[0];
                const rival = touchers.find((t) => t.id !== first.id && t.team !== first.team);
                if (rival && now - fs.lastContestAt > 1600) {
                  // 상대 팀 두 선수가 공을 사이에 두고 경합 → 둘 다 기절
                  fs.lastContestAt = now;
                  stun(first.id);
                  stun(rival.id);
                  ball.vx = 0;
                  ball.vy = 0;
                  ballLastTouchRef.current = null;
                  fs.lastTeam = null;
                  showToast("⚽ 몸싸움! 상대 선수와 경합해 둘 다 잠시 기절했습니다");
                } else if (now > (ballCooldownRef.current.get(first.id) ?? 0)) {
                  let dx = ball.x - first.x;
                  let dy = ball.y - first.y;
                  const len = Math.hypot(dx, dy);
                  if (len < 0.05) {
                    const angle = Math.random() * Math.PI * 2;
                    dx = Math.cos(angle);
                    dy = Math.sin(angle);
                  } else {
                    dx /= len;
                    dy /= len;
                  }
                  ball.vx = dx * 8.5;
                  ball.vy = dy * 8.5;
                  ballCooldownRef.current.set(first.id, now + 450);
                  ballLastTouchRef.current = { id: first.id, at: now, team: first.team };
                  fs.lastTeam = first.team;
                }
              }
            }
          }
        }
      }

      // 입구에 닿으면 준비창/층 이동 등을 자동으로 실행한다 (한 번만)
      const trigger = triggerNear(floor.triggers, player.x, player.y);
      const triggerKey = trigger ? floor.triggers.indexOf(trigger) : -1;
      if (triggerKey !== nearTriggerRef.current) {
        nearTriggerRef.current = triggerKey;
        if (trigger && !dialogOpenRef.current && !seatedRef.current && now > floorLockRef.current) {
          // 포탈은 지나가다 자동으로 빨려 들어가지 않도록 E 키로만 입장한다.
          if (trigger.type !== "portal") handleTrigger(trigger);
        }
      }

      const nextHint = seatedRef.current
        ? "🍽️ 테이블에 앉는 중 · E 키 또는 이동으로 일어나기"
        : trigger
          ? hintForTrigger(trigger)
          : selfDeskNear(player.x, player.y)
            ? "🪑 내 자리 — E 키로 한줄 남기기"
            : seatNear(player.x, player.y)
              ? "🍽️ 의자 — E 키로 앉기"
              : floor.id === "roof" && futsalRef.current.on
                ? inCourtArea(player.x, player.y)
                  ? "⚽ 풋살 경기 중 — 상대 선수와 공을 경합하면 둘 다 기절합니다"
                  : "⚽ 경기 중 — 난입 금지 · 밖에서 구경만 가능합니다"
                : floor.id === "roof" && futsalRef.current.created
                  ? "⚽ 풋살 대기 — 코트에 2명 이상 모이면 경기가 시작됩니다"
                  : `${floor.label} ${floor.name} · WASD / 방향키로 이동 · 입구에 닿으면 열립니다`;
      if (nextHint !== lastHintRef.current) {
        lastHintRef.current = nextHint;
        setHint(nextHint);
      }

      const view = viewRef.current;
      // 풋살장에 들어가면 코트만 보이도록 카메라를 코트에 맞춰 확대한다.
      const focusCourt = floor.id === "roof" && futsalRef.current.created && inCourtArea(player.x, player.y);
      const courtW = court.w * TILE;
      const courtH = court.h * TILE;
      const fitZoom = Math.max(1, Math.min(view.w / courtW, view.h / courtH) * 0.94);
      const targetZoom = focusCourt ? fitZoom : 1;
      zoomRef.current += (targetZoom - zoomRef.current) * Math.min(1, dt * 8);
      const zoom = zoomRef.current;
      const visW = view.w / zoom;
      const visH = view.h / zoom;
      const worldW = floor.world.w * TILE;
      const worldH = floor.world.h * TILE;
      let targetX: number;
      let targetY: number;
      if (focusCourt) {
        targetX = (court.x + court.w / 2) * TILE - visW / 2;
        targetY = (court.y + court.h / 2) * TILE - visH / 2;
      } else {
        targetX = worldW <= visW ? (worldW - visW) / 2 : clamp(player.x * TILE + TILE / 2 - visW / 2, 0, worldW - visW);
        targetY = worldH <= visH ? (worldH - visH) / 2 : clamp(player.y * TILE + TILE / 2 - visH / 2, 0, worldH - visH);
      }
      const ease = Math.min(1, dt * 9);
      camRef.current.x += (targetX - camRef.current.x) * ease;
      camRef.current.y += (targetY - camRef.current.y) * ease;

      draw(ctx, bots, now);
      raf = requestAnimationFrame(step);
    };

    const draw = (context: CanvasRenderingContext2D, bots: Bot[], now: number) => {
      const view = viewRef.current;
      const cam = camRef.current;
      const player = playerRef.current;
      context.fillStyle = theme.palette.bg;
      context.fillRect(0, 0, view.w, view.h);

      context.save();
      // 풋살장 포커스 시 코트에 맞춰 확대한다.
      context.scale(zoomRef.current, zoomRef.current);
      context.translate(-cam.x, -cam.y);

      if (floorLayer) context.drawImage(floorLayer.layer, 0, 0, floorLayer.w, floorLayer.h);
      else drawFloorScene(context, renderFloorRef.current, theme);
      // 계단·엘리베이터 포탈 — 어디 있는지 확실히 보이게 표시한다.
      for (const trigger of floor.triggers) drawFloorPortal(context, trigger, now);
      if (meetingTable) {
        // 회의실: 접속 인원+3 의자와 직책(이사·대표·전무) 명패
        drawConferenceChairs(context, meetingTable.rect, meetingSeatCount, MEETING_TITLES);
      }
      for (const desk of activeDesks) {
        drawDesk(context, desk.x * TILE + TILE / 2, desk.y * TILE + TILE / 2, desk.variant);
      }
      if (floor.id === "office") {
        activeDesks.forEach((desk, index) => {
          const owner = seatOwners[index];
          const note = owner?.self && kakaoUser ? deskNotes[kakaoUser.id] : undefined;
          drawSeatLabel(context, theme, desk, owner ?? { name: "빈 자리", self: false }, note, !owner);
        });
      }

      // 옥상 풋살 — 포탈로 입장(생성)한 뒤부터 공을 그린다.
      if (floor.id === "roof" && futsalRef.current.created) {
        const fs = futsalRef.current;
        const ball = ballRef.current;
        const bx = ball.x * TILE + TILE / 2;
        const by = ball.y * TILE + TILE / 2;
        context.fillStyle = "rgba(15, 23, 42, 0.2)";
        context.beginPath();
        context.ellipse(bx, by + 9, 9, 4, 0, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = "#ffffff";
        context.strokeStyle = "#334155";
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(bx, by, 9, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.fillStyle = "#0f172a";
        context.beginPath();
        context.arc(bx, by, 3, 0, Math.PI * 2);
        context.fill();
        for (let i = 0; i < 5; i += 1) {
          const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
          context.beginPath();
          context.arc(bx + Math.cos(angle) * 6, by + Math.sin(angle) * 6, 1.8, 0, Math.PI * 2);
          context.fill();
        }

        // 스코어보드
        const scoreText = `레드 ${fs.scoreA} : ${fs.scoreB} 블루`;
        context.font = "800 12px system-ui, sans-serif";
        const scoreW = context.measureText(scoreText).width;
        const scoreX = FCX * TILE + TILE / 2;
        const scoreY = (court.y + 0.55) * TILE;
        context.fillStyle = "rgba(15,23,42,0.72)";
        context.beginPath();
        context.roundRect(scoreX - scoreW / 2 - 10, scoreY - 11, scoreW + 20, 22, 11);
        context.fill();
        context.fillStyle = "#f8fafc";
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(scoreText, scoreX, scoreY);
        context.textBaseline = "top";
        context.textAlign = "left";

        // 세트피스 위치 표시
        if (fs.restart) {
          const rx = fs.restart.x * TILE + TILE / 2;
          const ry = fs.restart.y * TILE + TILE / 2;
          const pulse = 12 + Math.sin(now / 160) * 3;
          context.strokeStyle = fs.restart.team === "A" ? "#ef4444" : "#3b82f6";
          context.lineWidth = 2;
          context.beginPath();
          context.arc(rx, ry, pulse, 0, Math.PI * 2);
          context.stroke();
          const label = fs.restart.kind === "corner" ? "코너킥" : fs.restart.kind === "goalkick" ? "골킥" : "스로인";
          context.font = "800 11px system-ui, sans-serif";
          const lw = context.measureText(label).width;
          context.fillStyle = fs.restart.team === "A" ? "#ef4444" : "#3b82f6";
          context.beginPath();
          context.roundRect(rx - lw / 2 - 7, ry - 30, lw + 14, 18, 9);
          context.fill();
          context.fillStyle = "#ffffff";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(label, rx, ry - 21);
          context.textBaseline = "top";
          context.textAlign = "left";
        }

        // 대기 안내 (2명 미만)
        if (!fs.on) {
          const waitText = "2명 이상 모이면 경기 시작";
          context.font = "700 11px system-ui, sans-serif";
          const ww = context.measureText(waitText).width;
          const wx = FCX * TILE + TILE / 2;
          const wy = FCY * TILE + TILE / 2 + 26;
          context.fillStyle = "rgba(15,23,42,0.55)";
          context.beginPath();
          context.roundRect(wx - ww / 2 - 9, wy - 10, ww + 18, 20, 10);
          context.fill();
          context.fillStyle = "#f8fafc";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(waitText, wx, wy);
          context.textBaseline = "top";
          context.textAlign = "left";
        }
      }

      type Entity = {
        id: string;
        x: number;
        y: number;
        look: Look;
        name: string;
        self: boolean;
        bubble: string;
        bubbleUntil: number;
        status?: NetStatus;
        waving?: boolean;
      };
      const entities: Entity[] = bots.map((bot) => ({
        id: bot.id,
        x: bot.x,
        y: bot.y,
        look: bot.look,
        name: bot.name,
        self: false,
        bubble: bot.bubble,
        bubbleUntil: bot.bubbleUntil,
      }));
      // 실제 접속자 — 같은 층에 있는 원격 캐릭터를 봇과 함께 그린다.
      for (const entry of remoteRef.current.values()) {
        if (entry.state.floorId !== floor.id) continue;
        entities.push({
          id: entry.state.id,
          x: entry.x,
          y: entry.y,
          look: normalizeLook(entry.state.look),
          name: entry.state.name,
          self: false,
          bubble: entry.state.bubble ?? "",
          bubbleUntil: entry.bubbleUntil,
          status: entry.state.status ?? "",
          waving: entry.waveUntil > now,
        });
      }
      const me = profileRef.current;
      entities.push({
        id: "self",
        x: player.x,
        y: player.y,
        look: me?.look ?? DEFAULT_LOOK,
        name: me?.name ?? "사원",
        self: true,
        bubble: "",
        bubbleUntil: 0,
        status: awayRef.current?.status ?? "",
        waving: now < waveUntilRef.current,
      });
      entities.sort((a, b) => a.y - b.y);

      for (const entity of entities) {
        const px = entity.x * TILE + TILE / 2;
        const py = entity.y * TILE + TILE / 2;

        // 앉아 있을 때는 의자 중심에 정확히 맞춘다.
        // (의자는 px(rect)=rect*TILE 기준으로 그려져 캐릭터의 +TILE/2 보정과 어긋나므로 보정을 뺀다)
        const seat = entity.self ? seatedRef.current : null;
        let drawX = px;
        let drawY = py;
        let anchorX = px;
        let anchorY = py;
        if (seat) {
          drawX = entity.x * TILE;
          drawY = entity.y * TILE;
          const dx = seat.tableX - seat.x;
          const dy = seat.tableY - seat.y;
          const len = Math.hypot(dx, dy) || 1;
          drawX += (dx / len) * 4;
          drawY += (dy / len) * 4;
          anchorX = drawX;
          anchorY = drawY;
        }

        // 풋살 팀 표시 — 레드(나·짝수 봇) / 블루(홀수 봇)
        if (floor.id === "roof" && futsalRef.current.created) {
          const team = entity.self ? "A" : botTeamRef.current.get(entity.id) ?? "B";
          context.strokeStyle = team === "A" ? "#ef4444" : "#3b82f6";
          context.lineWidth = 2.5;
          context.beginPath();
          context.ellipse(drawX, drawY + 13, 11, 4.5, 0, 0, Math.PI * 2);
          context.stroke();
        }

        drawCharacter(context, drawX, drawY, entity.look, {
          self: entity.self,
          sitting: Boolean(seat),
          scale: seat ? 0.95 : 1,
        });

        // C 키 손흔들기 — 빨간 손이 흔들린다.
        if (entity.waving) {
          context.save();
          context.translate(drawX + 13, drawY - 12);
          context.rotate(-0.25 + Math.sin(now / 70) * 0.55);
          context.scale(1.35, 1.35);
          // 팔(손목)
          context.strokeStyle = "#ef4444";
          context.lineWidth = 3;
          context.lineCap = "round";
          context.beginPath();
          context.moveTo(0, 9);
          context.lineTo(0, 3);
          context.stroke();
          // 손바닥
          context.fillStyle = "#ef4444";
          context.strokeStyle = "#ffffff";
          context.lineWidth = 1;
          context.beginPath();
          context.arc(0, 0, 4.8, 0, Math.PI * 2);
          context.fill();
          context.stroke();
          // 손가락 4개
          for (let i = 0; i < 4; i += 1) {
            const fx = -3.6 + i * 2.4;
            context.beginPath();
            context.roundRect(fx - 0.9, -8.5, 1.8, 7.5, 0.9);
            context.fill();
            context.stroke();
          }
          // 엄지
          context.beginPath();
          context.roundRect(-7.6, -1.2, 1.8, 4.8, 0.9);
          context.fill();
          context.stroke();
          context.restore();
        }

        const label = entity.self ? `${entity.name} (나)` : entity.name;
        context.font = "700 11px system-ui, sans-serif";
        const labelWidth = context.measureText(label).width;
        context.fillStyle = theme.palette.labelBg;
        context.beginPath();
        context.roundRect(anchorX - labelWidth / 2 - 6, anchorY - 44, labelWidth + 12, 18, 9);
        context.fill();
        context.fillStyle = theme.palette.labelText;
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText(label, anchorX, anchorY - 35);

        // 마피아 게임 중인 참가자 머리 위에 '마피아 게임중' 표시
        if (mafiaRunningRef.current && mafiaIdsRef.current.has(entity.id)) {
          const tag = "🕵️ 마피아 게임중";
          context.font = "800 11px system-ui, sans-serif";
          const tagWidth = context.measureText(tag).width;
          const tagY = anchorY - 66;
          context.fillStyle = "#7c3aed";
          context.beginPath();
          context.roundRect(anchorX - tagWidth / 2 - 8, tagY, tagWidth + 16, 18, 9);
          context.fill();
          context.fillStyle = "#ffffff";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(tag, anchorX, tagY + 9);
        }

        // 풋살 경합으로 기절한 캐릭터 표시
        const stunnedNow = entity.self
          ? now < selfStunRef.current
          : (botStunRef.current.get(entity.id) ?? 0) > now;
        if (stunnedNow) {
          const stunTag = "💫 기절";
          context.font = "800 11px system-ui, sans-serif";
          const stunWidth = context.measureText(stunTag).width;
          const stunY = anchorY - 66;
          context.fillStyle = "#f59e0b";
          context.beginPath();
          context.roundRect(anchorX - stunWidth / 2 - 8, stunY, stunWidth + 16, 18, 9);
          context.fill();
          context.fillStyle = "#1f2937";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(stunTag, anchorX, stunY + 9);
        }

        // 창을 벗어난 상태 — 다른일 하는중 / 자리비움
        if (entity.status) {
          const statusText = entity.status === "away" ? "🌙 자리비움" : "💼 다른일 하는중";
          const statusColor = entity.status === "away" ? "#64748b" : "#f59e0b";
          context.font = "800 11px system-ui, sans-serif";
          const statusWidth = context.measureText(statusText).width;
          const statusY = anchorY - 100;
          context.fillStyle = statusColor;
          context.beginPath();
          context.roundRect(anchorX - statusWidth / 2 - 8, statusY, statusWidth + 16, 18, 9);
          context.fill();
          context.beginPath();
          context.moveTo(anchorX - 4, statusY + 18);
          context.lineTo(anchorX + 4, statusY + 18);
          context.lineTo(anchorX, statusY + 24);
          context.fill();
          context.fillStyle = "#ffffff";
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(statusText, anchorX, statusY + 9);
        }

        if (entity.bubble && now < entity.bubbleUntil) {
          context.font = "700 11px system-ui, sans-serif";
          const textWidth = outMeasure(context, entity.bubble);
          const bx = anchorX - textWidth / 2 - 9;
          const by = anchorY - 76;
          context.fillStyle = theme.palette.bubbleBg;
          context.beginPath();
          context.roundRect(bx, by, textWidth + 18, 24, 12);
          context.fill();
          context.strokeStyle = rgba(entity.look.top, 0.55);
          context.lineWidth = 1;
          context.stroke();
          context.fillStyle = theme.palette.bubbleText;
          context.textAlign = "center";
          context.textBaseline = "middle";
          context.fillText(entity.bubble, anchorX, by + 12);
          context.beginPath();
          context.fillStyle = theme.palette.bubbleBg;
          context.moveTo(anchorX - 5, by + 24);
          context.lineTo(anchorX + 5, by + 24);
          context.lineTo(anchorX, by + 31);
          context.fill();
        }
      }

      // 풋살장 포커스 중에는 코트 바깥을 가려 풋살장만 보이게 한다.
      const focusZoom = zoomRef.current;
      if (focusZoom > 1.02 && floor.id === "roof" && futsalRef.current.created) {
        const alpha = Math.min(1, (focusZoom - 1) * 5);
        const cX = court.x * TILE;
        const cY = court.y * TILE;
        const cW = court.w * TILE;
        const cH = court.h * TILE;
        const vX = cam.x;
        const vY = cam.y;
        const vW = view.w / focusZoom;
        const vH = view.h / focusZoom;
        context.fillStyle = `rgba(11, 18, 32, ${0.97 * alpha})`;
        const hides: [number, number, number, number][] = [
          [vX, vY, vW, Math.max(0, cY - vY)],
          [vX, cY + cH, vW, Math.max(0, vY + vH - (cY + cH))],
          [vX, cY, Math.max(0, cX - vX), cH],
          [cX + cW, cY, Math.max(0, vX + vW - (cX + cW)), cH],
        ];
        for (const [rx, ry, rw, rh] of hides) {
          if (rw > 0 && rh > 0) context.fillRect(rx, ry, rw, rh);
        }
      }

      context.restore();

      // 화면 가장자리 비네트
      if (!vignette || vignette.w !== view.w || vignette.h !== view.h) {
        const gradient = context.createRadialGradient(view.w / 2, view.h / 2, Math.min(view.w, view.h) * 0.35, view.w / 2, view.h / 2, Math.max(view.w, view.h) * 0.75);
        gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
        gradient.addColorStop(1, theme.palette.vignette);
        vignette = { w: view.w, h: view.h, gradient };
      }
      context.fillStyle = vignette.gradient;
      context.fillRect(0, 0, view.w, view.h);
    };

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [authReady, kakaoUser, floor, renderFloor, handleTrigger, theme, selfDeskNear, seatOwners, deskNotes, world, activeDesks, seatNear, standUp, meetingTable, seatCount, meetingSeatCount]);

  const enterTown = () => {
    const name = draftName.trim().slice(0, 10) || "사원";
    const next: Profile = { name, look: draftLook, position: draftPosition };
    setProfile(next);
    profileRef.current = next;
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
    } catch {
      /* 저장 실패는 무시 */
    }
    setSetupOpen(false);
    showToast(`${serverName}에 입장했습니다`);
  };

  const handlePointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const max = rect.width / 2 - 18;
    const length = Math.hypot(dx, dy);
    if (length > max) {
      dx = (dx / length) * max;
      dy = (dy / length) * max;
    }
    joystickRef.current = { x: dx / max, y: dy / max };
    if (knobRef.current) knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };

  const resetPointer = () => {
    joystickRef.current = { x: 0, y: 0 };
    if (knobRef.current) knobRef.current.style.transform = "";
  };

  const interact = () => {
    if (dialogOpenRef.current) return;
    if (seatedRef.current) {
      standUp();
      showToast("자리에서 일어났습니다");
      return;
    }
    const player = playerRef.current;
    const trigger = triggerNear(floor.triggers, player.x, player.y);
    if (trigger) handleTrigger(trigger);
    else if (selfDeskNear(player.x, player.y)) setDeskOpen(true);
    else {
      const spot = seatNear(player.x, player.y);
      if (spot) sitDown(spot);
      else showToast("입구나 안내데스크, 내 자리, 의자 앞에서 E를 눌러 주세요");
    }
  };

  const handleShare = async () => {
    const params = new URLSearchParams({ n: serverName, t: themeId, o: server.owner });
    const url = `${window.location.origin}/w/${server.id}?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("공유 링크를 복사했습니다");
    } catch {
      showToast("링크 복사에 실패했습니다");
    }
  };

  const saveSettings = async () => {
    const updated = await updateServer(server.id, { name: settingsName, themeId: settingsTheme });
    if (!updated) {
      showToast("서버 설정을 저장할 수 없습니다");
      return;
    }
    setServerName(updated.name);
    setThemeId(updated.themeId);
    setSettingsOpen(false);
    showToast("서버 설정을 저장했습니다");
  };

  const themeStyle = {
    "--mt-bg": theme.palette.bg,
    "--mt-panel": theme.ui === "dark" ? "rgba(12, 18, 32, 0.88)" : "rgba(255, 255, 255, 0.9)",
    "--mt-text": theme.ui === "dark" ? "#e8f1ff" : "#14203a",
    "--mt-muted": theme.ui === "dark" ? "#8ea3c6" : "#5a6b85",
    "--mt-border": theme.ui === "dark" ? "rgba(120, 180, 255, 0.22)" : "rgba(31, 58, 110, 0.14)",
    "--mt-accent": theme.preview[1],
    "--mt-glow": theme.ui === "dark" ? "0 0 24px rgba(92, 200, 255, 0.35)" : "0 10px 30px rgba(31, 58, 110, 0.12)",
  } as React.CSSProperties;

  if (!authReady) return <div className="mt-root" />;
  if (!kakaoUser)
    return <NicknameLogin onLogin={(nickname) => setKakaoUser(loginAsGuest(nickname, getDeviceId()))} />;

  return (
    <div className="mt-root" style={themeStyle}>
      <canvas
        ref={canvasRef}
        className="mt-canvas"
        onClick={(event) => {
          if (seatedRef.current) standUp();
          const rect = event.currentTarget.getBoundingClientRect();
          const zoom = zoomRef.current;
          const to = {
            x: (camRef.current.x + (event.clientX - rect.left) / zoom) / TILE,
            y: (camRef.current.y + (event.clientY - rect.top) / zoom) / TILE,
          };
          // 클릭한 지점이 포탈이면 그 포탈만 목적지로 두고, 나머지 포탈은 장애물로 돌아간다.
          const clicked = floor.triggers.find((trigger) => {
            const r = trigger.rect;
            return to.x >= r.x && to.x <= r.x + r.w && to.y >= r.y && to.y <= r.y + r.h;
          });
          const avoid = floor.triggers
            .filter((trigger) => trigger !== clicked)
            .map((trigger) => ({
              x: trigger.rect.x - 0.2,
              y: trigger.rect.y - 0.2,
              w: trigger.rect.w + 0.4,
              h: trigger.rect.h + 0.4,
            }));
          const path = findPath(world, { ...playerRef.current }, to, world.desks.length > 0, avoid);
          if (path) {
            pathRef.current = path;
          } else {
            pathRef.current = [];
            showToast("이동할 수 없는 곳입니다");
          }
        }}
      />

      <div className="mt-header">
        <a className="mt-btn mt-back" href="/" aria-label="서버 목록으로">
          ←
        </a>
        <div className="mt-brand">
          <div className="mt-logo" />
          <div>
            <strong>{serverName}</strong>
            <span>
              {floor.label} {floor.name} · {theme.label} · 서버장 {server.owner}
              {owner ? " (나)" : ""}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-top-right">
        <div className="mt-pill" title={netOnline ? "실시간 접속 중" : `실시간 연결 실패: ${netStatus || "알 수 없음"}`}>
          <span className={netOnline ? "mt-dot" : "mt-dot mt-dot-off"} />
          접속 {netCount + 1}명{netOnline ? "" : ` · 오프라인(${netStatus || "?"})`}
        </div>
        <div className="mt-pill" title="접속 중인 멤버">
          멤버 {[profile?.name ?? "나", ...members.map((member) => member.name)].join(", ")}
        </div>
        {owner && (
          <button
            className="mt-btn"
            onClick={() => {
              setSettingsName(serverName);
              setSettingsTheme(themeId);
              setSettingsOpen(true);
            }}
          >
            서버 설정
          </button>
        )}
        <button className="mt-btn" onClick={handleShare}>
          공유
        </button>
        <button
          className="mt-btn"
          onClick={() => {
            setGameStart(null);
            setGameOpen(true);
          }}
        >
          미니게임
        </button>
        <button
          className="mt-btn"
          onClick={() => {
            setMafiaAutoJoin(false);
            setMafiaMounted(true);
            setMafiaMinimized(false);
            sendGameInvite("mafia");
          }}
        >
          마피아
        </button>
        <button className="mt-btn" onClick={() => setSetupOpen(true)}>
          사원증
        </button>
      </div>

      {toast && <div className="mt-toast">{toast}</div>}

      {invites.some((invite) => invite.hostId !== myNetId) && (
        <div className="mt-invites">
          {invites
            .filter((invite) => invite.hostId !== myNetId)
            .map((invite) => {
              const spot = multiSpot(invite.gameId);
              const full = invite.joined.length >= invite.capacity;
              return (
                <div className="mt-invite" key={invite.roomId} data-full={full}>
                  <span className="mt-invite-text">
                    <b>
                      {spot?.emoji ?? "🎮"} {spot?.name ?? invite.gameId} 초대
                    </b>
                    <span>
                      {invite.hostName} 님 · {invite.joined.length}/{invite.capacity}명
                    </span>
                  </span>
                  <button
                    className="mt-btn mt-btn-accent"
                    disabled={full}
                    onClick={() => {
                      // 마피아는 바로 입장하지 않고 참여 여부를 먼저 묻는다.
                      if (invite.gameId === "mafia") setJoinPrompt(invite);
                      else joinInvite(invite.roomId);
                    }}
                  >
                    {full ? "마감" : "참가"}
                  </button>
                  <button className="mt-invite-close" onClick={() => removeInvite(invite.roomId)} aria-label="닫기">
                    ×
                  </button>
                </div>
              );
            })}
        </div>
      )}

      {joinPrompt && (
        <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && setJoinPrompt(null)}>
          <div className="mt-modal mt-join-prompt" role="dialog" aria-modal="true" aria-labelledby="mt-join-title">
            <div className="mt-modal-head">
              <div>
                <h2 id="mt-join-title">🕵️ 마피아 게임 초대</h2>
                <p>
                  {joinPrompt.hostName} 님이 참가자를 모집 중입니다 ({joinPrompt.joined.length}/{joinPrompt.capacity}명)
                  <br />
                  참여하시겠습니까?
                </p>
              </div>
              <button className="mt-close" onClick={() => setJoinPrompt(null)} aria-label="닫기">
                ×
              </button>
            </div>
            <div className="mt-actions">
              <button className="mt-btn" onClick={() => setJoinPrompt(null)}>
                취소
              </button>
              <button
                className="mt-btn mt-btn-accent"
                onClick={() => {
                  const invite = joinPrompt;
                  setJoinPrompt(null);
                  joinInvite(invite.roomId);
                }}
              >
                참여하기
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mt-hint">{hint}</div>

      <div
        className="mt-joystick"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          handlePointer(event);
        }}
        onPointerMove={(event) => {
          if (event.buttons > 0) handlePointer(event);
        }}
        onPointerUp={resetPointer}
        onPointerCancel={resetPointer}
        onPointerLeave={resetPointer}
      >
        <div ref={knobRef} className="mt-joystick-knob" />
      </div>

      <button className="mt-e-btn" onClick={interact}>
        E
      </button>

      {activeGame && (
        <ZonePanel
          key={activeGame}
          zone={gameSpot(activeGame)}
          onClose={() => setActiveGame(null)}
          onStart={(game) => {
            setActiveGame(null);
            setGameStart(game);
            setGameOpen(true);
            if (multiSpot(game)) sendGameInvite(game);
          }}
        />
      )}

      {mafiaMounted && (
        <MafiaGame
          roster={mafiaRoster}
          autoJoin={mafiaAutoJoin}
          minimized={mafiaMinimized}
          onMinimize={() => setMafiaMinimized(true)}
          onExit={() => {
            setMafiaMounted(false);
            setMafiaMinimized(false);
            setMafiaAutoJoin(false);
            mafiaRunningRef.current = false;
            mafiaIdsRef.current = new Set();
            setMafiaRunning(false);
            closeGames();
          }}
          onStatus={(running, ids) => {
            mafiaRunningRef.current = running;
            mafiaIdsRef.current = new Set(ids);
            setMafiaRunning(running);
          }}
        />
      )}
      {mafiaMounted && mafiaMinimized && (
        <button className="mf-restore" onClick={() => setMafiaMinimized(false)}>
          🕵️ 마피아 게임으로 복귀
        </button>
      )}

      {elevatorOpen && (
        <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && setElevatorOpen(false)}>
          <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-elevator-title">
            <div className="mt-modal-head">
              <div>
                <h2 id="mt-elevator-title">🛗 엘리베이터</h2>
                <p>이동할 층을 선택하세요. 계단은 순서대로 이동합니다.</p>
              </div>
              <button className="mt-close" onClick={() => setElevatorOpen(false)} aria-label="닫기">
                ×
              </button>
            </div>
            <div className="mt-elevator-grid">
              {ELEVATOR_FLOORS.map((item) => (
                <button
                  key={item.id}
                  className="mt-elevator-btn"
                  data-active={item.id === floorId}
                  disabled={item.id === floorId}
                  onClick={() => enterFloor(item.id, "elevator")}
                >
                  <b>{item.label}</b>
                  <span>{item.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {infoOpen && (
        <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && setInfoOpen(false)}>
          <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-info-title">
            <div className="mt-modal-head">
              <div>
                <h2 id="mt-info-title">ℹ️ 안내데스크</h2>
                <p>메타타워 층별 안내입니다.</p>
              </div>
              <button className="mt-close" onClick={() => setInfoOpen(false)} aria-label="닫기">
                ×
              </button>
            </div>
            <div className="mt-row">
              <span>1F</span>
              <b>로비 · 안내데스크</b>
            </div>
            <div className="mt-row">
              <span>2F</span>
              <b>오피스 · 탕비실</b>
            </div>
            <div className="mt-row">
              <span>3F</span>
              <b>대표실 · 회의실</b>
            </div>
            <div className="mt-row">
              <span>4F</span>
              <b>실내 게임존</b>
            </div>
            <div className="mt-row">
              <span>R</span>
              <b>풋살장 · 테라스</b>
            </div>
            <div className="mt-actions">
              <button className="mt-btn mt-btn-accent" onClick={() => setInfoOpen(false)}>
                확인
              </button>
            </div>
          </div>
        </div>
      )}

      {deskOpen && (
        <DeskNotePanel
          seat={selfSeatIndex >= 0 ? seatLabel(selfSeatIndex) : "-"}
          name={kakaoUser?.nickname ?? "사원"}
          note={kakaoUser ? deskNotes[kakaoUser.id]?.text ?? "" : ""}
          onSave={saveDeskNote}
          onClose={() => setDeskOpen(false)}
        />
      )}

      {boardOpen && (
        <BoardPanel
          guestbook={guestbook}
          selfName={profile?.name ?? "사원"}
          onAdd={addGuestEntry}
          onClose={() => setBoardOpen(false)}
        />
      )}

      {noticeOpen && (
        <NoticePanel
          notice={notice}
          editable={owner || server.ownerId === "system"}
          onSave={saveNotice}
          onClose={() => setNoticeOpen(false)}
        />
      )}

      {setupOpen && (
        <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && profile && setSetupOpen(false)}>
          <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-setup-title">
            <div className="mt-modal-head">
              <div>
                <h2 id="mt-setup-title">사원증 설정</h2>
                <p>이름과 외형을 정해 주세요. 상의·하의·모자·표정을 바꿀 수 있습니다.</p>
              </div>
              {profile && (
                <button className="mt-close" onClick={() => setSetupOpen(false)} aria-label="닫기">
                  ×
                </button>
              )}
            </div>
            <label className="mt-label" htmlFor="mt-name">
              이름
            </label>
            <input
              id="mt-name"
              className="mt-field"
              value={draftName}
              onChange={(event) => setDraftName(event.target.value.slice(0, 10))}
              placeholder="사원"
              maxLength={10}
            />
            <label className="mt-label" htmlFor="mt-position">
              직책
            </label>
            <select
              id="mt-position"
              className="mt-field"
              value={draftPosition}
              onChange={(event) => setDraftPosition(event.target.value)}
            >
              {POSITIONS.map((position) => (
                <option key={position} value={position}>
                  {position}
                </option>
              ))}
            </select>
            <p className="mt-hint">임원실 쪽지함은 같은 직책(이사·전무·대표)일 때만 열람할 수 있습니다.</p>
            <span className="mt-label">외형</span>
            <div className="mt-preview">
              <CharacterPreview look={draftLook} />
            </div>
            <LookEditor look={draftLook} onChange={setDraftLook} onLocked={showToast} />
            <div className="mt-actions">
              <button className="mt-btn mt-btn-accent" onClick={enterTown}>
                {profile ? "저장하기" : "출근하기"}
              </button>
            </div>
          </div>
        </div>
      )}

      {gameOpen && (
        <GameHub
          key={gameStart ?? "hub"}
          initialGame={gameStart}
          roomId={duelRoom}
          myName={myName}
          opponents={duelOpponents}
          onScore={(score, done) => {
            const roomId = duelRoomRef.current;
            if (!roomId) return;
            netRef.current?.sendDuel({ roomId, id: myNetId, name: myName, score, done, at: Date.now() });
          }}
          onOpenGame={(id) => {
            // 풋살은 옥상 포탈에서 모집한다 — 여기서는 중복 공지를 막는다.
            if (id !== "futsal" && multiSpot(id)) sendGameInvite(id);
          }}
          onClose={closeGames}
        />
      )}

      {settingsOpen && owner && (
        <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && setSettingsOpen(false)}>
          <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-settings-title">
            <div className="mt-modal-head">
              <div>
                <h2 id="mt-settings-title">서버 설정</h2>
                <p>서버 이름과 배경 분위기를 바꿀 수 있습니다. 서버장만 변경할 수 있습니다.</p>
              </div>
              <button className="mt-close" onClick={() => setSettingsOpen(false)} aria-label="닫기">
                ×
              </button>
            </div>

            <label className="mt-label" htmlFor="mt-settings-name">
              서버 이름
            </label>
            <input
              id="mt-settings-name"
              className="mt-field"
              value={settingsName}
              onChange={(event) => setSettingsName(event.target.value.slice(0, 20))}
              maxLength={20}
            />

            <span className="mt-label">배경 분위기</span>
            <ThemePicker
              value={settingsTheme}
              onChange={setSettingsTheme}
              onLocked={(lockedTheme) => showToast(`${lockedTheme.label} 테마는 유료 상품으로 준비 중입니다`)}
            />

            <div className="mt-actions">
              <button className="mt-btn" onClick={() => setSettingsOpen(false)}>
                취소
              </button>
              <button className="mt-btn mt-btn-accent" onClick={saveSettings}>
                저장하기
              </button>
            </div>
          </div>
        </div>
      )}

      {mailboxOpen && (
        <MailboxPanel
          owner={mailboxOpen.owner}
          position={profile?.position ?? "사원"}
          notes={mailboxNotes}
          onAdd={addMailboxNote}
          onDelete={deleteMailboxNote}
          onClose={() => setMailboxOpen(null)}
        />
      )}
    </div>
  );
}

/** 임원실 쪽지함 — 해당 직책만 목록을 열람하고, 누구나 쪽지를 넣을 수 있다. */
function MailboxPanel({
  owner,
  position,
  notes,
  onAdd,
  onDelete,
  onClose,
}: {
  owner: string;
  position: string;
  notes: MailNote[];
  onAdd: (text: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const isOwner = position === owner;

  return (
    <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-mailbox-title">
        <div className="mt-modal-head">
          <div>
            <h2 id="mt-mailbox-title">📮 {owner} 쪽지함</h2>
            <p>
              {isOwner
                ? `나에게 도착한 쪽지 ${notes.length}장`
                : `이 쪽지함은 ${owner} 전용입니다. 남긴 쪽지는 ${owner}만 볼 수 있습니다.`}
            </p>
          </div>
          <button className="mt-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        {isOwner && (
          <div className="mb-list">
            {notes.length === 0 ? (
              <p className="mg-note">아직 도착한 쪽지가 없습니다.</p>
            ) : (
              [...notes].reverse().map((note) => (
                <div className="mb-note" key={note.id}>
                  <div className="mb-note-head">
                    <b>{note.from}</b>
                    <span>{formatMailTime(note.at)}</span>
                  </div>
                  <p>{note.text}</p>
                  <button className="mt-btn mb-del" onClick={() => onDelete(note.id)}>
                    삭제
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        <label className="mt-label" htmlFor="mt-mailbox-text">
          {isOwner ? "쪽지 쓰기" : "쪽지 남기기"}
        </label>
        <textarea
          id="mt-mailbox-text"
          className="mt-field mb-textarea"
          rows={3}
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, 200))}
          placeholder={`${owner}에게 남길 쪽지 (최대 200자)`}
        />
        <div className="mt-actions">
          <button className="mt-btn" onClick={onClose}>
            닫기
          </button>
          <button
            className="mt-btn mt-btn-accent"
            disabled={!text.trim()}
            onClick={() => {
              onAdd(text);
              setText("");
            }}
          >
            쪽지 넣기
          </button>
        </div>
      </div>
    </div>
  );
}

function formatMailTime(at: number) {
  return new Date(at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function outMeasure(context: CanvasRenderingContext2D, text: string) {
  const previous = context.font;
  context.font = "700 11px system-ui, sans-serif";
  const width = context.measureText(text).width;
  context.font = previous;
  return width;
}

/** 좌석 이름표 + 내 자리 한줄 메모 */
function drawSeatLabel(
  context: CanvasRenderingContext2D,
  theme: Theme,
  desk: { x: number; y: number },
  owner: { name: string; self: boolean },
  note?: DeskNote,
  empty = false
) {
  const cx = desk.x * TILE + TILE / 2;
  const cy = desk.y * TILE + TILE / 2;
  const label = owner.name.length > 8 ? `${owner.name.slice(0, 8)}…` : owner.name;
  context.font = "700 9px system-ui, sans-serif";
  const width = context.measureText(label).width;
  context.fillStyle = owner.self ? "#2f6fed" : empty ? "rgba(255,255,255,0.55)" : theme.palette.labelBg;
  context.beginPath();
  context.roundRect(cx - width / 2 - 5, cy - 41, width + 10, 13, 6);
  context.fill();
  if (!owner.self) {
    context.strokeStyle = empty ? "rgba(15,23,42,0.08)" : "rgba(15,23,42,0.12)";
    context.lineWidth = 1;
    context.stroke();
  }
  context.fillStyle = owner.self ? "#ffffff" : empty ? "rgba(71,85,105,0.6)" : theme.palette.labelText;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(label, cx, cy - 34.5);

  if (owner.self) {
    context.strokeStyle = "rgba(47,111,237,0.7)";
    context.lineWidth = 1.6;
    context.setLineDash([3, 3]);
    context.beginPath();
    context.ellipse(cx, cy + 18, 27, 10, 0, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
  }

  if (note?.text) {
    context.save();
    context.translate(cx + 15, cy + 2);
    context.rotate(-0.08);
    context.fillStyle = "#fde68a";
    context.beginPath();
    context.roundRect(-9, -7, 18, 14, 2);
    context.fill();
    context.fillStyle = "rgba(120,80,0,0.5)";
    context.fillRect(-6, -3, 12, 1);
    context.fillRect(-6, 0, 9, 1);
    context.restore();
  }

  context.textBaseline = "top";
  context.textAlign = "left";
}

const PARTITION_COLORS = ["#94a3b8", "#7c8fa8", "#9aa8b8", "#8795a6"];
const SCREEN_COLORS = ["#60a5fa", "#34d399", "#fbbf24", "#a78bfa"];

/** 사무실 좌석 — 파티션 + 책상 + PC + 의자 */
function drawDesk(context: CanvasRenderingContext2D, cx: number, cy: number, variant: number) {
  const tint = variant % 4;

  // 바닥 그림자
  context.fillStyle = "rgba(15, 23, 42, 0.12)";
  context.beginPath();
  context.ellipse(cx, cy + 18, 24, 8, 0, 0, Math.PI * 2);
  context.fill();

  // 파티션 (뒤쪽 낮은 칸막이)
  context.fillStyle = PARTITION_COLORS[tint];
  context.beginPath();
  context.roundRect(cx - 25, cy - 24, 50, 15, 4);
  context.fill();
  context.fillStyle = "rgba(255,255,255,0.22)";
  context.fillRect(cx - 23, cy - 23, 46, 3);
  context.fillStyle = "rgba(15,23,42,0.10)";
  context.fillRect(cx - 23, cy - 11, 46, 2);

  // 책상 상판
  context.fillStyle = "#f8fafc";
  context.beginPath();
  context.roundRect(cx - 23, cy - 8, 46, 21, 4);
  context.fill();
  context.strokeStyle = "rgba(15,23,42,0.16)";
  context.lineWidth = 1;
  context.stroke();

  // 모니터
  context.fillStyle = "#1e293b";
  context.beginPath();
  context.roundRect(cx - 13, cy - 14, 26, 16, 2);
  context.fill();
  context.fillStyle = SCREEN_COLORS[tint];
  context.fillRect(cx - 11, cy - 12, 22, 11);
  context.fillStyle = "rgba(255,255,255,0.35)";
  context.fillRect(cx - 11, cy - 12, 22, 2);
  // 모니터 받침
  context.fillStyle = "#475569";
  context.fillRect(cx - 2, cy + 2, 4, 4);

  // 키보드
  context.fillStyle = "#cbd5e1";
  context.beginPath();
  context.roundRect(cx - 11, cy + 4, 22, 4, 1.5);
  context.fill();

  // 머그컵 / 서류
  if (tint % 2 === 0) {
    context.fillStyle = "#f472b6";
    context.beginPath();
    context.roundRect(cx + 14, cy - 1, 6, 6, 1.5);
    context.fill();
  } else {
    context.fillStyle = "#fbbf24";
    context.fillRect(cx + 13, cy, 7, 5);
    context.fillStyle = "#e2e8f0";
    context.fillRect(cx + 13, cy - 2, 7, 2);
  }

  // 의자
  context.fillStyle = "#334155";
  context.beginPath();
  context.roundRect(cx - 10, cy + 21, 20, 6, 3);
  context.fill();
  context.fillStyle = "#475569";
  context.beginPath();
  context.roundRect(cx - 8, cy + 27, 16, 5, 2.5);
  context.fill();
}

function CharacterPreview({ look }: { look: Look }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(120 * dpr);
    canvas.height = Math.round(140 * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 120, 140);
    drawCharacter(ctx, 60, 100, look, { scale: 2.8 });
  }, [look]);

  return <canvas ref={ref} style={{ width: 120, height: 140 }} aria-label="캐릭터 미리보기" />;
}

function StylePreview({ style, look }: { style: CharacterStyle; look: Look }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(84 * dpr);
    canvas.height = Math.round(104 * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 84, 104);
    drawCharacter(ctx, 42, 92, { ...look, style }, { scale: 2.2 });
  }, [style, look]);

  return <canvas ref={ref} style={{ width: 84, height: 104 }} aria-hidden />;
}

function LookEditor({
  look,
  onChange,
  onLocked,
}: {
  look: Look;
  onChange: (next: Look) => void;
  onLocked: (message: string) => void;
}) {
  const set = (patch: Partial<Look>) => onChange({ ...look, ...patch });

  return (
    <div>
      <span className="mt-label">캐릭터 스타일</span>
      <div className="mt-style-grid">
        {CHARACTER_STYLES.map((item) => (
          <button
            key={item.id}
            type="button"
            className="mt-style-card"
            data-active={look.style === item.id}
            onClick={() => set({ style: item.id })}
            aria-label={`${item.name} 스타일`}
          >
            <StylePreview style={item.id} look={look} />
            <b>{item.name}</b>
            <span>{item.desc}</span>
          </button>
        ))}
      </div>

      <span className="mt-label">피부톤</span>
      <div className="mt-swatches">
        {SKIN_TONES.map((color) => (
          <button
            key={color}
            className="mt-swatch"
            data-active={look.skin === color}
            style={{ background: color }}
            onClick={() => set({ skin: color })}
            aria-label={`피부톤 ${color}`}
          />
        ))}
      </div>

      <span className="mt-label">머리</span>
      <div className="mt-swatches">
        {HAIR_COLORS.map((color) => (
          <button
            key={color}
            className="mt-swatch"
            data-active={look.hair === color}
            style={{ background: color }}
            onClick={() => set({ hair: color })}
            aria-label={`머리색 ${color}`}
          />
        ))}
      </div>
      <div className="mt-chips">
        {HAIR_STYLES.map((name, index) => (
          <button key={name} className="mt-chip" data-active={look.hairStyle === index} onClick={() => set({ hairStyle: index })}>
            {name}
          </button>
        ))}
      </div>

      <span className="mt-label">상의</span>
      <div className="mt-swatches">
        {TOP_COLORS.map((color) => {
          const premium = isPremiumTop(color);
          return (
            <button
              key={color}
              className="mt-swatch"
              data-active={look.top === color}
              data-locked={premium}
              style={{ background: color }}
              onClick={() => {
                if (premium) {
                  onLocked("유료 상의 색상입니다. 출시 후 구매할 수 있어요");
                  return;
                }
                set({ top: color });
              }}
              aria-label={`상의 색 ${color}${premium ? " (유료 예정)" : ""}`}
            />
          );
        })}
      </div>

      <span className="mt-label">하의</span>
      <div className="mt-swatches">
        {BOTTOM_COLORS.map((color) => (
          <button
            key={color}
            className="mt-swatch"
            data-active={look.bottom === color}
            style={{ background: color }}
            onClick={() => set({ bottom: color })}
            aria-label={`하의 색 ${color}`}
          />
        ))}
      </div>

      <span className="mt-label">모자</span>
      <div className="mt-chips">
        {HAT_ITEMS.map((item, index) => (
          <button
            key={item.name}
            className="mt-chip"
            data-active={look.hat === index}
            data-locked={item.premium}
            onClick={() => {
              if (item.premium) {
                onLocked(`${item.name}은(는) 유료 아이템입니다 (${item.price})`);
                return;
              }
              set({ hat: index });
            }}
          >
            {item.name}
            {item.premium && <span className="mt-pro">PRO</span>}
          </button>
        ))}
      </div>

      <span className="mt-label">표정</span>
      <div className="mt-chips">
        {FACE_ITEMS.map((item, index) => (
          <button
            key={item.name}
            className="mt-chip"
            data-active={look.face === index}
            data-locked={item.premium}
            onClick={() => {
              if (item.premium) {
                onLocked(`${item.name}은(는) 유료 아이템입니다 (${item.price})`);
                return;
              }
              set({ face: index });
            }}
          >
            {item.name}
            {item.premium && <span className="mt-pro">PRO</span>}
          </button>
        ))}
      </div>

      <p className="mt-shop-note">PRO 아이템과 일부 색상은 유료 상품으로 준비 중입니다.</p>
    </div>
  );
}

function DeskNotePanel({
  seat,
  name,
  note,
  onSave,
  onClose,
}: {
  seat: string;
  name: string;
  note: string;
  onSave: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(note);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-desk-title">
        <div className="mt-modal-head">
          <div>
            <h2 id="mt-desk-title">🪑 내 자리 {seat}</h2>
            <p>{name}님의 오늘 자리입니다. 자리에 한줄을 남겨 보세요.</p>
          </div>
          <button className="mt-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        <div className="mt-row">
          <span>오늘의 자리</span>
          <b>{seat}</b>
        </div>
        <div className="mt-row">
          <span>이름</span>
          <b>{name}</b>
        </div>

        <label className="mt-label" htmlFor="mt-desk-note">
          한줄 남기기
        </label>
        <input
          id="mt-desk-note"
          className="mt-field"
          value={text}
          onChange={(event) => setText(event.target.value.slice(0, 50))}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              onSave(text);
            }
          }}
          placeholder="예: 오늘도 화이팅!"
          maxLength={50}
        />

        <div className="mt-actions">
          <button className="mt-btn" onClick={onClose}>
            닫기
          </button>
          <button className="mt-btn mt-btn-accent" onClick={() => onSave(text)}>
            저장
          </button>
        </div>
      </div>
    </div>
  );
}

function NoticePanel({
  notice,
  editable,
  onSave,
  onClose,
}: {
  notice: NoticeContent;
  editable: boolean;
  onSave: (title: string, body: string) => void;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(notice.title);
  const [body, setBody] = useState(notice.body);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="mt-modal mt-notice" role="dialog" aria-modal="true" aria-labelledby="mt-notice-title">
        <div className="mt-notice-head">
          <span className="mt-notice-badge">1F 공지</span>
          <div>
            <h2 id="mt-notice-title">📢 {notice.title}</h2>
            <p>로비 좌측 벽 · 시상 안내</p>
          </div>
          <button className="mt-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        {editable ? (
          <div className="mt-notice-form">
            <label className="mt-label" htmlFor="mt-notice-title-input">
              공지 제목
            </label>
            <input
              id="mt-notice-title-input"
              className="mt-field"
              value={title}
              onChange={(event) => setTitle(event.target.value.slice(0, 50))}
              maxLength={50}
              placeholder="예: 12월 우수사원 시상 안내"
            />
            <label className="mt-label" htmlFor="mt-notice-body-input">
              공지 내용
            </label>
            <textarea
              id="mt-notice-body-input"
              className="mt-field mt-notice-textarea"
              value={body}
              onChange={(event) => setBody(event.target.value.slice(0, 800))}
              maxLength={800}
              rows={8}
              placeholder="시상 내용, 일정 등을 적어 주세요."
            />
            <div className="mt-actions">
              <button className="mt-btn" onClick={onClose}>
                취소
              </button>
              <button className="mt-btn mt-btn-accent" onClick={() => onSave(title, body)}>
                공지 저장
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-notice-read">
            <p className="mt-notice-text">{notice.body}</p>
            <p className="mt-board-note">공지는 서버장만 수정할 수 있습니다.</p>
            <div className="mt-actions">
              <button className="mt-btn mt-btn-accent" onClick={onClose}>
                확인
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function BoardPanel({
  guestbook,
  selfName,
  onAdd,
  onClose,
}: {
  guestbook: GuestEntry[];
  selfName: string;
  onAdd: (text: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = () => {
    onAdd(text);
    setText("");
  };

  return (
    <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="mt-modal mt-board" role="dialog" aria-modal="true" aria-labelledby="mt-board-title">
        <div className="mt-modal-head">
          <div>
            <h2 id="mt-board-title">📋 안내 게시판</h2>
            <p>대표실 앞 · 방명록을 남겨보세요.</p>
          </div>
          <button className="mt-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        <div>
            <div className="mt-board-form">
              <input
                value={text}
                onChange={(event) => setText(event.target.value.slice(0, 80))}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    submit();
                  }
                }}
                placeholder={`${selfName}님의 방명록 한마디`}
                maxLength={80}
              />
              <button className="mt-btn mt-btn-accent" onClick={submit} disabled={!text.trim()}>
                등록
              </button>
            </div>
            <div className="mt-board-list">
              {guestbook.length === 0 ? (
                <p className="mt-board-empty">아직 방명록이 없습니다. 첫 글을 남겨 보세요.</p>
              ) : (
                guestbook.map((entry) => (
                  <div key={entry.id} className="mt-board-entry">
                    <div>
                      <b>{entry.name}</b>
                      <span>{new Date(entry.at).toLocaleDateString("ko-KR", { month: "2-digit", day: "2-digit" })}</span>
                    </div>
                    <p>{entry.text}</p>
                  </div>
                ))
              )}
            </div>
          </div>
      </div>
    </div>
  );
}

function ZonePanel({
  zone,
  onClose,
  onStart,
}: {
  zone: ReturnType<typeof gameSpot>;
  onClose: () => void;
  onStart: (game: GameId) => void;
}) {
  const best = readBest(zone.game);
  const gameHint = GAMES.find((game) => game.id === zone.game)?.hint;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-zone-title">
        <div className="mt-modal-head">
          <div>
            <h2 id="mt-zone-title">
              {zone.emoji} {zone.name} 준비
            </h2>
            <p>{zone.desc}</p>
          </div>
          <button className="mt-close" onClick={onClose} aria-label="닫기">
            ×
          </button>
        </div>

        <div className="mt-row">
          <span>종목</span>
          <b>{zone.name}</b>
        </div>
        <div className="mt-row">
          <span>최고 기록</span>
          <b>{best ? best : "기록 없음"}</b>
        </div>
        <div className="mt-row">
          <span>조작</span>
          <b>{gameHint ?? "-"}</b>
        </div>
        <div className="mt-actions">
          <button className="mt-btn" onClick={onClose}>
            닫기
          </button>
          <button className="mt-btn mt-btn-accent" onClick={() => onStart(zone.game)}>
            {zone.action} →
          </button>
        </div>
      </div>
    </div>
  );
}
