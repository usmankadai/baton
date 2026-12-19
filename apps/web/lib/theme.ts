/**
 * Light, dark or follow the system. The choice is stored per browser; "system"
 * stores nothing and lets the CSS media query decide. The same logic runs
 * before first paint as an inline script (THEME_BOOT_SCRIPT) so a dark-mode
 * page never flashes light.
 */
export type ThemeChoice = "system" | "light" | "dark";

const KEY = "baton:theme";

export function readTheme(): ThemeChoice {
  const stored = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
  return stored === "light" || stored === "dark" ? stored : "system";
}

export function applyTheme(choice: ThemeChoice) {
  if (choice === "system") {
    localStorage.removeItem(KEY);
    delete document.documentElement.dataset.theme;
  } else {
    localStorage.setItem(KEY, choice);
    document.documentElement.dataset.theme = choice;
  }
}

export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
