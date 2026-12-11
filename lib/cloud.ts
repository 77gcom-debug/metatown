import { supabase } from "./supabase";
import type { ServerInfo } from "./servers";
import type { KakaoUser } from "./auth";

export type CloudGuest = { id: string; name: string; text: string; at: number; authorId?: string };
export type CloudDeskNote = { text: string; date: string };
export type CloudNotice = { title: string; body: string; updatedAt: number };
export type CloudMailNote = { id: string; room: string; owner: string; from: string; text: string; at: number };

type ServerRow = {
  id: string;
  name: string;
  theme_id: string;
  owner: string;
  owner_id: string;
  created_at: string | null;
};
type GuestRow = { id: string; author_name: string; text: string; created_at: string | null };
type RankRow = { nickname: string; count: number };
type DeskRow = { member_id: string; text: string; seat_date: string | null };
type NoticeRow = { title: string; body: string; updated_at: string | null };
type MailRow = { id: string; room: string; owner: string; author_name: string; text: string; created_at: string | null };

const warn = (label: string, message: string) => console.warn(`[supabase] ${label}: ${message}`);
const toMs = (iso: string | null) => (iso ? new Date(iso).getTime() : Date.now());

export async function cloudListServers(): Promise<ServerInfo[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("servers").select("*").order("created_at", { ascending: false });
  if (error) {
    warn("servers list", error.message);
    return null;
  }
  return (data as ServerRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    themeId: row.theme_id,
    owner: row.owner,
    ownerId: row.owner_id,
    createdAt: toMs(row.created_at),
    shared: false,
  }));
}

export async function cloudInsertServer(server: ServerInfo): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("servers").insert({
    id: server.id,
    name: server.name,
    theme_id: server.themeId,
    owner: server.owner,
    owner_id: server.ownerId,
    shared: false,
    created_at: new Date(server.createdAt).toISOString(),
  });
  if (error) {
    warn("server insert", error.message);
    return false;
  }
  return true;
}

export async function cloudUpdateServer(
  id: string,
  patch: Partial<Pick<ServerInfo, "name" | "themeId">>
): Promise<boolean> {
  if (!supabase) return false;
  const row: Record<string, string> = {};
  if (typeof patch.name === "string") row.name = patch.name;
  if (typeof patch.themeId === "string") row.theme_id = patch.themeId;
  if (Object.keys(row).length === 0) return false;
  const { error } = await supabase.from("servers").update(row).eq("id", id);
  if (error) {
    warn("server update", error.message);
    return false;
  }
  return true;
}

export async function cloudDeleteServer(id: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("servers").delete().eq("id", id);
  if (error) {
    warn("server delete", error.message);
    return false;
  }
  return true;
}

export async function cloudListGuestbook(): Promise<CloudGuest[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("guestbook")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) {
    warn("guestbook list", error.message);
    return null;
  }
  return (data as GuestRow[]).map((row) => ({
    id: row.id,
    name: row.author_name,
    text: row.text,
    at: toMs(row.created_at),
  }));
}

export async function cloudAddGuest(entry: CloudGuest): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("guestbook").insert({
    id: entry.id,
    author_id: entry.authorId ?? null,
    author_name: entry.name,
    text: entry.text,
    created_at: new Date(entry.at).toISOString(),
  });
  if (error) {
    warn("guestbook insert", error.message);
    return false;
  }
  return true;
}

export async function cloudChatRank(): Promise<Record<string, number> | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("chat_rank")
    .select("nickname,count")
    .order("count", { ascending: false });
  if (error) {
    warn("chat rank", error.message);
    return null;
  }
  const map: Record<string, number> = {};
  for (const row of data as RankRow[]) map[row.nickname] = row.count;
  return map;
}

export async function cloudBumpChat(memberId: string, nickname: string) {
  if (!supabase) return;
  const { error } = await supabase.rpc("bump_chat", { p_member_id: memberId, p_nickname: nickname });
  if (error) warn("chat bump", error.message);
}

export async function cloudDeskNotes(): Promise<Record<string, CloudDeskNote> | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("desk_notes").select("member_id,text,seat_date");
  if (error) {
    warn("desk notes", error.message);
    return null;
  }
  const map: Record<string, CloudDeskNote> = {};
  for (const row of data as DeskRow[]) map[row.member_id] = { text: row.text, date: row.seat_date ?? "" };
  return map;
}

export async function cloudSaveDeskNote(memberId: string, nickname: string, text: string, date: string) {
  if (!supabase) return;
  const { error } = await supabase.from("desk_notes").upsert(
    {
      member_id: memberId,
      nickname,
      text,
      seat_date: date,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "member_id" }
  );
  if (error) warn("desk note save", error.message);
}

export async function cloudUpsertMember(user: KakaoUser) {
  if (!supabase) return;
  const { error } = await supabase.from("members").upsert(
    {
      id: user.id,
      nickname: user.nickname,
      provider: user.provider,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
  if (error) warn("member upsert", error.message);
}

export async function cloudGetNotice(serverId: string): Promise<CloudNotice | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("notices")
    .select("title,body,updated_at")
    .eq("server_id", serverId)
    .maybeSingle();
  if (error) {
    warn("notice get", error.message);
    return null;
  }
  if (!data) return null;
  const row = data as NoticeRow;
  return { title: row.title, body: row.body, updatedAt: toMs(row.updated_at) };
}

export async function cloudSaveNotice(serverId: string, title: string, body: string) {
  if (!supabase) return;
  const { error } = await supabase.from("notices").upsert(
    { server_id: serverId, title, body, updated_at: new Date().toISOString() },
    { onConflict: "server_id" }
  );
  if (error) warn("notice save", error.message);
}

export async function cloudListMailNotes(room: string): Promise<CloudMailNote[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("mailbox_notes")
    .select("*")
    .eq("room", room)
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) {
    warn("mailbox list", error.message);
    return null;
  }
  return (data as MailRow[]).map((row) => ({
    id: row.id,
    room: row.room,
    owner: row.owner,
    from: row.author_name,
    text: row.text,
    at: toMs(row.created_at),
  }));
}

export async function cloudAddMailNote(note: CloudMailNote): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.from("mailbox_notes").insert({
    id: note.id,
    room: note.room,
    owner: note.owner,
    author_name: note.from,
    text: note.text,
    created_at: new Date(note.at).toISOString(),
  });
  if (error) {
    warn("mailbox insert", error.message);
    return false;
  }
  return true;
}

export async function cloudDeleteMailNote(id: string) {
  if (!supabase) return;
  const { error } = await supabase.from("mailbox_notes").delete().eq("id", id);
  if (error) warn("mailbox delete", error.message);
}
