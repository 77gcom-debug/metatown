// 서버(월드)별 배경 분위기 테마 레지스트리
// 테마는 팔레트·소품·UI 밝기만 담당한다. 존(경기장) 이름은 lib/zones.ts 참고.

export type ThemePalette = {
  bg: string;
  tileA: string;
  tileB: string;
  path: string;
  plaza: string;
  pathLine: string;
  zoneText: string;
  labelBg: string;
  labelText: string;
  bubbleBg: string;
  bubbleText: string;
  vignette: string;
};

export type Theme = {
  id: string;
  label: string;
  tagline: string;
  premium: boolean;
  ui: "light" | "dark";
  palette: ThemePalette;
  prop: "plant" | "tree" | "lamp" | "desk";
  preview: [string, string];
};

export const THEMES: Theme[] = [
  {
    id: "office",
    label: "메타 오피스",
    tagline: "밝은 사무실, 부서별 공간",
    premium: false,
    ui: "light",
    palette: {
      bg: "#f3f5f9",
      tileA: "#e9edf3",
      tileB: "#e6ebf2",
      path: "#d7e0ec",
      plaza: "#dbe7f7",
      pathLine: "rgba(47, 111, 237, 0.05)",
      zoneText: "#334155",
      labelBg: "rgba(255, 255, 255, 0.94)",
      labelText: "#334155",
      bubbleBg: "#ffffff",
      bubbleText: "#1e293b",
      vignette: "rgba(15, 23, 42, 0.10)",
    },
    prop: "desk",
    preview: ["#e9edf3", "#2f6fed"],
  },
  {
    id: "cafe",
    label: "감성 카페",
    tagline: "따뜻한 조명과 나무 바닥",
    premium: false,
    ui: "light",
    palette: {
      bg: "#fbf6ef",
      tileA: "#f6ead9",
      tileB: "#f2e4d1",
      path: "#e8d6bf",
      plaza: "#f0e0c8",
      pathLine: "rgba(146, 64, 14, 0.05)",
      zoneText: "#6b4423",
      labelBg: "rgba(255, 251, 245, 0.95)",
      labelText: "#6b4423",
      bubbleBg: "#fffdf8",
      bubbleText: "#4a2f1b",
      vignette: "rgba(74, 47, 27, 0.10)",
    },
    prop: "plant",
    preview: ["#f6ead9", "#b45309"],
  },
  {
    id: "night",
    label: "네온 시티",
    tagline: "밤의 도시, 네온 불빛",
    premium: false,
    ui: "dark",
    palette: {
      bg: "#05060a",
      tileA: "#0a1626",
      tileB: "#0b1828",
      path: "#152638",
      plaza: "#1a3350",
      pathLine: "rgba(120, 180, 255, 0.05)",
      zoneText: "#d6e6ff",
      labelBg: "rgba(5, 8, 16, 0.78)",
      labelText: "#d6e6ff",
      bubbleBg: "rgba(10, 18, 32, 0.94)",
      bubbleText: "#eaf4ff",
      vignette: "rgba(0, 0, 0, 0.55)",
    },
    prop: "tree",
    preview: ["#0a1626", "#5cc8ff"],
  },
  {
    id: "school",
    label: "우리 학교",
    tagline: "교실과 운동장이 있는 캠퍼스",
    premium: true,
    ui: "light",
    palette: {
      bg: "#f2f6f2",
      tileA: "#e8f0e8",
      tileB: "#e3ece3",
      path: "#d3e2d3",
      plaza: "#d9e9d9",
      pathLine: "rgba(22, 101, 52, 0.05)",
      zoneText: "#233a23",
      labelBg: "rgba(255, 255, 255, 0.94)",
      labelText: "#233a23",
      bubbleBg: "#ffffff",
      bubbleText: "#1f3320",
      vignette: "rgba(20, 40, 20, 0.10)",
    },
    prop: "plant",
    preview: ["#e8f0e8", "#16a34a"],
  },
  {
    id: "studio",
    label: "포토 스튜디오",
    tagline: "조명과 암실이 있는 촬영 공간",
    premium: true,
    ui: "light",
    palette: {
      bg: "#f4f1f7",
      tileA: "#ece7f2",
      tileB: "#e8e2ef",
      path: "#dcd3e8",
      plaza: "#e4daf3",
      pathLine: "rgba(124, 58, 237, 0.05)",
      zoneText: "#3b2a4d",
      labelBg: "rgba(255, 255, 255, 0.94)",
      labelText: "#3b2a4d",
      bubbleBg: "#ffffff",
      bubbleText: "#2e2140",
      vignette: "rgba(40, 25, 60, 0.10)",
    },
    prop: "lamp",
    preview: ["#ece7f2", "#7c3aed"],
  },
];

export function getTheme(id: string | null | undefined): Theme {
  return THEMES.find((theme) => theme.id === id) ?? THEMES[0];
}
