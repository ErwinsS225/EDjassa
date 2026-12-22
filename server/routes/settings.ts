import express from 'express';
import { z } from 'zod';
import type { RoleCode } from '../../shared/types.ts';
import { withTransaction } from '../store.ts';
import { pushAudit } from '../lib/audit.ts';
import { requirePermission } from '../middleware/auth.ts';

export const settingsRouter = express.Router();

const settingsPatchSchema = z.object({
  platformName: z.string().min(2).max(80).optional(),
  defaultAttributionMode: z.enum(['MANUAL', 'PRIORITY', 'AUTO_SCORE']).optional(),
  requireHumanValidationBeforeDispatch: z.boolean().optional(),
  defaultStockValidityHours: z.coerce.number().int().min(1).max(720).optional(),
  multiSupplierShippingRule: z.enum(['PER_SUBORDER', 'GROUPED_FLAT']).optional(),
  returnPolicyDays: z.coerce.number().int().min(0).max(90).optional(),
  activeDemoRole: z
    .enum([
      'SUPER_ADMIN',
      'ADMIN',
      'CATALOG_MANAGER',
      'ORDER_OPERATOR',
      'FINANCE_MANAGER',
      'LOGISTICS_MANAGER',
    ])
    .optional(),
});

settingsRouter.patch('/', requirePermission('settings', { useRealRoleOnly: true }), async (req, res) => {
  const parsed = settingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Paramètres invalides.', details: parsed.error.flatten() });
    return;
  }
  const updated = await withTransaction((state) => {
    const prevMode = state.settings.defaultAttributionMode;
    const d = parsed.data;
    if (d.platformName !== undefined) state.settings.platformName = d.platformName.trim();
    if (d.defaultAttributionMode !== undefined) state.settings.defaultAttributionMode = d.defaultAttributionMode;
    if (d.requireHumanValidationBeforeDispatch !== undefined) {
      state.settings.requireHumanValidationBeforeDispatch = d.requireHumanValidationBeforeDispatch;
    }
    if (d.defaultStockValidityHours !== undefined) state.settings.defaultStockValidityHours = d.defaultStockValidityHours;
    if (d.multiSupplierShippingRule !== undefined) state.settings.multiSupplierShippingRule = d.multiSupplierShippingRule;
    if (d.returnPolicyDays !== undefined) state.settings.returnPolicyDays = d.returnPolicyDays;
    if (d.activeDemoRole !== undefined) state.settings.activeDemoRole = d.activeDemoRole as RoleCode;

    if (prevMode !== state.settings.defaultAttributionMode) {
      pushAudit(
        state,
        'SETTINGS_UPDATED',
        'SETTINGS',
        'global',
        "Mode d'attribution par défaut modifié.",
        prevMode,
        state.settings.defaultAttributionMode,
        { name: req.auth!.displayName, role: req.auth!.role }
      );
    }
    return state.settings;
  });
  res.json(updated);
});
