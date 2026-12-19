"use client";

import { useEffect, useRef, useState } from "react";
import { applyTheme, readTheme, type ThemeChoice } from "@/lib/theme";

type Props = {
  name: string;
  color: string;
  onChangeName: () => void;
};

const THEMES: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** Your avatar, opening a small menu with the appearance switch and a way to change your name. */
export function UserMenu({ name, color, onChangeName }: Props) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeChoice>("system");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => setTheme(readTheme()), []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="user-menu" ref={ref}>
      <button
        className="avatar-button"
        style={{ background: color }}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${name}: settings`}
        onClick={() => setOpen((o) => !o)}
      >
        {name.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-name">{name}</div>
          <div className="menu-label">Appearance</div>
          <div className="segmented" role="radiogroup" aria-label="Appearance">
            {THEMES.map((t) => (
              <button
                key={t.value}
                role="radio"
                aria-checked={theme === t.value}
                className={theme === t.value ? "on" : ""}
                onClick={() => {
                  applyTheme(t.value);
                  setTheme(t.value);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button className="menu-item" role="menuitem" onClick={onChangeName}>
            Change name
          </button>
        </div>
      )}
    </div>
  );
}
