import { useSyncExternalStore } from "react";
import { ACCENTS, DEFAULT_ACCENT, SITE_ACCENT } from "./scheme.ts";

// The user's accent choice lives in localStorage so it survives reloads and works before login.
const KEY = "sora_m3_accent";
const LOADER_KEY = "sora_m3_loader";

const listeners = new Set<() => void>();

const read = (): string => {
  try {
    const v = localStorage.getItem(KEY);
    if (v && (v === SITE_ACCENT || ACCENTS.some((a) => a.key === v))) return v;
  } catch {
    // ignore
  }
  return DEFAULT_ACCENT;
};

let current = read();

export const getAccent = () => current;

export const setAccent = (key: string) => {
  current = key;
  try {
    localStorage.setItem(KEY, key);
  } catch {
    // ignore
  }
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      current = read();
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
};

export const useAccent = () => useSyncExternalStore(subscribe, getAccent, getAccent);

// Remember the colors the first paint should use, so the boot screen in index.html
// matches the theme instead of flashing light grey in deep black mode.
export const rememberLoaderColors = (bg: string, fg: string, track: string) => {
  try {
    localStorage.setItem(LOADER_KEY, JSON.stringify({ bg, fg, track }));
  } catch {
    // ignore
  }
};
