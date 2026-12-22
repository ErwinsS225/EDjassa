import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type express from 'express';
import { hasPermission, type RoleCode } from '../../shared/types.ts';
import { loadState } from '../store.ts';
import { getSupabaseClient } from '../supabase.ts';

export interface AuthContext {
  userId: string;
  email: string;
  displayName: string;
  role: RoleCode;
  effectiveRole: RoleCode;
  authSource: 'supabase' | 'local_admin';
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

interface LocalAdminRecord {
  email: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
}

const AUTH_DIR = path.resolve(process.cwd(), 'data');
const AUTH_FILE = path.join(AUTH_DIR, 'auth.json');
const TOKEN_PREFIX = 'bs1';
const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const VALID_ROLES = new Set<RoleCode>([
  'SUPER_ADMIN',
  'ADMIN',
  'CATALOG_MANAGER',
  'ORDER_OPERATOR',
  'FINANCE_MANAGER',
  'LOGISTICS_MANAGER',
]);

// Anti-brute-force léger en mémoire par IP (10 tentatives / 5 min)
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 5 * 60 * 1000;

export function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || now > rec.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (rec.count >= MAX_ATTEMPTS) return false;
  rec.count += 1;
  return true;
}

export function resetRateLimit(ip: string) {
  loginAttempts.delete(ip);
}

