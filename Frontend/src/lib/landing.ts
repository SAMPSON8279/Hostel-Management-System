/**
 * Where each kind of account lands, and what "/" does.
 *
 * Role names are the ones the sign-in response stores in localStorage:
 * ROLE_USER, ROLE_ADMIN, ROLE_MESS-ADMIN and ROLE_CLEAN-ADMIN.
 */

export const STUDENT_HOME = "/user/dashboard";

// Most privileged first: someone who holds several roles lands on the first
// one that matches. Students (and anyone unrecognised) fall through to
// STUDENT_HOME.
const LANDING_BY_ROLE: Array<[string, string]> = [
  ["ROLE_ADMIN", "/hostel-admin/management"],
  ["ROLE_MESS-ADMIN", "/mess-admin/dashboard"],
  ["ROLE_CLEAN-ADMIN", "/clean-admin/dashboard"],
];

/** The page an account with these roles should land on. */
export function homePathFor(roles: readonly string[] | null | undefined): string {
  const held = new Set(roles ?? []);
  for (const [role, path] of LANDING_BY_ROLE) {
    if (held.has(role)) return path;
  }
  return STUDENT_HOME;
}

/** Roles of the signed-in account, or null when nobody is signed in. */
export function getSignedInRoles(): string[] | null {
  try {
    const raw = localStorage.getItem("user");
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed.accessToken !== "string" || !parsed.accessToken) {
      return null;
    }
    return Array.isArray(parsed.roles) ? parsed.roles.map(String) : [];
  } catch {
    return null;
  }
}