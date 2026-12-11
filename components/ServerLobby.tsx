"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getTheme } from "@/lib/themes";
import { getDeviceId, isOwner, loadServers, shareQuery, type ServerInfo } from "@/lib/servers";
import NicknameLogin from "./NicknameLogin";
import { clearKakaoUser, consumeKakaoRedirect, loginAsGuest, type KakaoUser } from "@/lib/auth";
import { cloudUpsertMember } from "@/lib/cloud";
import { isCloud } from "@/lib/supabase";

export default function ServerLobby() {
  const router = useRouter();
  const [servers, setServers] = useState<ServerInfo[]>([]);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<KakaoUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loginError, setLoginError] = useState(false);
  const [toast, setToast] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2200);
  };

  useEffect(() => {
    let alive = true;
    const { user: loggedIn, error } = consumeKakaoRedirect();
    setUser(loggedIn);
    setLoginError(error);
    setAuthReady(true);
    if (loggedIn) void cloudUpsertMember(loggedIn);
    void loadServers().then((list) => {
      if (!alive) return;
      setServers(list);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // '입장' 클릭 직후 바로 화면이 뜨도록 월드 라우트를 미리 받아둔다.
  useEffect(() => {
    for (const server of servers) router.prefetch(`/w/${server.id}`);
  }, [router, servers]);

  const handleLogout = () => {
    clearKakaoUser();
    setUser(null);
  };

  const handleShare = async (server: ServerInfo) => {
    const url = `${window.location.origin}/w/${server.id}${shareQuery(server)}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast("공유 링크를 복사했습니다");
    } catch {
      showToast("링크 복사에 실패했습니다");
    }
  };

  if (!authReady) return <div className="mt-lobby" />;
  if (!user)
    return (
      <NicknameLogin
        error={loginError}
        onLogin={(nickname) => {
          const guest = loginAsGuest(nickname, getDeviceId());
          setUser(guest);
          void cloudUpsertMember(guest);
        }}
      />
    );

  return (
    <div className="mt-lobby">
      <header className="mt-lobby-head">
        <div className="mt-brand">
          <div className="mt-logo" />
          <div>
            <strong>METATOWN</strong>
            <span>2D 메타버스 서버</span>
          </div>
        </div>
        <div className="mt-top-actions">
          <div className="mt-pill" title={isCloud ? "Supabase에 연결되어 모두가 같은 서버 목록을 봅니다" : "Supabase 환경변수가 없어 이 기기에만 저장됩니다"}>
            {isCloud ? "☁️ 클라우드 공유" : "💾 이 기기 저장"}
          </div>
          <div className="mt-pill">
            <span className="mt-dot" />
            {user.provider === "demo" ? "게스트" : "카카오"} · {user.nickname}
          </div>
          <button className="mt-btn mt-btn-ghost" onClick={handleLogout}>
            로그아웃
          </button>
        </div>
      </header>

      <section className="mt-hero">
        <p className="mt-kicker">METATOWN SERVERS</p>
        <h1>
          게컴 사람들과
          <br />
          한 공간에서 만나세요.
        </h1>
        <p className="mt-hero-desc">
          닉네임만 입력하면 바로 입장할 수 있습니다. 서버는 게컴 하나로 운영됩니다.
        </p>
        <div className="mt-hero-actions">
          <span className="mt-hero-note">서버 {ready ? servers.length : "…"}개 · 닉네임으로 시작</span>
        </div>
      </section>

      <section className="mt-servers">
        <div className="mt-section-head">
          <h2>서버 목록</h2>
          <span>입장해서 사원증을 꾸며보세요</span>
        </div>
        <div className="mt-server-grid">
          {servers.map((server) => {
            const theme = getTheme(server.themeId);
            const owned = isOwner(server);
            return (
              <article key={server.id} className="mt-server-card">
                <div
                  className="mt-server-cover"
                  style={{ background: `linear-gradient(135deg, ${theme.preview[0]}, ${theme.preview[1]})` }}
                >
                  <span className="mt-server-theme">{theme.label}</span>
                </div>
                <div className="mt-server-body">
                  <h3>{server.name}</h3>
                  <p>{theme.tagline}</p>
                  <div className="mt-server-meta">
                    <span>서버장 {server.owner}</span>
                    {owned && <b className="mt-badge">내 서버</b>}
                  </div>
                  <div className="mt-server-actions">
                    <button className="mt-btn mt-btn-accent" onClick={() => router.push(`/w/${server.id}`)}>
                      입장
                    </button>
                    <button className="mt-btn" onClick={() => handleShare(server)}>
                      공유
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <footer className="mt-lobby-foot">
        <p>서버는 클라우드(Supabase)에 저장되며, 공유 링크로 다른 사람을 초대할 수 있습니다.</p>
      </footer>

      {toast && <div className="mt-toast">{toast}</div>}
    </div>
  );
}
