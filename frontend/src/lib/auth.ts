import { API_BASE } from "./api";

export interface AuthUser {
  id: string;
  email: string;
  username: string;
}

const TOKEN_KEY = "clipforge_auth_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === "undefined") return;
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

function authHeaders(): HeadersInit {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchMe(): Promise<AuthUser | null> {
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    headers: authHeaders(),
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = await res.json();
  return data.user ?? null;
}

export async function registerAccount(payload: {
  email: string;
  username: string;
  password: string;
  confirm_password: string;
}): Promise<AuthUser> {
  const res = await fetch(`${API_BASE}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({ detail: "Registration failed." }));
  if (!res.ok) throw new Error(data.detail || "Registration failed.");
  if (data.token) setStoredToken(data.token);
  return data.user;
}

export async function loginAccount(payload: {
  identifier: string;
  password: string;
}): Promise<AuthUser> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({ detail: "Login failed." }));
  if (!res.ok) throw new Error(data.detail || "Login failed.");
  if (data.token) setStoredToken(data.token);
  return data.user;
}

export async function logoutAccount(): Promise<void> {
  await fetch(`${API_BASE}/api/auth/logout`, {
    method: "POST",
    headers: authHeaders(),
    credentials: "include",
  }).catch(() => undefined);
  setStoredToken(null);
}
