"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { applyTheme, readResolvedDark, subscribeTheme } from "./theme";

export function ThemeSwitch() {
  const dark = useSyncExternalStore(subscribeTheme, readResolvedDark, () => false);
  return (
    <div className="ops-theme-pair" role="group" aria-label="主题">
      <button
        type="button"
        className="ops-icon-btn ops-theme-btn"
        aria-label="浅色"
        aria-pressed={!dark}
        onClick={() => applyTheme("light")}
      >
        <Sun size={16} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        className="ops-icon-btn ops-theme-btn"
        aria-label="深色"
        aria-pressed={dark}
        onClick={() => applyTheme("dark")}
      >
        <Moon size={16} strokeWidth={1.75} />
      </button>
    </div>
  );
}