function readLocalAdmin(): LocalAdminRecord | null {
  if (!fs.existsSync(AUTH_FILE)) return null;
  try {
    const raw = fs.readFileSync(AUTH_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as LocalAdminRecord;
    if (parsed.salt && parsed.passwordHash && parsed.email) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

export function isLocalAdminConfigured(): boolean {
  return isEnvPasscodeConfigured() || readLocalAdmin() !== null;
}

export function getLocalAdminEmail(): string | null {
  if (isEnvPasscodeConfigured()) return 'admin@babisource.ci';
  return readLocalAdmin()?.email || null;
}

function hashPassword(password: string, salt: string): Buffer {
  return crypto.scryptSync(password, salt, 64);
}

function safeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function claimFirstAdmin(email: string, displayName: string, password: string): LocalAdminRecord {
  if (isLocalAdminConfigured()) {
    throw Object.assign(new Error('Un compte administrateur est déjà configuré.'), { status: 409 });
  }
  if (!fs.existsSync(AUTH_DIR)) {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt).toString('hex');
  const record: LocalAdminRecord = {
    email: email.trim().toLowerCase(),
    displayName: displayName.trim() || 'Super Administrateur',
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  const tmpFile = `${AUTH_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(record, null, 2), 'utf-8');
  fs.renameSync(tmpFile, AUTH_FILE);
  return record;
}

export function verifyLocalAdminCredentials(
  email: string,
  password: string
): { userId: string; email: string; displayName: string; role: RoleCode } | null {
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    if (!safeEqualText(password, envPasscode)) return null;
    return {
      userId: 'local-env-admin',
      email: email.trim().toLowerCase() || 'admin@babisource.ci',
      displayName: 'Super Administrateur',
      role: 'SUPER_ADMIN',
    };
  }
  const rec = readLocalAdmin();
  if (!rec) return null;
  if (email.trim().toLowerCase() !== rec.email) return null;
  const candidateHash = hashPassword(password, rec.salt);
  const expectedHash = Buffer.from(rec.passwordHash, 'hex');
  if (candidateHash.length !== expectedHash.length) return null;
  if (!crypto.timingSafeEqual(candidateHash, expectedHash)) return null;
  return {
    userId: 'local-claimed-admin',
    email: rec.email,
    displayName: rec.displayName,
    role: 'SUPER_ADMIN',
  };
}

export function issueLocalSessionToken(user: {
  userId: string;
  email: string;
  displayName: string;
  role: RoleCode;
}): string {
  const payload = {
    uid: user.userId,
    email: user.email,
    name: user.displayName,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(`${TOKEN_PREFIX}.${encoded}`).digest('base64url');
  return `${TOKEN_PREFIX}.${encoded}.${sig}`;
}

function verifyLocalSessionToken(token: string): Omit<AuthContext, 'effectiveRole'> | null {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== TOKEN_PREFIX) return null;
  const [, encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${TOKEN_PREFIX}.${encoded}`)
    .digest('base64url');
  if (!safeEqualText(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      uid: string;
      email: string;
      name: string;
      role: RoleCode;
      exp: number;
    };
    if (!payload.exp || Date.now() > payload.exp) return null;
    if (!VALID_ROLES.has(payload.role)) return null;
    return {
      userId: payload.uid,
      email: payload.email,
      displayName: payload.name,
      role: payload.role,
      authSource: 'local_admin',
    };
  } catch {
    return null;
  }
}

async function verifySupabaseBearerToken(token: string): Promise<Omit<AuthContext, 'effectiveRole'> | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return null;

  let resolvedRole: RoleCode = 'ORDER_OPERATOR';
  // Lecture sécurisée du rôle depuis public.user_roles (migration 002)
  const { data: roleRows, error: roleErr } = await sb
    .from('user_roles')
    .select('role_code')
    .eq('user_id', data.user.id);

  if (!roleErr && roleRows && roleRows.length > 0) {
    const codes = roleRows.map((r) => r.role_code as RoleCode);
    const priority: RoleCode[] = [
      'SUPER_ADMIN',
      'ADMIN',
      'FINANCE_MANAGER',
      'CATALOG_MANAGER',
      'LOGISTICS_MANAGER',
      'ORDER_OPERATOR',
    ];
    const match = priority.find((p) => codes.includes(p));
    if (!match) return null; // Rôle non back-office (ex: CUSTOMER / SUPPLIER)
    resolvedRole = match;
  } else if (roleErr) {
    // Table user_roles non encore déployée : refuser tout accès privilégié sauf si aucun RBAC déployé et premier utilisateur
    return null;
  }

  return {
    userId: data.user.id,
    email: data.user.email || '',
    displayName:
      (typeof data.user.user_metadata?.full_name === 'string' && data.user.user_metadata.full_name.trim()) ||
      data.user.email ||
      'Opérateur',
    role: resolvedRole,
    authSource: 'supabase',
  };
}

function extractBearer(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

function computeEffectiveRole(realRole: RoleCode): RoleCode {
  if (realRole !== 'SUPER_ADMIN') return realRole;
  const state = loadState();
  return state.settings.activeDemoRole || realRole;
}

export async function resolveAuthFromRequest(req: express.Request): Promise<AuthContext | null> {
  const token = extractBearer(req);
  if (!token) return null;
  const base = token.startsWith(`${TOKEN_PREFIX}.`)
    ? verifyLocalSessionToken(token)
    : await verifySupabaseBearerToken(token);
  if (!base) return null;
  return {
    ...base,
    effectiveRole: computeEffectiveRole(base.role),
  };
}

export async function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  try {
    const auth = await resolveAuthFromRequest(req);
    if (!auth) {
      res.status(401).json({ error: 'Authentification requise. Veuillez vous connecter.' });
      return;
    }
    req.auth = auth;
    next();
  } catch {
    res.status(401).json({ error: 'Session invalide ou expirée.' });
  }
}

export function requirePermission(permission: string, options?: { useRealRoleOnly?: boolean }) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const auth = req.auth || (await resolveAuthFromRequest(req));
      if (!auth) {
        res.status(401).json({ error: 'Authentification requise.' });
        return;
      }
      req.auth = auth;
      const roleToCheck = options?.useRealRoleOnly ? auth.role : auth.effectiveRole;
      if (!hasPermission(roleToCheck, permission)) {
        res.status(403).json({
          error: `Action refusée pour le rôle ${roleToCheck} (droit requis : ${permission}).`,
        });
        return;
      }
      next();
    } catch {
      res.status(401).json({ error: 'Session invalide.' });
    }
  };
}
