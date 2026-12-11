import type { Metadata, Viewport } from "next";
import PerfProbe from "@/components/PerfProbe";
import "./globals.css";

export const metadata: Metadata = {
  title: "메타타운 — 나만의 2D 메타버스 서버",
  description:
    "서버를 만들고 메타버스의 주인이 되어보세요. 사무실·카페·네온 시티 등 배경 분위기를 고르고, 아바타로 걸어 다니며 대화할 수 있습니다.",
  openGraph: {
    title: "메타타운 — 나만의 2D 메타버스 서버",
    description: "서버를 만들고 배경 테마를 고르세요. 2D 메타버스에서 아바타로 만나는 작은 세상.",
    type: "website",
    locale: "ko_KR",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#f3f5f9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <PerfProbe />
        {children}
      </body>
    </html>
  );
}
