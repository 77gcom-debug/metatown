// 메타타운 실시간 접속 — 신원/접속 상태는 Presence로, 위치는 broadcast로 주고받는다.
// (Presence는 분당 메시지 제한이 있어 위치 갱신을 실으면 채널이 닫힌다)
import { supabase } from "./supabase";
import type { Look } from "./look";

export type NetStatus = "" | "busy" | "away";

export type NetPlayerState = {
  id: string;
  name: string;
  floorId: string;
  x: number;
  y: number;
  look: Look;
  bubble?: string;
  /** 창을 벗어나면 busy, 30초 이상이면 away */
  status?: NetStatus;
};

/** 위치 브로드캐스트 — 신원과 무관하게 자주 보낼 수 있는 부분만 담는다. */
export type NetPos = {
  id: string;
  x: number;
  y: number;
  floorId: string;
  status: NetStatus;
};

/** 전체 공지 초대 — 2인 이상 미니게임을 시작할 때 모든 화면에 띄운다. */
export type InviteNotice = {
  roomId: string;
  /** GameId 또는 "mafia" */
  gameId: string;
  hostId: string;
  hostName: string;
  /** 방장을 포함한 정원 */
  capacity: number;
  floorId: string;
  /** 참가자가 순간이동할 좌표 */
  x: number;
  y: number;
  expiresAt: number;
};

export type InviteJoin = { roomId: string; id: string; name: string };

/** 대전 동기화 — 같은 방 참가자끼리 현재 점수를 공유한다. */
export type DuelScore = {
  roomId: string;
  id: string;
  name: string;
  score: number;
  done: boolean;
  at: number;
};

export type WorldNet = {
  /** 내 상태를 갱신한다. 위치는 broadcast, 신원은 9초에 한 번 Presence로 나간다. */
  update: (state: Omit<NetPlayerState, "id">) => void;
  sendWave: () => void;
  /** 전체 공지 초대를 띄운다. */
  sendInvite: (invite: InviteNotice) => void;
  /** 모집을 닫는다. (정원 마감·게임 종료) */
  cancelInvite: (roomId: string, reason?: "full" | "closed") => void;
  /** 초대에 참가했음을 알린다. */
  sendJoin: (roomId: string, name: string) => void;
  /** 같은 방 참가자에게 내 점수를 보낸다. */
  sendDuel: (score: DuelScore) => void;
  /** 창을 닫을 때 즉시 접속 해제한다. */
  leave: () => void;
  close: () => void;
};

const POS_INTERVAL_MS = 250;
const PRESENCE_INTERVAL_MS = 9000;

/** Supabase가 연결되지 않았으면 null을 돌려주고, 호출부는 로컬 모드로 동작한다. */
export function connectWorldNet(options: {
  serverId: string;
  userId: string;
  onPlayers: (players: NetPlayerState[]) => void;
  onPos: (pos: NetPos) => void;
  onWave: (id: string) => void;
  onStatus?: (online: boolean, status?: string) => void;
  onInvite?: (invite: InviteNotice) => void;
  onInviteJoin?: (join: InviteJoin) => void;
  onInviteCancel?: (roomId: string, reason: string) => void;
  onDuel?: (score: DuelScore) => void;
}): WorldNet | null {
  if (!supabase) {
    options.onStatus?.(false, "NO_CLIENT");
    return null;
  }
  const channel = supabase.channel(`metatown:${options.serverId}`, {
    config: { presence: { key: options.userId } },
  });
  // 소켓이 붙기 전에는 보내지 않는다.
  let connected = false;
  // close() 이후 늦게 도착하는 상태 콜백을 무시한다.
  let closed = false;
  let lastState: Omit<NetPlayerState, "id"> | null = null;
  let lastPosAt = 0;
  let lastPresenceAt = 0;

  const trackPresence = (force = false) => {
    if (!connected || closed || !lastState) return;
    const now = performance.now();
    if (!force && now - lastPresenceAt < PRESENCE_INTERVAL_MS) return;
    lastPresenceAt = now;
    void channel.track({ ...lastState, id: options.userId });
  };

  channel
    .on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<Omit<NetPlayerState, "id">>();
      const players: NetPlayerState[] = [];
      for (const [key, metas] of Object.entries(state)) {
        if (key === options.userId) continue;
        const meta = metas[metas.length - 1];
        if (!meta) continue;
        players.push({ ...meta, id: key });
      }
      options.onPlayers(players);
    })
    .on("broadcast", { event: "pos" }, (message) => {
      const payload = message?.payload as NetPos | undefined;
      if (!payload?.id || payload.id === options.userId) return;
      options.onPos(payload);
    })
    .on("broadcast", { event: "wave" }, (message) => {
      const payload = message?.payload as { id?: string } | undefined;
      if (!payload?.id || payload.id === options.userId) return;
      options.onWave(payload.id);
    })
    .on("broadcast", { event: "invite" }, (message) => {
      const payload = message?.payload as InviteNotice | undefined;
      if (!payload?.roomId || payload.hostId === options.userId) return;
      options.onInvite?.(payload);
    })
    .on("broadcast", { event: "invite-join" }, (message) => {
      const payload = message?.payload as InviteJoin | undefined;
      if (!payload?.roomId || payload.id === options.userId) return;
      options.onInviteJoin?.(payload);
    })
    .on("broadcast", { event: "invite-cancel" }, (message) => {
      const payload = message?.payload as { roomId?: string; reason?: string } | undefined;
      if (!payload?.roomId) return;
      options.onInviteCancel?.(payload.roomId, payload.reason ?? "");
    })
    .on("broadcast", { event: "duel" }, (message) => {
      const payload = message?.payload as DuelScore | undefined;
      if (!payload?.roomId || payload.id === options.userId) return;
      options.onDuel?.(payload);
    })
    .subscribe((status) => {
      if (closed) return;
      connected = status === "SUBSCRIBED";
      options.onStatus?.(connected, status);
      if (connected) {
        lastPresenceAt = 0;
        trackPresence(true);
      }
    });

  return {
    update: (state) => {
      lastState = state;
      if (!connected || closed) return;
      const now = performance.now();
      if (now - lastPosAt >= POS_INTERVAL_MS) {
        lastPosAt = now;
        void channel.send({
          type: "broadcast",
          event: "pos",
          payload: { id: options.userId, x: state.x, y: state.y, floorId: state.floorId, status: state.status ?? "" },
        });
      }
      trackPresence();
    },
    sendWave: () => {
      if (!connected || closed) return;
      void channel.send({ type: "broadcast", event: "wave", payload: { id: options.userId } });
    },
    sendInvite: (invite) => {
      if (!connected || closed) return;
      void channel.send({ type: "broadcast", event: "invite", payload: invite });
    },
    cancelInvite: (roomId, reason = "closed") => {
      if (!connected || closed) return;
      void channel.send({ type: "broadcast", event: "invite-cancel", payload: { roomId, reason } });
    },
    sendJoin: (roomId, name) => {
      if (!connected || closed) return;
      void channel.send({ type: "broadcast", event: "invite-join", payload: { roomId, id: options.userId, name } });
    },
    sendDuel: (score) => {
      if (!connected || closed) return;
      void channel.send({ type: "broadcast", event: "duel", payload: { ...score, id: options.userId } });
    },
    leave: () => {
      if (!connected || closed) return;
      void channel.untrack();
    },
    close: () => {
      closed = true;
      connected = false;
      void supabase?.removeChannel(channel);
    },
  };
}
