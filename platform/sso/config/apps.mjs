export const SSO_ORIGIN = "https://sso.rifzki.my.id";
export const ACCOUNT_ORIGIN = "https://account.rifzki.my.id";
export const apps = Object.freeze([
  {
    id: "rifzki-account",
    name: "Rifzki Akun",
    origin: ACCOUNT_ORIGIN,
    callback: ACCOUNT_ORIGIN + "/api/oidc/callback",
  },
]);
export function safeContinue(value, fallback = ACCOUNT_ORIGIN + "/") {
  try {
    const u = new URL(value);
    if (u.username || u.password || u.protocol !== "https:" || u.hash)
      return fallback;
    return (u.origin === ACCOUNT_ORIGIN && !u.pathname.startsWith("/api/")) ||
      (u.origin === SSO_ORIGIN &&
        ["/admin", "/passkeys", "/status-admin"].includes(u.pathname))
      ? u.href
      : fallback;
  } catch {
    return fallback;
  }
}
export const isAdmin = (role) => ["admin", "superadmin"].includes(role);
