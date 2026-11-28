// Authentication and roles for the impact API. Zero dependencies: node:crypto only.
//  - Passwords are hashed with scrypt and a per-user salt, compared in constant time.
//  - Sessions are stateless tokens: base64url(JSON payload) + "." + HMAC-SHA256 signature.
//  - Two roles: "admin" (everything, user management, audit log) and "viewer" (analyse only).
//  - Failed logins are throttled per username, and every security event goes to an audit log.
import { randomBytes, scryptSync, timingSafeEqual, createHmac } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

export const ROLES = ['admin', 'viewer'];
const TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const MAX_FAILS = 5;
const LOCK_MS = 60 * 1000;
const AUDIT_MAX = 500;

// Demo accounts, documented in the README so judges can sign in. Change them with
// ADMIN_PASSWORD / VIEWER_PASSWORD, or point USERS_PATH at your own user file.
export const DEMO_ACCOUNTS = [
  { username: 'admin', name: 'Admin', role: 'admin', password: 'Admin@2026', email: 'admin@willitbreak.dev', team: 'Platform' },
  { username: 'viewer', name: 'Viewer', role: 'viewer', password: 'Viewer@2026', email: 'viewer@willitbreak.dev', team: 'Product' },
];

const b64url = (buf) => Buffer.from(buf).toString('base64url');

