"use client";

export type ThemeName = "light" | "dark" | "system";

export function readTheme(): ThemeName {
  try {
    const stored = localStorage.getItem("kee-ops-theme");
    if (stored === "light" || stored === "dark" || stored === "system") return stored;
  } catch {
    // storage may be unavailable
  }
  return "system";
}

export function readResolvedDark(): boolean {
  const theme = readTheme();
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyTheme(theme: ThemeName) {
  const dark =
    theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("kee-ops-theme", theme);
  } catch {
    // keep in-memory switch
  }
  window.dispatchEvent(new Event("kee-ops-theme"));
}

export function subscribeTheme(onChange: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const listener = () => {
    if (readTheme() === "system") applyTheme("system");
    onChange();
  };
  media.addEventListener("change", listener);
  window.addEventListener("kee-ops-theme", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    media.removeEventListener("change", listener);
    window.removeEventListener("kee-ops-theme", onChange);
    window.removeEventListener("storage", onChange);
  };
}
