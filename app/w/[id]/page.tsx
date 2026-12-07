"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import World from "@/components/World";
import { loadServer, serverFromShare, type ServerInfo } from "@/lib/servers";

export default function ServerWorldPage() {
  const params = useParams<{ id: string }>();
  const [server, setServer] = useState<ServerInfo | null | undefined>(undefined);

  useEffect(() => {
    let alive = true;
    const id = String(params?.id ?? "");
    if (!id) {
      setServer(null);
      return;
    }
    void (async () => {
      const found = await loadServer(id);
      if (!alive) return;
      setServer(found ?? serverFromShare(id, new URLSearchParams(window.location.search)));
    })();
    return () => {
      alive = false;
    };
  }, [params?.id]);

  if (server === undefined) {
    return <div className="mt-loading">서버를 불러오는 중…</div>;
  }

  if (!server) {
    return (
      <div className="mt-lobby">
        <div className="mt-empty">
          <h1>서버를 찾을 수 없습니다</h1>
          <p>삭제되었거나 이 기기에 없는 서버입니다. 서버 목록에서 새로 만들어 보세요.</p>
          <a className="mt-btn mt-btn-accent" href="/">
            서버 목록으로
          </a>
        </div>
      </div>
    );
  }

  return <World server={server} />;
}
