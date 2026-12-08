import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

/** Supabase 환경변수가 있으면 클라우드 모드, 없으면 이 기기 저장 모드로 동작한다. */
export const supabase: SupabaseClient | null =
  url && anonKey
    ? createClient(url, anonKey, {
        // 백그라운드 탭에서 타이머가 느려져도 실시간 접속이 끊기지 않게 짧게 유지한다.
        realtime: { heartbeatIntervalMs: 10000 },
      })
    : null;
export const isCloud = Boolean(supabase);
