"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getTheme, type Theme } from "@/lib/themes";
import {
  createServer,
  deleteServer,
  getDeviceId,
  isOwner,
  loadServers,
  readProfileName,
  shareQuery,
  type ServerInfo,
} from "@/lib/servers";
import ThemePicker from "./ThemePicker";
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
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [owner, setOwner] = useState("");
  const [themeId, setThemeId] = useState("office");
  const [creating, setCreating] = useState(false);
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
    setOwner(loggedIn?.nickname || readProfileName() || "사원");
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

  const handleLogout = () => {
    clearKakaoUser();
    setUser(null);
  };

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    const server = await createServer({ name, themeId, owner });
    router.push(`/w/${server.id}`);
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

  const handleDelete = async (server: ServerInfo) => {
    if (!window.confirm(`'${server.name}' 서버를 삭제할까요?`)) return;
    await deleteServer(server.id);
    setServers(await loadServers());
    showToast("서버를 삭제했습니다");
  };

  const locked = (theme: Theme) => showToast(`${theme.label} 테마는 유료 상품으로 준비 중입니다`);

  if (!authReady) return <div className="mt-lobby" />;
  if (!user)
    return (
      <NicknameLogin
        error={loginError}
        onLogin={(nickname) => {
          const guest = loginAsGuest(nickname, getDeviceId());
          setUser(guest);
          setOwner(nickname);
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
          나만의 서버를 열고,
          <br />
          메타버스의 주인이 되어보세요.
        </h1>
        <p className="mt-hero-desc">
          서버마다 배경 분위기를 고를 수 있습니다. 무료 테마 3종은 바로 사용할 수 있고, 학교·스튜디오 테마는 유료 상품으로 준비 중입니다.
        </p>
        <div className="mt-hero-actions">
          <button className="mt-btn mt-btn-accent mt-btn-lg" onClick={() => setOpen(true)}>
            새 서버 만들기
          </button>
          <span className="mt-hero-note">서버 {ready ? servers.length : "…"}개 · 카카오 로그인으로 시작</span>
        </div>
      </section>

      <section className="mt-servers">
        <div className="mt-section-head">
          <h2>서버 목록</h2>
          <span>내 서버는 삭제할 수 있습니다</span>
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
                    {owned && (
                      <button className="mt-btn mt-btn-ghost" onClick={() => handleDelete(server)}>
                        삭제
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <footer className="mt-lobby-foot">
        <p>서버는 클라우드(Supabase)에 저장되며, 공유 링크로 다른 사람을 초대할 수 있습니다.</p>
        <p>추가 배경 테마와 아이템은 유료 상품으로 준비 중입니다.</p>
      </footer>

      {open && (
        <div className="mt-backdrop" onClick={(event) => event.target === event.currentTarget && setOpen(false)}>
          <div className="mt-modal" role="dialog" aria-modal="true" aria-labelledby="mt-create-title">
            <div className="mt-modal-head">
              <div>
                <h2 id="mt-create-title">새 서버 만들기</h2>
                <p>서버 이름과 배경 분위기를 정하면 바로 서버장이 됩니다.</p>
              </div>
              <button className="mt-close" onClick={() => setOpen(false)} aria-label="닫기">
                ×
              </button>
            </div>

            <label className="mt-label" htmlFor="mt-server-name">
              서버 이름
            </label>
            <input
              id="mt-server-name"
              className="mt-field"
              value={name}
              onChange={(event) => setName(event.target.value.slice(0, 20))}
              placeholder="예: 우리 회사 라운지"
              maxLength={20}
            />

            <label className="mt-label" htmlFor="mt-server-owner">
              서버장 이름
            </label>
            <input
              id="mt-server-owner"
              className="mt-field"
              value={owner}
              onChange={(event) => setOwner(event.target.value.slice(0, 12))}
              placeholder="사원"
              maxLength={12}
            />

            <span className="mt-label">배경 분위기</span>
            <ThemePicker value={themeId} onChange={setThemeId} onLocked={locked} />

            <div className="mt-actions">
              <button className="mt-btn" onClick={() => setOpen(false)}>
                취소
              </button>
              <button className="mt-btn mt-btn-accent" onClick={handleCreate} disabled={creating}>
                {creating ? "만드는 중…" : "서버 만들기"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="mt-toast">{toast}</div>}
    </div>
  );
}
