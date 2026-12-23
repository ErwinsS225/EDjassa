import express from 'express';
import { z } from 'zod';
import type { PaymentMethod, RoleCode } from '../../shared/types.ts';
import { withTransaction } from '../store.ts';
import { pushAudit } from '../lib/audit.ts';
import { requirePermission } from '../middleware/auth.ts';
import { isProductionMode } from '../lib/env.ts';

export const settingsRouter = express.Router();

const PAYMENT_METHODS = ['COD', 'WAVE', 'ORANGE_MONEY', 'MTN_MOMO', 'MOOV_MONEY'] as const;

const settingsPatchSchema = z.object({
  platformName: z.string().trim().min(2).max(80).optional(),
  defaultAttributionMode: z.enum(['MANUAL', 'PRIORITY', 'AUTO_SCORE']).optional(),
  requireHumanValidationBeforeDispatch: z.boolean().optional(),
  defaultStockValidityHours: z.coerce.number().int().min(1).max(720).optional(),
  multiSupplierShippingRule: z.enum(['PER_SUBORDER', 'GROUPED_FLAT']).optional(),
  returnPolicyDays: z.coerce.number().int().min(0).max(90).optional(),
  enabledPaymentMethods: z.array(z.enum(PAYMENT_METHODS)).min(1).optional(),
  mobileMoneyFeePct: z
    .object({
      COD: z.coerce.number().min(0).max(20).optional(),
      WAVE: z.coerce.number().min(0).max(20).optional(),
      ORANGE_MONEY: z.coerce.number().min(0).max(20).optional(),
      MTN_MOMO: z.coerce.number().min(0).max(20).optional(),
      MOOV_MONEY: z.coerce.number().min(0).max(20).optional(),
    })
    .optional(),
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
  try {
    const updated = await withTransaction((state) => {
      const actor = { name: req.auth!.displayName, role: req.auth!.role };
      const d = parsed.data;
      const changes: Array<{ label: string; before: string; after: string }> = [];

    if (d.platformName !== undefined && d.platformName !== state.settings.platformName) {
      changes.push({ label: 'Nom plateforme', before: state.settings.platformName, after: d.platformName });
      state.settings.platformName = d.platformName;
    }
    if (d.defaultAttributionMode !== undefined && d.defaultAttributionMode !== state.settings.defaultAttributionMode) {
      changes.push({ label: "Mode d'attribution", before: state.settings.defaultAttributionMode, after: d.defaultAttributionMode });
      state.settings.defaultAttributionMode = d.defaultAttributionMode;
    }
    if (
      d.requireHumanValidationBeforeDispatch !== undefined &&
      d.requireHumanValidationBeforeDispatch !== state.settings.requireHumanValidationBeforeDispatch
    ) {
      changes.push({
        label: 'Validation humaine',
        before: String(state.settings.requireHumanValidationBeforeDispatch),
        after: String(d.requireHumanValidationBeforeDispatch),
      });
      state.settings.requireHumanValidationBeforeDispatch = d.requireHumanValidationBeforeDispatch;
    }
    if (d.defaultStockValidityHours !== undefined && d.defaultStockValidityHours !== state.settings.defaultStockValidityHours) {
      changes.push({
        label: 'Validité stock (h)',
        before: String(state.settings.defaultStockValidityHours),
        after: String(d.defaultStockValidityHours),
      });
      state.settings.defaultStockValidityHours = d.defaultStockValidityHours;
    }
    if (d.multiSupplierShippingRule !== undefined && d.multiSupplierShippingRule !== state.settings.multiSupplierShippingRule) {
      changes.push({
        label: 'Règle livraison multi-fournisseurs',
        before: state.settings.multiSupplierShippingRule,
        after: d.multiSupplierShippingRule,
      });
      state.settings.multiSupplierShippingRule = d.multiSupplierShippingRule;
    }
    if (d.returnPolicyDays !== undefined && d.returnPolicyDays !== state.settings.returnPolicyDays) {
      changes.push({
        label: 'Délai retour (jours)',
        before: String(state.settings.returnPolicyDays),
        after: String(d.returnPolicyDays),
      });
      state.settings.returnPolicyDays = d.returnPolicyDays;
    }
    if (d.enabledPaymentMethods !== undefined) {
      const nextMethods = Array.from(new Set(d.enabledPaymentMethods)) as PaymentMethod[];
      const prevJoined = state.settings.enabledPaymentMethods.join(',');
      const nextJoined = nextMethods.join(',');
      if (prevJoined !== nextJoined) {
        changes.push({ label: 'Moyens de paiement', before: prevJoined, after: nextJoined });
        state.settings.enabledPaymentMethods = nextMethods;
      }
    }
    if (d.mobileMoneyFeePct !== undefined) {
      const prevFees = JSON.stringify(state.settings.mobileMoneyFeePct);
      for (const m of PAYMENT_METHODS) {
        const val = d.mobileMoneyFeePct[m];
        if (val !== undefined) {
          state.settings.mobileMoneyFeePct[m] = Math.round(val * 100) / 100;
        }
      }
      const nextFees = JSON.stringify(state.settings.mobileMoneyFeePct);
      if (prevFees !== nextFees) {
        changes.push({ label: 'Frais paiement (%)', before: prevFees, after: nextFees });
      }
    }
    if (d.activeDemoRole !== undefined && d.activeDemoRole !== state.settings.activeDemoRole) {
      if (isProductionMode()) {
        throw Object.assign(new Error('Changement de rôle simulé désactivé en production.'), { status: 403 });
      }
      changes.push({ label: 'Rôle simulé RBAC', before: state.settings.activeDemoRole, after: d.activeDemoRole });
      state.settings.activeDemoRole = d.activeDemoRole as RoleCode;
    }

    for (const c of changes) {
      pushAudit(state, 'SETTINGS_UPDATED', 'SETTINGS', 'global', `Paramètre modifié : ${c.label}.`, c.before, c.after, actor);
    }
      return state.settings;
    });
    res.json(updated);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});
