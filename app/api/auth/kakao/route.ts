import { NextResponse } from "next/server";
import crypto from "crypto";

// 카카오 로그인 시작 — 키가 없으면 데모 로그인으로 넘긴다.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const rawNext = url.searchParams.get("next") || "/";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/";
  const clientId = process.env.KAKAO_REST_API_KEY;
  const redirectUri = process.env.KAKAO_REDIRECT_URI || `${origin}/api/auth/kakao/callback`;

  if (!clientId) {
    const dest = new URL(next, origin);
    dest.searchParams.set("kakao", "demo");
    return NextResponse.redirect(dest.toString());
  }

  const state = crypto.randomBytes(12).toString("hex");
  const authorize = new URL("https://kauth.kakao.com/oauth/authorize");
  authorize.searchParams.set("client_id", clientId);
  authorize.searchParams.set("redirect_uri", redirectUri);
  authorize.searchParams.set("response_type", "code");
  authorize.searchParams.set("state", state);

  const response = NextResponse.redirect(authorize.toString());
  const cookieOptions = { httpOnly: true, sameSite: "lax" as const, path: "/", maxAge: 600 };
  response.cookies.set("metatown_kakao_state", state, cookieOptions);
  response.cookies.set("metatown_kakao_next", encodeURIComponent(next), cookieOptions);
  return response;
}
