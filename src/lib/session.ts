// The visitor's GitHub sign-in. Warpstar's GitHub App has no permissions, so the token can only read
// public data, on the visitor's own rate limit.

export interface Session {
  token: string;
  refreshToken: string | null;
  /** Epoch milliseconds, or null for a token that doesn't expire. */
  expiresAt: number | null;
  login: string;
  avatarUrl: string;
}

const KEY = "kirby:session";
const listeners = new Set<() => void>();
let current: Session | null | undefined;

const read = (): Session | null => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as Session | null;
    return value && typeof value.token === "string" ? value : null;
  } catch {
    return null;
  }
};

const write = (session: Session | null) => {
  current = session;
  try {
    if (session) {
      localStorage.setItem(KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(KEY);
    }
  } catch {
    // Storage is blocked: the session lasts for this page only.
  }
  listeners.forEach((listener) => listener());
};

let works: boolean | undefined;
const storageWorks = () => {
  if (works === undefined) {
    try {
      localStorage.setItem(`${KEY}:probe`, "1");
      localStorage.removeItem(`${KEY}:probe`);
      works = true;
    } catch {
      works = false;
    }
  }
  return works;
};

export const getSession = () => (current === undefined ? (current = read()) : current);

export const subscribe = (listener: () => void) => {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) {
      current = read();
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

export const signIn = () => {
  const back = `${window.location.pathname}${window.location.search}`;
  window.location.assign(`/api/auth/login?return=${encodeURIComponent(back)}`);
};

export const signOut = () => {
  const session = getSession();
  write(null);
  if (session) {
    void fetch("/api/auth/signout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: session.token }),
    }).catch(() => {});
  }
};

let refreshing: Promise<string | null> | null = null;

const unexpired = (session: Session) =>
  session.expiresAt === null || session.expiresAt > Date.now() ? session.token : null;

/** The visitor's token, refreshed first when it's within five minutes of expiring. */
export const getToken = async (): Promise<string | null> => {
  const session = getSession();
  if (!session) {
    return null;
  }
  if (session.expiresAt === null || session.expiresAt - Date.now() > 5 * 60_000) {
    return session.token;
  }
  refreshing ??= (async () => {
    try {
      const response = await fetch("/api/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: session.refreshToken }),
      });
      // While this ran, the visitor may have signed out, or another tab refreshed first and spent
      // the refresh token. Either way, what's stored now wins.
      const latest = storageWorks() ? read() : current;
      if (latest?.token !== session.token) {
        current = latest;
        listeners.forEach((listener) => listener());
        return latest ? unexpired(latest) : null;
      }
      if (response.status === 401) {
        write(null);
        return null;
      }
      if (!response.ok) {
        return unexpired(session);
      }
      const tokens = (await response.json()) as Pick<
        Session,
        "token" | "refreshToken" | "expiresAt"
      >;
      write({ ...session, ...tokens });
      return tokens.token;
    } catch {
      // Offline, or Warpstar didn't answer: keep the sign-in and try again on the next load.
      return unexpired(session);
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
};
