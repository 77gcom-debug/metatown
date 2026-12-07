import { NextResponse } from "next/server";

// 카카오 인가 코드 → 토큰 → 프로필 조회 후 세션 쿼리로 되돌린다.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const cookieHeader = request.headers.get("cookie") || "";
  const savedState = cookieHeader.match(/(?:^|;\s*)metatown_kakao_state=([^;]+)/)?.[1];
  const savedNext = cookieHeader.match(/(?:^|;\s*)metatown_kakao_next=([^;]+)/)?.[1];
  const rawNext = savedNext ? decodeURIComponent(savedNext) : "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";

  const clientId = process.env.KAKAO_REST_API_KEY;
  const clientSecret = process.env.KAKAO_CLIENT_SECRET;
  const redirectUri = process.env.KAKAO_REDIRECT_URI || `${origin}/api/auth/kakao/callback`;

  const fail = () => {
    const dest = new URL(next, origin);
    dest.searchParams.set("kakao", "error");
    const response = NextResponse.redirect(dest.toString());
    response.cookies.delete("metatown_kakao_state");
    response.cookies.delete("metatown_kakao_next");
    return response;
  };

  if (!code || !state || !savedState || state !== savedState || !clientId) return fail();

  try {
    const tokenRes = await fetch("https://kauth.kakao.com/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        redirect_uri: redirectUri,
        code,
        ...(clientSecret ? { client_secret: clientSecret } : {}),
      }),
    });
    if (!tokenRes.ok) return fail();

    const token = (await tokenRes.json()) as { access_token?: string };
    if (!token.access_token) return fail();

    const meRes = await fetch("https://kapi.kakao.com/v2/user/me", {
      headers: { Authorization: `Bearer ${token.access_token}` },
    });
    if (!meRes.ok) return fail();

    const me = (await meRes.json()) as { id?: number; kakao_account?: { profile?: { nickname?: string } } };
    const nickname = me.kakao_account?.profile?.nickname || `카카오 ${me.id ?? "유저"}`;

    const dest = new URL(next, origin);
    dest.searchParams.set("kakao", "ok");
    dest.searchParams.set("id", String(me.id ?? "kakao"));
    dest.searchParams.set("name", nickname);
    const response = NextResponse.redirect(dest.toString());
    response.cookies.delete("metatown_kakao_state");
    response.cookies.delete("metatown_kakao_next");
    return response;
  } catch {
    return fail();
  }
}