export function hashPassword(password, salt = randomBytes(16)) {
  const hash = scryptSync(String(password), salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${b64url(salt)}$${b64url(hash)}`;
}

export function verifyPassword(password, stored) {
  const [scheme, saltB64, hashB64] = String(stored ?? '').split('$');
  if (scheme !== 'scrypt' || !saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, 'base64url');
  const actual = scryptSync(String(password), Buffer.from(saltB64, 'base64url'), expected.length, { N: 16384, r: 8, p: 1 });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const publicUser = (u) => u && {
  username: u.username, name: u.name, role: u.role, email: u.email ?? '', team: u.team ?? '',
  disabled: Boolean(u.disabled), createdAt: u.createdAt, lastLoginAt: u.lastLoginAt ?? null,
  loginCount: u.loginCount ?? 0, passwordChangedAt: u.passwordChangedAt ?? null,
};
// Optional profile fields shared by create and update; returns an error string or null.
function profileError({ name, email, team }) {
  if (name !== undefined && String(name).trim().length > 60) return 'Name must be 60 characters or fewer.';
  if (email !== undefined && email !== '' && !EMAIL_RE.test(String(email))) return 'That email address does not look right.';
  if (team !== undefined && String(team).length > 40) return 'Team must be 40 characters or fewer.';
  return null;
}

export function createAuth({ secret = process.env.AUTH_SECRET, usersPath = process.env.USERS_PATH, now = () => Date.now() } = {}) {
  const key = secret ? Buffer.from(secret) : randomBytes(32);
  const ephemeralSecret = !secret;
  const users = new Map();
  const fails = new Map(); // username -> { count, until }
  const audit = [];

  const save = () => {
    if (!usersPath) return;
    writeFileSync(usersPath, JSON.stringify([...users.values()], null, 2));
  };

  if (usersPath && existsSync(usersPath)) {
    for (const u of JSON.parse(readFileSync(usersPath, 'utf8'))) users.set(u.username, u);
  } else {
    for (const d of DEMO_ACCOUNTS) {
      const pw = d.role === 'admin' ? process.env.ADMIN_PASSWORD ?? d.password : process.env.VIEWER_PASSWORD ?? d.password;
      users.set(d.username, { username: d.username, name: d.name, role: d.role, email: d.email ?? '', team: d.team ?? '', passwordHash: hashPassword(pw), disabled: false, createdAt: new Date(now()).toISOString(), loginCount: 0, tokenVersion: 0 });
    }
    save();
  }

  function log(actor, action, detail = '', ok = true) {
    audit.unshift({ at: new Date(now()).toISOString(), actor: actor ?? 'anonymous', action, detail: String(detail).slice(0, 200), ok });
    if (audit.length > AUDIT_MAX) audit.length = AUDIT_MAX;
  }

  function sign(payload) {
    const body = b64url(JSON.stringify(payload));
    const sig = createHmac('sha256', key).update(body).digest('base64url');
    return `${body}.${sig}`;
  }

  function verifyToken(token) {
    const [body, sig] = String(token ?? '').split('.');
    if (!body || !sig) return null;
    const expected = createHmac('sha256', key).update(body).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    let payload;
    try { payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch { return null; }
    if (!payload?.sub || typeof payload.exp !== 'number' || payload.exp < now()) return null;
    const user = users.get(payload.sub);
    // Disabling a user, changing their role, resetting their password or "sign out everywhere"
    // takes effect immediately, even for tokens that have not expired yet.
    if (!user || user.disabled || user.role !== payload.role || (payload.ver ?? 0) !== (user.tokenVersion ?? 0)) return null;
    return user;
  }

  function login(username, password) {
    const name = String(username ?? '').trim().toLowerCase();
    const f = fails.get(name);
    if (f && f.until > now()) {
      log(name, 'login.locked', 'Too many failed attempts', false);
      return { status: 429, error: 'Too many failed attempts. Try again in a minute.' };
    }
    const user = users.get(name);
    // Always run scrypt, so a wrong username and a wrong password take the same time.
    const ok = verifyPassword(password, user?.passwordHash ?? hashPassword('x')) && user && !user.disabled;
    if (!ok) {
      const expiredLock = f && f.until && f.until <= now();
      const count = (f && !expiredLock ? f.count : 0) + 1;
      fails.set(name, { count, until: count >= MAX_FAILS ? now() + LOCK_MS : 0 });
      log(name || 'anonymous', 'login.failed', user?.disabled ? 'Account disabled' : 'Wrong username or password', false);
      return { status: 401, error: 'Wrong username or password.' };
    }
    fails.delete(name);
    user.lastLoginAt = new Date(now()).toISOString();
    user.loginCount = (user.loginCount ?? 0) + 1;
    save();
    const exp = now() + TOKEN_TTL_MS;
    log(user.username, 'login', `Signed in as ${user.role}`);
    return { status: 200, body: { token: sign({ sub: user.username, role: user.role, ver: user.tokenVersion ?? 0, exp }), expiresAt: new Date(exp).toISOString(), user: publicUser(user) } };
  }

  function createUser(actor, { username, name, role, password, email = '', team = '' }) {
    const uname = String(username ?? '').trim().toLowerCase();
    if (!USERNAME_RE.test(uname)) return { status: 400, error: 'Username must be 3-32 characters: a-z, 0-9, dot, dash or underscore.' };
    if (users.has(uname)) return { status: 409, error: `User "${uname}" already exists.` };
    if (!ROLES.includes(role)) return { status: 400, error: `Role must be one of: ${ROLES.join(', ')}.` };
    if (String(password ?? '').length < 8) return { status: 400, error: 'Password must be at least 8 characters.' };
    const bad = profileError({ name, email, team });
    if (bad) return { status: 400, error: bad };
    const user = {
      username: uname, name: String(name || uname).trim().slice(0, 60), role, email: String(email).trim(), team: String(team).trim(),
      passwordHash: hashPassword(password), disabled: false, createdAt: new Date(now()).toISOString(), loginCount: 0, tokenVersion: 0,
    };
    users.set(uname, user);
    save();
    log(actor.username, 'user.create', `${uname} (${role})`);
    return { status: 201, body: publicUser(user) };
  }

  const activeAdmins = () => [...users.values()].filter((u) => u.role === 'admin' && !u.disabled);

  // Admin edits: profile, role, status, a password reset, or signing the user out everywhere.
  function updateUser(actor, username, { role, disabled, name, email, team, password, revokeSessions }) {
    const user = users.get(username);
    if (!user) return { status: 404, error: `No user "${username}".` };
    const losesAdmin = (role !== undefined && role !== 'admin') || disabled === true;
    if (user.role === 'admin' && !user.disabled && losesAdmin && activeAdmins().length <= 1) return { status: 400, error: 'Keep at least one active admin.' };
    if (role !== undefined && !ROLES.includes(role)) return { status: 400, error: `Role must be one of: ${ROLES.join(', ')}.` };
    if (password !== undefined && String(password).length < 8) return { status: 400, error: 'Password must be at least 8 characters.' };
    const bad = profileError({ name, email, team });
    if (bad) return { status: 400, error: bad };

    const changes = [];
    if (name !== undefined) { user.name = String(name).trim() || user.username; changes.push('name'); }
    if (email !== undefined) { user.email = String(email).trim(); changes.push('email'); }
    if (team !== undefined) { user.team = String(team).trim(); changes.push('team'); }
    if (role !== undefined && role !== user.role) { user.role = role; changes.push(`role ${role}`); }
    if (disabled !== undefined) { user.disabled = Boolean(disabled); changes.push(disabled ? 'disabled' : 'enabled'); }
    if (password !== undefined) {
      user.passwordHash = hashPassword(password);
      user.passwordChangedAt = new Date(now()).toISOString();
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      log(actor.username, 'user.password_reset', username);
    }
    if (revokeSessions) {
      user.tokenVersion = (user.tokenVersion ?? 0) + 1;
      log(actor.username, 'user.signout_all', username);
    }
    save();
    if (changes.length) log(actor.username, 'user.update', `${username}: ${changes.join(', ')}`);
    return { status: 200, body: publicUser(user) };
  }

  function deleteUser(actor, username) {
    const user = users.get(username);
    if (!user) return { status: 404, error: `No user "${username}".` };
    if (username === actor.username) return { status: 400, error: 'You cannot delete your own account.' };
    if (user.role === 'admin' && !user.disabled && activeAdmins().length <= 1) return { status: 400, error: 'Keep at least one active admin.' };
    users.delete(username);
    save();
    log(actor.username, 'user.delete', username);
    return { status: 204 };
  }

  // Any signed-in user can change their own password; other sessions are signed out.
  function changeOwnPassword(user, { current, next }) {
    if (!verifyPassword(current, user.passwordHash)) {
      log(user.username, 'password.change_failed', 'Current password was wrong', false);
      return { status: 400, error: 'Your current password is not right.' };
    }
    if (String(next ?? '').length < 8) return { status: 400, error: 'New password must be at least 8 characters.' };
    user.passwordHash = hashPassword(next);
    user.passwordChangedAt = new Date(now()).toISOString();
    user.tokenVersion = (user.tokenVersion ?? 0) + 1;
    save();
    log(user.username, 'password.change', 'Changed own password');
    const exp = now() + TOKEN_TTL_MS;
    return { status: 200, body: { token: sign({ sub: user.username, role: user.role, ver: user.tokenVersion, exp }), expiresAt: new Date(exp).toISOString(), user: publicUser(user) } };
  }

  const policy = { minPasswordLength: 8, maxFailedLogins: MAX_FAILS, lockMinutes: LOCK_MS / 60000, sessionHours: TOKEN_TTL_MS / 3600000, hashing: 'scrypt (N=16384, r=8, p=1)', tokens: 'HMAC-SHA256', persistent: Boolean(usersPath) };

  return {
    ephemeralSecret,
    login,
    verifyToken,
    log,
    createUser,
    updateUser,
    deleteUser,
    changeOwnPassword,
    policy,
    listUsers: () => [...users.values()].map(publicUser),
    auditLog: (limit = 100) => audit.slice(0, limit),
    publicUser,
  };
}
