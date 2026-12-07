"use client";

export default function KakaoLogin({ next, error }: { next?: string; error?: boolean }) {
  const href = `/api/auth/kakao${next ? `?next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="mt-lobby mt-login-page">
      <header className="mt-lobby-head">
        <div className="mt-brand">
          <div className="mt-logo" />
          <div>
            <strong>METATOWN</strong>
            <span>2D 메타버스 서버</span>
          </div>
        </div>
      </header>

      <section className="mt-login-card">
        <p className="mt-kicker">METATOWN LOGIN</p>
        <h1>카카오톡으로 로그인</h1>
        <p className="mt-hero-desc">
          카카오 계정으로 간편하게 시작하세요. 로그인하면 서버를 만들고 친구를 초대할 수 있습니다.
        </p>
        <a className="mt-kakao-btn" href={href}>
          <span className="mt-kakao-mark">K</span>
          카카오톡으로 로그인
        </a>
        {error && <p className="mt-login-error">로그인에 실패했습니다. 다시 시도해 주세요.</p>}
        <p className="mt-login-note">로그인 후 사원증에서 이름과 캐릭터를 꾸밀 수 있습니다.</p>
      </section>
    </div>
  );
}
