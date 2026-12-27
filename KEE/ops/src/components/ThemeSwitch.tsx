"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { applyTheme, readTheme, subscribeTheme, type ThemeName } from "./theme";

const ORDER: ThemeName[] = ["light", "dark", "system"];
const LABELS: Record<ThemeName, string> = {
  light: "浅色",
  dark: "深色",
  system: "跟随系统",
};

function serverTheme(): ThemeName {
  return "system";
}

function nextTheme(theme: ThemeName): ThemeName {
  return ORDER[(ORDER.indexOf(theme) + 1) % ORDER.length];
}

export function ThemeSwitch() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, serverTheme);
  const next = nextTheme(theme);
  const Icon = theme === "dark" ? Moon : theme === "light" ? Sun : Monitor;

  return (
    <button
      type="button"
      className="ops-icon-btn ops-theme-btn"
      aria-label={`主题：${LABELS[theme]}，点击切换到${LABELS[next]}`}
      title={LABELS[theme]}
      onClick={() => applyTheme(next)}
    >
      <Icon size={16} strokeWidth={1.75} />
    </button>
  );
}
