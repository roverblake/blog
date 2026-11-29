"use client";

import { useEffect, useState } from "react";

type Theme = "light" | "dark";
const KEY = "studio-theme";

function current(): Theme {
  const root = document.getElementById("studio-root");
  return root?.dataset.theme === "dark" ? "dark" : "light";
}

/** Light / dark switch for the Studio. Remembers the choice on this device. */
export function ThemeToggle({ className = "", iconOnly = false }: { className?: string; iconOnly?: boolean }) {
  const [theme, setTheme] = useState<Theme>("light");
  useEffect(() => setTheme(current()), []);
  const flip = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    const root = document.getElementById("studio-root");
    if (root) root.dataset.theme = next;
    try { localStorage.setItem(KEY, next); } catch { /* private mode */ }
    setTheme(next);
  };
  return (
    <button type="button" onClick={flip} className={className} aria-pressed={theme === "dark"} title={theme === "dark" ? "Switch to light" : "Switch to dark"}>
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {theme === "dark" ? (
          <><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></>
        ) : (
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
        )}
      </svg>
      <span className={iconOnly ? "sr-only" : ""}>{theme === "dark" ? "Light mode" : "Dark mode"}</span>
    </button>
  );
}

/** Runs before first paint so the Studio never flashes the wrong colours. */
export const themeScript = `(function(){try{var t=localStorage.getItem("${KEY}");if(!t){t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.currentScript.parentElement.dataset.theme=t}catch(e){}})();`;
