"use client";

import { THEMES, type Theme } from "@/lib/themes";

export default function ThemePicker({
  value,
  onChange,
  onLocked,
}: {
  value: string;
  onChange: (id: string) => void;
  onLocked?: (theme: Theme) => void;
}) {
  return (
    <div className="mt-theme-grid">
      {THEMES.map((theme) => {
        const active = value === theme.id;
        return (
          <button
            key={theme.id}
            type="button"
            className="mt-theme-card"
            data-active={active}
            data-locked={theme.premium}
            onClick={() => {
              if (theme.premium) {
                onLocked?.(theme);
                return;
              }
              onChange(theme.id);
            }}
            aria-label={`${theme.label} 테마${theme.premium ? " (유료 예정)" : ""}`}
          >
            <span
              className="mt-theme-swatch"
              style={{ background: `linear-gradient(135deg, ${theme.preview[0]}, ${theme.preview[1]})` }}
            />
            <span className="mt-theme-name">{theme.label}</span>
            <span className="mt-theme-tag">{theme.premium ? "PRO · 유료 예정" : "무료"}</span>
            <span className="mt-theme-desc">{theme.tagline}</span>
          </button>
        );
      })}
    </div>
  );
}
