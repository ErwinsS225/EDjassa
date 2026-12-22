import express from 'express';
import {
  isSupabaseActive,
  loadState,
  refreshSupabaseBridge,
  resetToSeed,
  withTransaction,
} from '../store.ts';
import { checkSupabaseStatus, getMigrationSql } from '../supabase.ts';
import {
  availableToSell,
  computeDashboardMetrics,
  computeSupplierReliability,
  isOfferStale,
  refreshStaleOffers,
} from '../engine.ts';
import { pushAudit } from '../lib/audit.ts';
import { toStaffSubOrder } from '../lib/orders.ts';
import { requireAuth, requirePermission } from '../middleware/auth.ts';

export const systemRouter = express.Router();

systemRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    currency: 'XOF',
    timezone: 'Africa/Abidjan',
    supabaseActive: isSupabaseActive(),
  });
});

systemRouter.get('/supabase/status', requirePermission('settings', { useRealRoleOnly: true }), async (_req, res) => {
  try {
    const info = await checkSupabaseStatus();
    res.json({ ...info, bridgeActive: isSupabaseActive() });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

systemRouter.get('/supabase/sql', requirePermission('settings', { useRealRoleOnly: true }), (req, res) => {
  const file = req.query.file === '002' ? '002' : '001';
  const sql = getMigrationSql(file);
  res.json({ file, sql });
});

systemRouter.post('/supabase/sync', requirePermission('settings', { useRealRoleOnly: true }), async (req, res) => {
  try {
    const seedIfEmpty = Boolean(req.body?.seedIfEmpty);
    const info = await refreshSupabaseBridge(seedIfEmpty);
    res.json({ ...info, bridgeActive: isSupabaseActive() });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

systemRouter.get('/bootstrap', requireAuth, (req, res) => {
  const state = loadState();
  const period = '30d';
  const enrichedSuppliers = state.suppliers.map((s) => ({
    ...s,
    reliability: computeSupplierReliability(s.id, state),
    offerCount: state.offers.filter((o) => o.supplierId === s.id).length,
    dueBalanceXof: state.subOrders
      .filter(
        (sub) =>
          sub.assignedSupplierId === s.id &&
          ['DELIVERED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'COMPLETED'].includes(sub.status) &&
          !sub.settlementId
      )
      .reduce((sum, sub) => sum + sub.supplierTotalCostXof, 0),
    paidTotalXof: state.settlements
      .filter((st) => st.supplierId === s.id && st.status === 'PAID')
      .reduce((sum, st) => sum + st.amountXof, 0),
  }));

  const enrichedOffers = state.offers.map((o) => ({
    ...o,
    availableToSell: availableToSell(o),
    isStale: isOfferStale(o, state),
  }));

  res.json({
    ...state,
    suppliers: enrichedSuppliers,
    offers: enrichedOffers,
    subOrders: state.subOrders.map(toStaffSubOrder),
    metrics: computeDashboardMetrics(period, state),
    currentUser: req.auth,
  });
});

systemRouter.get('/dashboard', requireAuth, (req, res) => {
  const period = String(req.query.period || '30d');
  const state = loadState();
  res.json(computeDashboardMetrics(period, state));
});

systemRouter.post('/inventory/sweep-stale', requirePermission('inventory'), async (req, res) => {
  const expiredCount = await withTransaction((state) => {
    const count = refreshStaleOffers(state);
    if (count > 0) {
      pushAudit(
        state,
        'STALE_STOCK_SWEEP',
        'INVENTORY',
        'ALL',
        `${count} offre(s) passée(s) automatiquement en À confirmer (validité dépassée).`,
        null,
        `${count} expirées`,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
    }
    return count;
  });
  res.json({ expiredCount });
});

systemRouter.post('/demo/reset', requirePermission('settings', { useRealRoleOnly: true }), async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    res.status(403).json({ error: 'Réinitialisation de démonstration désactivée en production.' });
    return;
  }
  const state = resetToSeed();
  res.json({ ok: true, ordersCount: state.orders.length });
});
