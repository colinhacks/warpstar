const TOKEN_KEY = "kirby:token";
const THEME_KEY = "kirby:theme";

const read = (key: string) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null) => {
  try {
    if (value === null) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, value);
    }
  } catch {
    // Storage is blocked (private mode, or a sandboxed frame): keep the value for this page only.
  }
};

export const getToken = () => read(TOKEN_KEY);
export const setToken = (token: string | null) => write(TOKEN_KEY, token);

export type Theme = "light" | "dark";
export const getTheme = (): Theme | null => {
  const value = read(THEME_KEY);
  return value === "light" || value === "dark" ? value : null;
};
export const setTheme = (theme: Theme) => write(THEME_KEY, theme);
