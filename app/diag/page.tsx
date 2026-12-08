"use client";

import { useEffect, useState } from "react";

type Row = { label: string; value: string; ok?: boolean };

/** 실시간 연결 진단 — 브라우저에서 Supabase REST/WebSocket 도달 여부를 화면에 표시한다. */
export default function DiagPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [ua, setUa] = useState("");

  useEffect(() => {
    setUa(navigator.userAgent);
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
    const out: Row[] = [];
    const flush = () => setRows([...out]);

    out.push({ label: "환경변수 URL", value: url || "없음", ok: Boolean(url) });
    out.push({ label: "환경변수 KEY", value: key ? `${key.slice(0, 12)}…` : "없음", ok: Boolean(key) });
    flush();

    void (async () => {
      try {
        const res = await fetch(`${url}/rest/v1/servers?select=id`, { headers: { apikey: key } });
        out.push({ label: "REST", value: `${res.status}`, ok: res.ok || res.status === 401 });
      } catch (error) {
        out.push({ label: "REST", value: `실패: ${String(error)}`, ok: false });
      }
      flush();

      try {
        const ws = new WebSocket(`${url.replace("https", "wss")}/realtime/v1/websocket?apikey=${key}&vsn=1.0.0`);
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          out.push({ label: "WebSocket", value: "10초 내 연결 실패 (차단 의심)", ok: false });
          flush();
          try {
            ws.close();
          } catch {
            /* 닫기 실패 무시 */
          }
        }, 10000);
        ws.onopen = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          out.push({ label: "WebSocket", value: "OPEN — 정상", ok: true });
          flush();
        };
        ws.onerror = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          out.push({ label: "WebSocket", value: "ERROR — 연결 거부", ok: false });
          flush();
        };
        ws.onclose = (event) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          out.push({ label: "WebSocket", value: `CLOSE code=${event.code} reason=${event.reason || "-"}`, ok: false });
          flush();
        };
      } catch (error) {
        out.push({ label: "WebSocket", value: `예외: ${String(error)}`, ok: false });
        flush();
      }
    })();
  }, []);

  return (
    <main className="mt-shell" style={{ padding: 24, maxWidth: 720, margin: "0 auto" }}>
      <h1 style={{ fontSize: 20, fontWeight: 800, marginBottom: 12 }}>연결 진단</h1>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <td style={{ padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,.12)", whiteSpace: "nowrap" }}>{row.label}</td>
              <td
                style={{
                  padding: "8px 10px",
                  borderBottom: "1px solid rgba(255,255,255,.12)",
                  color: row.ok === undefined ? "inherit" : row.ok ? "#4ade80" : "#f87171",
                  wordBreak: "break-all",
                }}
              >
                {row.value}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ marginTop: 16, fontSize: 11, opacity: 0.6, wordBreak: "break-all" }}>{ua}</p>
    </main>
  );
}
