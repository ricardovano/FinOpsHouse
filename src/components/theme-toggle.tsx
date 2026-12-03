"use client";

import { Sun } from "lucide-react";
import { useEffect } from "react";

const STORAGE_KEY = "finops-theme";

export function ThemeToggle() {
  useEffect(() => {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const next = saved === "light";
    document.documentElement.dataset.theme = next ? "light" : "dark";
  }, []);

  function toggle() {
    const next = document.documentElement.dataset.theme !== "light";
    document.documentElement.dataset.theme = next ? "light" : "dark";
    window.localStorage.setItem(STORAGE_KEY, next ? "light" : "dark");
  }

  return (
    <button
      type="button"
      onClick={toggle}
      className="rounded-lg p-1.5 text-muted transition hover:bg-white/5 hover:text-fg"
      title="Alternar tela clara/escura"
      aria-label="Alternar tela clara/escura"
    >
      <Sun className="h-3.5 w-3.5" />
    </button>
  );
}
