const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";

export async function authRequest(path, body) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "Authentication failed");
  return payload;
}
export function saveSession(session) {
  localStorage.setItem("cs-token", session.token);
  localStorage.setItem("cs-user", JSON.stringify(session.user));
}
export function clearSession() {
  localStorage.removeItem("cs-token");
  localStorage.removeItem("cs-user");
}

export async function apiRequest(path, options = {}) {
  const token = localStorage.getItem("cs-token");
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(options.headers || {}) },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || payload.detail || `Request failed (${response.status})`);
  return payload;
}
