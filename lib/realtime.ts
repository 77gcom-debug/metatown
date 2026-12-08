// 메타타운 실시간 접속 — Supabase Realtime Presence로 접속자 상태를 공유하고,
// 채팅/손흔들기는 broadcast로 주고받는다.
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

export type WorldNet = {
  /** 내 캐릭터 상태(위치·층·상태)를 Presence로 갱신한다. */
  update: (state: Omit<NetPlayerState, "id">) => void;
  sendWave: () => void;
  /** 창을 닫을 때 즉시 접속 해제한다. */
  leave: () => void;
  close: () => void;
};

/** Supabase가 연결되지 않았으면 null을 돌려주고, 호출부는 로컬 모드로 동작한다. */
export function connectWorldNet(options: {
  serverId: string;
  userId: string;
  onPlayers: (players: NetPlayerState[]) => void;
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
  const tag = `${options.serverId}/${options.userId.slice(-4)}`;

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
    .on("broadcast", { event: "wave" }, (message) => {
      const payload = message?.payload as { id?: string } | undefined;
      if (!payload?.id || payload.id === options.userId) return;
      options.onWave(payload.id);
    })
    .subscribe((status) => {
      if (closed) return;
      console.log(`[net ${tag}] subscribe`, status);
      connected = status === "SUBSCRIBED";
      options.onStatus?.(connected, status);
    });

  return {
    update: (state) => {
      if (!connected || closed) return;
      void channel.track({ ...state, id: options.userId }).then((res) => {
        if (res !== "ok") console.warn(`[net ${tag}] track`, res);
      });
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
      console.log(`[net ${tag}] close()`);
      closed = true;
      connected = false;
      void supabase?.removeChannel(channel);
    },
  };
}
