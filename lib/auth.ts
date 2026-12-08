// 카카오 로그인 세션 (이 기기에 저장)
export type KakaoUser = {
  id: string;
  nickname: string;
  provider: "kakao" | "demo";
};

const USER_KEY = "metatown:kakao-user";

export function readKakaoUser(): KakaoUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<KakaoUser>;
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.nickname !== "string") return null;
    // 예전 카카오 데모 체험 세션은 더 이상 쓰지 않는다.
    if (parsed.nickname === "카카오 체험 유저" || parsed.id.startsWith("demo-")) {
      localStorage.removeItem(USER_KEY);
      return null;
    }
    return {
      id: parsed.id,
      nickname: parsed.nickname,
      provider: parsed.provider === "kakao" ? "kakao" : "demo",
    };
  } catch {
    return null;
  }
}

export function saveKakaoUser(user: KakaoUser) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  } catch {
    /* 저장 실패 무시 */
  }
}

export function clearKakaoUser() {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(USER_KEY);
  } catch {
    /* 삭제 실패 무시 */
  }
}

/** 닉네임만으로 입장하는 게스트 세션을 만든다. (id는 기기 식별자) */
export function loginAsGuest(nickname: string, id: string): KakaoUser {
  const user: KakaoUser = {
    id,
    nickname: nickname.trim().slice(0, 10) || "게스트",
    provider: "demo",
  };
  saveKakaoUser(user);
  return user;
}

/**
 * 카카오 콜백 쿼리(?kakao=ok|demo|error&name=...&id=...)를 처리하고 주소를 정리한다.
 * 로그인 성공 시 사용자 정보를 저장해 반환한다.
 */
export function consumeKakaoRedirect(): { user: KakaoUser | null; error: boolean } {
  if (typeof window === "undefined") return { user: null, error: false };
  const url = new URL(window.location.href);
  const status = url.searchParams.get("kakao");
  let user = readKakaoUser();
  let error = false;

  if (status === "ok") {
    user = {
      id: url.searchParams.get("id") || "kakao",
      nickname: url.searchParams.get("name") || "카카오 유저",
      provider: "kakao",
    };
    saveKakaoUser(user);
  } else if (status === "error") {
    error = true;
  }

  if (status) {
    for (const key of ["kakao", "name", "id", "next"]) url.searchParams.delete(key);
    const search = url.searchParams.toString();
    window.history.replaceState({}, "", `${url.pathname}${search ? `?${search}` : ""}${url.hash}`);
  }

  return { user, error };
}
