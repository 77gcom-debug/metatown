// 메타타운 실시간 접속 — Supabase Realtime broadcast로 위치/채팅을 주고받는다.
// (Presence 대신 broadcast + 하트비트를 써서 상태 저장 없이 가볍게 동작한다.)
import { supabase } from "./supabase";
import type { Look } from "./look";

export type NetPlayerState = {
  id: string;
  name: string;
  floorId: string;
  x: number;
  y: number;
  look: Look;
  bubble?: string;
};

export type NetChatMessage = {
  id: string;
  name: string;
  color: string;
  text: string;
};

export type WorldNet = {
  /** 내 캐릭터 상태를 다른 접속자에게 알린다. */
  sendState: (state: Omit<NetPlayerState, "id">) => void;
  /** 채팅을 다른 접속자에게 보낸다. */
  sendChat: (message: Omit<NetChatMessage, "id">) => void;
  close: () => void;
};

/** Supabase가 연결되지 않았으면 null을 돌려주고, 호출부는 로컬(봇) 모드로 동작한다. */
export function connectWorldNet(options: {
  serverId: string;
  userId: string;
  onPlayer: (player: NetPlayerState) => void;
  onChat: (message: NetChatMessage) => void;
  onStatus?: (online: boolean) => void;
}): WorldNet | null {
  if (!supabase) return null;
  const channel = supabase.channel(`metatown:${options.serverId}`, {
    config: { broadcast: { self: false } },
  });
  // 소켓이 붙기 전에는 보내지 않는다. (REST 폴백으로 메시지가 새는 것을 막는다)
  let connected = false;

  channel
    .on("broadcast", { event: "pos" }, (message) => {
      const payload = message?.payload as NetPlayerState | undefined;
      if (!payload || payload.id === options.userId) return;
      options.onPlayer(payload);
    })
    .on("broadcast", { event: "chat" }, (message) => {
      const payload = message?.payload as NetChatMessage | undefined;
      if (!payload || payload.id === options.userId) return;
      options.onChat(payload);
    })
    .subscribe((status) => {
      connected = status === "SUBSCRIBED";
      options.onStatus?.(connected);
    });

  return {
    sendState: (state) => {
      if (!connected) return;
      void channel.send({ type: "broadcast", event: "pos", payload: { ...state, id: options.userId } });
    },
    sendChat: (message) => {
      if (!connected) return;
      void channel.send({ type: "broadcast", event: "chat", payload: { ...message, id: options.userId } });
    },
    close: () => {
      connected = false;
      void supabase?.removeChannel(channel);
    },
  };
}
