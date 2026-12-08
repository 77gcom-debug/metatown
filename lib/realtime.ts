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

export type WorldNet = {
  /** 내 상태를 갱신한다. 위치는 broadcast, 신원은 9초에 한 번 Presence로 나간다. */
  update: (state: Omit<NetPlayerState, "id">) => void;
  sendWave: () => void;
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
