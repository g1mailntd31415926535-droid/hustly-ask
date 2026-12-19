"use client";

/**
 * Demo session isolation (CONTRACT_V2 §1).
 *
 * Every browser gets its own simulated "lượt demo" id, stored in localStorage
 * under `hustly-demo-session` and sent as `X-Demo-Session` on every request.
 * The backend namespaces all written data (chat, issues, followers, decisions,
 * notifications, corrections) by this id, so two judges trying the public demo
 * at the same time never see or reset each other's data.
 *
 * Tabs of the same browser share one session (so A / B / Organizer can be
 * opened side by side). Starting a new session in one tab propagates to the
 * others through the `storage` event.
 */

export const DEMO_SESSION_STORAGE_KEY = "hustly-demo-session";
export const DEMO_SESSION_PATTERN = /^[A-Za-z0-9_-]{8,64}$/;

const ALPHABET =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

let cachedSessionId: string | null = null;
const listeners = new Set<(id: string) => void>();

export function isValidDemoSessionId(id: unknown): id is string {
  return typeof id === "string" && DEMO_SESSION_PATTERN.test(id);
}

export function generateDemoSessionId(): string {
  const bytes = new Uint8Array(20);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = "s_";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

function readStored(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DEMO_SESSION_STORAGE_KEY);
    return isValidDemoSessionId(raw) ? raw : null;
  } catch {
    return null;
  }
}

function writeStored(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DEMO_SESSION_STORAGE_KEY, id);
  } catch {
    // Storage may be unavailable (private mode); keep the in-memory id.
  }
}

/**
 * Returns the current session id, creating and persisting one on first use.
 * Returns "" during SSR (no request is ever sent from the server).
 */
export function getDemoSessionId(): string {
  if (typeof window === "undefined") return "";
  if (cachedSessionId) return cachedSessionId;
  const stored = readStored();
  if (stored) {
    cachedSessionId = stored;
    return stored;
  }
  const fresh = generateDemoSessionId();
  cachedSessionId = fresh;
  writeStored(fresh);
  return fresh;
}

export function setDemoSessionId(id: string): void {
  if (!isValidDemoSessionId(id)) {
    throw new Error("invalid demo session id");
  }
  if (id === cachedSessionId) return;
  cachedSessionId = id;
  writeStored(id);
  for (const l of listeners) l(id);
}

export function subscribeDemoSession(listener: (id: string) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== DEMO_SESSION_STORAGE_KEY) return;
    const next = isValidDemoSessionId(e.newValue) ? e.newValue : null;
    if (next && next !== cachedSessionId) {
      cachedSessionId = next;
      for (const l of listeners) l(next);
    }
  });
}

/** Short, human-friendly label for the toolbar ("Lượt demo · 7Kq2"). */
export function shortSessionLabel(id: string): string {
  if (!id) return "…";
  const core = id.replace(/^s_/, "");
  return core.slice(0, 4).toUpperCase();
}
