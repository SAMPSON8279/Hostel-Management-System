/**
 * Small helpers for the admin screens that talk to protected endpoints.
 *
 * The sign-in page stores the session in localStorage under "user"
 * ({ id, roles, accessToken, ... }); protected routes expect the token in the
 * `x-access-token` header.
 */

export const API_BASE_URL: string =
  import.meta.env.VITE_API_URL || "http://localhost:8080";

type ApiRequestInit = Omit<RequestInit, "headers"> & {
  headers?: Record<string, string>;
};

/** Fetch from the configured API with the signed-in user's token attached. */
export function apiFetch(path: string, init: ApiRequestInit = {}): Promise<Response> {
  return fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: authHeaders(init.headers),
  });
}

/** The access token saved at sign-in, or "" when nobody is signed in. */
export function getAccessToken(): string {
  try {
    const raw = localStorage.getItem("user");
    const parsed = raw ? JSON.parse(raw) : null;
    return typeof parsed?.accessToken === "string" ? parsed.accessToken : "";
  } catch {
    return "";
  }
}

/** The signed-in account id, or an empty string when no account is available. */
export function getCurrentUserId(): string {
  try {
    const raw = localStorage.getItem("user");
    const parsed = raw ? JSON.parse(raw) : null;
    return typeof parsed?.id === "string" ? parsed.id : "";
  } catch {
    return "";
  }
}

/** Request headers with the access token attached when there is one. */
export function authHeaders(
  extra: Record<string, string> = {}
): Record<string, string> {
  const token = getAccessToken();
  return token ? { ...extra, "x-access-token": token } : { ...extra };
}

/** A readable message for a failed response. */
export async function readError(
  res: Response,
  fallback: string
): Promise<string> {
  if (res.status === 401 || res.status === 403) {
    return "You are not allowed to do this. Sign in again as a hostel administrator.";
  }
  const body = await res.json().catch(() => null);
  return (body && (body.error || body.message)) || fallback;
}