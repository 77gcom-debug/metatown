// 메타버스 서버(월드) 목록 — Supabase가 연결되면 클라우드, 아니면 이 기기에 저장한다.
import { THEMES } from "./themes";
import { readKakaoUser } from "./auth";
import { cloudDeleteServer, cloudInsertServer, cloudListServers, cloudUpdateServer } from "./cloud";

export type ServerInfo = {
  id: string;
  name: string;
  themeId: string;
  owner: string;
  ownerId: string;
  createdAt: number;
  /** 공유 링크로 들어와 로컬에 저장되지 않은 서버 */
  shared?: boolean;
};

const SERVERS_KEY = "metatown:servers:v1";
const DEVICE_KEY = "metatown:device";
const PROFILE_KEY = "metatown:profile";

const SEED_SERVERS: ServerInfo[] = [
  {
    id: "seed-office",
    name: "메타 오피스",
    themeId: "office",
    owner: "오마이타운",
    ownerId: "system",
    createdAt: 1764000000000,
  },
  {
    id: "seed-cafe",
    name: "별빛 카페",
    themeId: "cafe",
    owner: "카페지기",
    ownerId: "system",
    createdAt: 1764000100000,
  },
  {
    id: "seed-night",
    name: "네온 시티",
    themeId: "night",
    owner: "네온시티",
    ownerId: "system",
    createdAt: 1764000200000,
  },
];

export function getDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = `dev-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "dev-anon";
  }
}

/** 로그인한 카카오 사용자 ID를 우선 사용하고, 없으면 기기 ID를 쓴다. */
export function currentOwnerId(): string {
  return readKakaoUser()?.id ?? getDeviceId();
}

export function readProfileName(): string {
  if (typeof window === "undefined") return "";
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return "";
    const parsed = JSON.parse(raw) as { name?: string };
    return typeof parsed?.name === "string" ? parsed.name : "";
  } catch {
    return "";
  }
}

export function newServerId() {
  return `srv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function readServers(): ServerInfo[] {
  if (typeof window === "undefined") return SEED_SERVERS;
  let stored: ServerInfo[] = [];
  try {
    const raw = localStorage.getItem(SERVERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) stored = parsed.filter((item) => item && typeof item.id === "string");
    }
  } catch {
    /* 손상된 저장값은 무시 */
  }
  const ids = new Set(stored.map((server) => server.id));
  const seeds = SEED_SERVERS.filter((server) => !ids.has(server.id));
  return [...stored, ...seeds].sort((a, b) => b.createdAt - a.createdAt);
}

/** Supabase가 연결되어 있으면 클라우드 목록을, 아니면 로컬 목록을 돌려준다. */
export async function loadServers(): Promise<ServerInfo[]> {
  const remote = await cloudListServers();
  if (!remote) return readServers();
  if (remote.length > 0) return remote;

  // 클라우드가 비어 있으면 기본 서버 3개를 한 번만 생성한다.
  await Promise.all(SEED_SERVERS.map((seed) => cloudInsertServer(seed)));
  const seeded = await cloudListServers();
  return seeded && seeded.length > 0 ? seeded : SEED_SERVERS;
}

function persist(list: ServerInfo[]) {
  const own = list.filter((server) => !server.shared && server.ownerId !== "system");
  try {
    localStorage.setItem(SERVERS_KEY, JSON.stringify(own));
  } catch {
    /* 저장 실패는 무시 */
  }
}

export async function createServer(input: {
  name: string;
  themeId: string;
  owner: string;
  ownerId?: string;
}): Promise<ServerInfo> {
  const server: ServerInfo = {
    id: newServerId(),
    name: input.name.trim().slice(0, 20) || "새 서버",
    themeId: input.themeId,
    owner: input.owner.trim().slice(0, 12) || "서버장",
    ownerId: input.ownerId || currentOwnerId(),
    createdAt: Date.now(),
  };
  const list = readServers();
  persist([server, ...list]);
  await cloudInsertServer(server);
  return server;
}

export function getLocalServer(id: string): ServerInfo | null {
  return readServers().find((server) => server.id === id) ?? null;
}

/** 이 기기에 없으면 Supabase에서 서버를 찾는다. */
export async function loadServer(id: string): Promise<ServerInfo | null> {
  const local = getLocalServer(id);
  if (local) return local;
  const remote = await cloudListServers();
  return remote?.find((server) => server.id === id) ?? null;
}

export async function updateServer(
  id: string,
  patch: Partial<Pick<ServerInfo, "name" | "themeId">>
): Promise<ServerInfo | null> {
  const list = await loadServers();
  const target = list.find((server) => server.id === id);
  if (!target || target.ownerId !== currentOwnerId()) return null;
  if (typeof patch.name === "string" && patch.name.trim()) target.name = patch.name.trim().slice(0, 20);
  if (typeof patch.themeId === "string" && THEMES.some((theme) => theme.id === patch.themeId)) {
    target.themeId = patch.themeId;
  }
  persist(list);
  await cloudUpdateServer(id, { name: target.name, themeId: target.themeId });
  return target;
}

export async function deleteServer(id: string) {
  const me = currentOwnerId();
  const list = await loadServers();
  const target = list.find((server) => server.id === id);
  if (!target || target.ownerId !== me) return;
  persist(list.filter((server) => server.id !== id));
  await cloudDeleteServer(id);
}

export function isOwner(server: ServerInfo) {
  return !server.shared && server.ownerId === currentOwnerId();
}

export function shareQuery(server: ServerInfo) {
  const params = new URLSearchParams({
    n: server.name,
    t: server.themeId,
    o: server.owner,
  });
  return `?${params.toString()}`;
}

export function serverFromShare(id: string, search: URLSearchParams): ServerInfo | null {
  const name = search.get("n");
  const themeId = search.get("t");
  if (!id || !name || !themeId) return null;
  return {
    id,
    name: name.slice(0, 20),
    themeId,
    owner: (search.get("o") || "서버장").slice(0, 12),
    ownerId: "remote",
    createdAt: 0,
    shared: true,
  };
}
