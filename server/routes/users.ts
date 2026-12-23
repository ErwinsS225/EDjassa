import express from 'express';
import { z } from 'zod';
import type { RoleCode, StaffUserAccount } from '../../shared/types.ts';
import { withTransaction } from '../store.ts';
import { pushAudit } from '../lib/audit.ts';
import { createStaffUser, listStaffUsers, updateStaffUser } from '../lib/staffUsers.ts';
import { getLocalAdminEmail, requirePermission } from '../middleware/auth.ts';
import { getSupabaseClient } from '../supabase.ts';

export const usersRouter = express.Router();

const STAFF_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'CATALOG_MANAGER',
  'ORDER_OPERATOR',
  'FINANCE_MANAGER',
  'LOGISTICS_MANAGER',
  'CUSTOMER_SUPPORT',
  'SUPPLIER',
  'COURIER',
] as const;

usersRouter.get('/', requirePermission('settings', { useRealRoleOnly: true }), async (_req, res) => {
  const users: StaffUserAccount[] = [];
  const primaryEmail = getLocalAdminEmail();
  if (primaryEmail) {
    users.push({
      id: 'primary-admin',
      email: primaryEmail,
      displayName: 'Administrateur principal',
      role: 'SUPER_ADMIN',
      isActive: true,
      isPrimaryAdmin: true,
      authSource: 'local_admin',
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  users.push(...listStaffUsers());

  // Enrich with Supabase Auth users if public.user_roles is deployed
  const sb = getSupabaseClient();
  let supabaseUsersLoaded = false;
  if (sb) {
    const { data: roleRows, error } = await sb
      .from('user_roles')
      .select('user_id, role_code, assigned_at');
    if (!error && roleRows) {
      supabaseUsersLoaded = true;
      const { data: profiles } = await sb.from('profiles').select('id, email, full_name, is_active, created_at, updated_at');
      const profileMap = new Map((profiles || []).map((p) => [p.id as string, p]));
      for (const r of roleRows) {
        const prof = profileMap.get(r.user_id as string);
        if (!prof) continue;
        if (users.some((u) => u.email.toLowerCase() === String(prof.email).toLowerCase())) continue;
        users.push({
          id: `sb:${r.user_id}:${r.role_code}`,
          email: String(prof.email),
          displayName: String(prof.full_name || prof.email),
          role: r.role_code as RoleCode,
          isActive: Boolean(prof.is_active ?? true),
          authSource: 'supabase',
          createdAt: String(prof.created_at || r.assigned_at || new Date().toISOString()),
          updatedAt: String(prof.updated_at || r.assigned_at || new Date().toISOString()),
        });
      }
    }
  }

  res.json({ users, supabaseUsersLoaded });
});

usersRouter.post('/', requirePermission('settings', { useRealRoleOnly: true }), async (req, res) => {
  const schema = z.object({
    email: z.string().trim().toLowerCase().email('Adresse e-mail invalide.').max(160),
    displayName: z.string().trim().min(2, 'Nom requis (2 caractères min.).').max(100),
    role: z.enum(STAFF_ROLES),
    supplierId: z.string().trim().max(80).nullable().optional(),
    courierId: z.string().trim().max(80).nullable().optional(),
    password: z.string().min(8, 'Mot de passe requis (8 caractères min.).').max(128),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Données utilisateur invalides.' });
    return;
  }

  if (parsed.data.role === 'SUPPLIER' && !parsed.data.supplierId) {
    res.status(400).json({ error: 'Sélectionnez le fournisseur associé à ce compte portail.' });
    return;
  }
  if (parsed.data.role === 'COURIER' && !parsed.data.courierId) {
    res.status(400).json({ error: 'Sélectionnez le livreur associé à ce compte portail.' });
    return;
  }

  try {
    const primaryEmail = getLocalAdminEmail();
    if (primaryEmail && primaryEmail.toLowerCase() === parsed.data.email) {
      res.status(409).json({ error: 'Cette adresse correspond déjà au compte administrateur principal.' });
      return;
    }

    const created = createStaffUser({
      email: parsed.data.email,
      displayName: parsed.data.displayName,
      role: parsed.data.role as RoleCode,
      supplierId: parsed.data.supplierId ?? null,
      courierId: parsed.data.courierId ?? null,
      password: parsed.data.password,
    });

    await withTransaction((state) => {
      pushAudit(
        state,
        'USER_CREATED',
        'USER',
        created.id,
        `Création opérateur ${created.displayName} (${created.email}) — rôle ${created.role}.`,
        null,
        created.role,
        { name: req.auth!.displayName, role: req.auth!.role }
      );
    });

    res.status(201).json(created);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Impossible de créer le compte.' });
  }
});

usersRouter.patch('/:id', requirePermission('settings', { useRealRoleOnly: true }), async (req, res) => {
  const id = String(req.params.id || '');
  if (id === 'primary-admin' || id.startsWith('sb:')) {
    res.status(400).json({
      error: id === 'primary-admin'
        ? 'Le compte administrateur principal ne peut pas être désactivé ni rétrogradé ici.'
        : 'Les rôles Supabase se gèrent depuis Supabase > Table Editor > user_roles.',
    });
    return;
  }

  const schema = z.object({
    displayName: z.string().trim().min(2).max(100).optional(),
    role: z.enum(STAFF_ROLES).optional(),
    supplierId: z.string().trim().max(80).nullable().optional(),
    courierId: z.string().trim().max(80).nullable().optional(),
    isActive: z.boolean().optional(),
    password: z.string().min(8).max(128).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Modification invalide.' });
    return;
  }

  try {
    const { previous, updated } = updateStaffUser(id, {
      displayName: parsed.data.displayName,
      role: parsed.data.role as RoleCode | undefined,
      supplierId: parsed.data.supplierId,
      courierId: parsed.data.courierId,
      isActive: parsed.data.isActive,
      password: parsed.data.password,
    });

    await withTransaction((state) => {
      pushAudit(
        state,
        'USER_UPDATED',
        'USER',
        updated.id,
        `Mise à jour compte ${updated.displayName} (${updated.email}).`,
        `${previous.role} · ${previous.isActive ? 'actif' : 'désactivé'}`,
        `${updated.role} · ${updated.isActive ? 'actif' : 'désactivé'}`,
        { name: req.auth!.displayName, role: req.auth!.role }
      );
    });

    res.json(updated);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Impossible de modifier ce compte.' });
  }
});
