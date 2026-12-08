"use client";

import { useState } from "react";

/** 카카오 없이 닉네임만 입력해 입장하는 간단 로그인. */
export default function NicknameLogin({
  onLogin,
  error,
}: {
  onLogin: (nickname: string) => void;
  error?: boolean;
}) {
  const [name, setName] = useState("");
  const trimmed = name.trim().slice(0, 10);
  const canSubmit = trimmed.length >= 2;

  const submit = () => {
    if (!canSubmit) return;
    onLogin(trimmed);
  };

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
        <h1>닉네임으로 입장</h1>
        <p className="mt-hero-desc">
          회원가입 없이 닉네임만 정하면 바로 시작할 수 있습니다. 같은 서버 주소로 들어온 사람들과 한 공간에서 만납니다.
        </p>
        <input
          className="mt-login-input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              submit();
            }
          }}
          placeholder="닉네임 (2~10자)"
          maxLength={10}
          autoFocus
        />
        <button className="mt-btn mt-btn-accent mt-login-submit" onClick={submit} disabled={!canSubmit}>
          입장하기
        </button>
        {error && <p className="mt-login-error">입장에 실패했습니다. 다시 시도해 주세요.</p>}
        <p className="mt-login-note">입장 후 사원증에서 이름과 캐릭터를 다시 꾸밀 수 있습니다.</p>
      </section>
    </div>
  );
}
