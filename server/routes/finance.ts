import express from 'express';
import { z } from 'zod';
import { REFUNDABLE_SUBORDER_STATUSES, type PaymentMethod } from '../../shared/types.ts';
import { generateId, loadState, withTransaction } from '../store.ts';
import { recomputeOrderOverallStatus } from '../engine.ts';
import { escapeCsvCell, pushAudit } from '../lib/audit.ts';
import { refreshPayment, refundableAmount, releaseSubOrderFromDue } from '../lib/orders.ts';
import { requirePermission } from '../middleware/auth.ts';

export const financeRouter = express.Router();

financeRouter.post('/payments/:id/collect', requirePermission('finance'), async (req, res) => {
  const schema = z.object({
    collectedAmountXof: z.coerce.number().int().min(0),
    collectorName: z.string().min(2).max(120),
    reference: z.string().min(2).max(80),
    markRemitted: z.boolean().optional().default(true),
    note: z.string().max(240).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Saisie encaissement invalide.' });
    return;
  }
  try {
    const payment = await withTransaction((state) => {
      const pay = state.payments.find((p) => p.id === req.params.id);
      if (!pay) throw Object.assign(new Error('Paiement introuvable.'), { status: 404 });
      const order = state.orders.find((o) => o.id === pay.orderId);
      if (!order) throw Object.assign(new Error('Commande introuvable.'), { status: 404 });
      if (pay.expectedAmountXof === 0) {
        throw Object.assign(new Error('Plus rien à encaisser : la commande est annulée, retournée ou remboursée.'), {
          status: 409,
        });
      }
      if (pay.status === 'REMITTED') {
        throw Object.assign(
          new Error('Protection anti-doublon : cet encaissement est déjà reversé et verrouillé.'),
          { status: 409 }
        );
      }
      const now = new Date().toISOString();
      const prevStatus = pay.status;
      const newAmount = Math.round(parsed.data.collectedAmountXof);
      const delta = newAmount - pay.collectedAmountXof;
      if (newAmount < order.refundedXof) {
        throw Object.assign(new Error('Le montant encaissé ne peut pas être inférieur au montant déjà remboursé.'), {
          status: 400,
        });
      }

      pay.collectedAmountXof = newAmount;
      pay.collectorName = parsed.data.collectorName.trim();
      pay.reference = parsed.data.reference.trim();
      pay.collectedAt = pay.collectedAt || now;
      pay.verifiedBy = req.auth!.displayName;
      pay.note = parsed.data.note.trim() || pay.note;
      refreshPayment(pay, order);
      if (pay.status === 'COLLECTED' && parsed.data.markRemitted) {
        pay.status = 'REMITTED';
        pay.remittedAt = now;
      }

      if (delta > 0) {
        state.ledger.unshift({
          id: generateId('led'),
          direction: 'INFLOW',
          entryType: 'CUSTOMER_PAYMENT',
          amountXof: delta,
          reference: pay.reference,
          orderId: pay.orderId,
          supplierId: null,
          description: `Encaissement ${pay.method} — ${pay.orderReference} (${pay.collectorName})`,
          actor: req.auth!.displayName,
          createdAt: now,
        });
        const feePct = state.settings.mobileMoneyFeePct[pay.method] || 0;
        const totalFee = Math.round((newAmount * feePct) / 100);
        if (totalFee > 0 && !state.ledger.some((l) => l.entryType === 'PAYMENT_FEE' && l.orderId === pay.orderId)) {
          pay.paymentFeeXof = totalFee;
          state.ledger.unshift({
            id: generateId('led'),
            direction: 'OUTFLOW',
            entryType: 'PAYMENT_FEE',
            amountXof: totalFee,
            reference: `FEE-${pay.orderReference}`,
            orderId: pay.orderId,
            supplierId: null,
            description: `Commission ${pay.method} (${feePct}%) — ${pay.orderReference}`,
            actor: 'Système',
            createdAt: now,
          });
        }
      }

      if (pay.status === 'COLLECTED' || pay.status === 'REMITTED') {
        for (const sub of state.subOrders) {
          if (sub.orderId === pay.orderId && (sub.status === 'PAYMENT_PENDING' || sub.status === 'DELIVERED')) {
            sub.status = 'PAYMENT_CONFIRMED';
            sub.updatedAt = now;
            sub.history.push({
              id: generateId('h'),
              fromStatus: 'PAYMENT_PENDING',
              toStatus: 'PAYMENT_CONFIRMED',
              actor: req.auth!.displayName,
              role: req.auth!.effectiveRole,
              note: `Fonds encaissés (${newAmount} FCFA, réf. ${pay.reference}).`,
              createdAt: now,
            });
          }
        }
        recomputeOrderOverallStatus(pay.orderId, state);
      }

      pushAudit(
        state,
        'PAYMENT_COLLECTED',
        'PAYMENT',
        pay.id,
        `Encaissement ${pay.orderReference} : ${newAmount} FCFA (écart : ${pay.varianceXof} FCFA).`,
        prevStatus,
        pay.status,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return pay;
    });
    res.json(payment);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

// Sans subOrderId : rend un trop-perçu (ligne annulée après paiement, reliquat d'un remboursement partiel).
financeRouter.post('/payments/:id/refund', requirePermission('finance'), async (req, res) => {
  const schema = z.object({
    subOrderId: z.string().min(1).nullable().optional().default(null),
    amountXof: z.coerce.number().int().min(1),
    reference: z.string().trim().min(2).max(80),
    note: z.string().trim().min(3).max(240),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Remboursement invalide : montant, référence et motif sont obligatoires.' });
    return;
  }
  try {
    const payment = await withTransaction((state) => {
      const d = parsed.data;
      const actor = { name: req.auth!.displayName, role: req.auth!.effectiveRole };
      const pay = state.payments.find((p) => p.id === req.params.id);
      if (!pay) throw Object.assign(new Error('Paiement introuvable.'), { status: 404 });
      const order = state.orders.find((o) => o.id === pay.orderId);
      if (!order) throw Object.assign(new Error('Commande introuvable.'), { status: 404 });
      if (
        state.ledger.some((l) => l.entryType === 'REFUND' && l.orderId === order.id && l.reference === d.reference)
      ) {
        throw Object.assign(new Error(`Remboursement déjà enregistré avec la référence ${d.reference}.`), {
          status: 409,
        });
      }

      const now = new Date().toISOString();
      const prevStatus = pay.status;

      if (d.subOrderId) {
        const sub = state.subOrders.find((s) => s.id === d.subOrderId && s.orderId === order.id);
        if (!sub) throw Object.assign(new Error('Sous-commande introuvable sur cette commande.'), { status: 404 });
        if (!REFUNDABLE_SUBORDER_STATUSES.includes(sub.status)) {
          throw Object.assign(new Error(`${sub.reference} n'est pas remboursable à ce stade.`), { status: 409 });
        }
        releaseSubOrderFromDue(sub, 'REFUNDED', state);
        sub.history.push({
          id: generateId('h'),
          fromStatus: sub.status,
          toStatus: 'REFUNDED',
          actor: actor.name,
          role: actor.role,
          note: `Remboursement de ${d.amountXof} FCFA (réf. ${d.reference}) : ${d.note}`,
          createdAt: now,
        });
        sub.status = 'REFUNDED';
        sub.updatedAt = now;
      }

      const max = refundableAmount(pay, order);
      if (d.amountXof > max) {
        throw Object.assign(
          new Error(
            max === 0
              ? 'Rien à rembourser : aucun montant encaissé ne dépasse ce que le client doit.'
              : `Montant trop élevé : ${max} FCFA remboursables au maximum.`
          ),
          { status: 400 }
        );
      }

      order.refundedXof += d.amountXof;
      refreshPayment(pay, order);
      state.ledger.unshift({
        id: generateId('led'),
        direction: 'OUTFLOW',
        entryType: 'REFUND',
        amountXof: d.amountXof,
        reference: d.reference,
        orderId: order.id,
        supplierId: null,
        description: `Remboursement client ${order.reference} : ${d.note}`,
        actor: actor.name,
        createdAt: now,
      });
      recomputeOrderOverallStatus(order.id, state);
      pushAudit(
        state,
        'PAYMENT_REFUNDED',
        'PAYMENT',
        pay.id,
        `Remboursement ${order.reference} : ${d.amountXof} FCFA (réf. ${d.reference}).`,
        prevStatus,
        pay.status,
        actor
      );
      return pay;
    });
    res.status(201).json(payment);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

financeRouter.post('/settlements', requirePermission('finance'), async (req, res) => {
  const schema = z.object({
    supplierId: z.string().min(1),
    subOrderIds: z.array(z.string()).min(1),
    paymentMethod: z.enum(['COD', 'WAVE', 'ORANGE_MONEY', 'MTN_MOMO', 'MOOV_MONEY']),
    paymentReference: z.string().min(3).max(80),
    note: z.string().max(240).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Paramètres de règlement invalides.' });
    return;
  }
  try {
    const settlement = await withTransaction((state) => {
      const d = parsed.data;
      const supplier = state.suppliers.find((s) => s.id === d.supplierId);
      if (!supplier) throw Object.assign(new Error('Fournisseur introuvable.'), { status: 404 });

      const eligibleSubs = [];
      for (const id of d.subOrderIds) {
        const sub = state.subOrders.find((s) => s.id === id);
        if (!sub) throw Object.assign(new Error(`Sous-commande introuvable : ${id}`), { status: 404 });
        if (sub.assignedSupplierId !== supplier.id) {
          throw Object.assign(new Error(`La sous-commande ${sub.reference} n'appartient pas à ce fournisseur.`), {
            status: 400,
          });
        }
        if (sub.settlementId) {
          throw Object.assign(new Error(`Protection anti-double règlement : ${sub.reference} est déjà réglée.`), {
            status: 409,
          });
        }
        if (!['DELIVERED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'COMPLETED'].includes(sub.status)) {
          throw Object.assign(new Error(`La sous-commande ${sub.reference} n'est pas encore livrée.`), {
            status: 400,
          });
        }
        const pay = state.payments.find((p) => p.orderId === sub.orderId);
        if (!pay || (pay.status !== 'COLLECTED' && pay.status !== 'REMITTED')) {
          throw Object.assign(
            new Error(
              `Fonds client non encaissés pour ${sub.reference} — impossible de régler le fournisseur avant encaissement.`
            ),
            { status: 400 }
          );
        }
        eligibleSubs.push(sub);
      }

      const amountXof = eligibleSubs.reduce((sum, s) => sum + s.supplierTotalCostXof, 0);
      const now = new Date().toISOString();
      const settId = generateId('sett');
      const settRef = `SETT-2026-${String(state.settlements.length + 1).padStart(2, '0')}`;

      const entry = {
        id: settId,
        reference: settRef,
        supplierId: supplier.id,
        subOrderIds: eligibleSubs.map((s) => s.id),
        amountXof,
        paymentMethod: d.paymentMethod as PaymentMethod,
        paymentReference: d.paymentReference.trim(),
        status: 'PAID' as const,
        preparedBy: req.auth!.displayName,
        approvedBy: req.auth!.displayName,
        note: d.note.trim() || `Reversement pour ${eligibleSubs.map((s) => s.reference).join(', ')}.`,
        createdAt: now,
        paidAt: now,
      };
      state.settlements.unshift(entry);

      for (const sub of eligibleSubs) {
        sub.settlementId = settId;
        sub.status = 'COMPLETED';
        sub.updatedAt = now;
        sub.history.push({
          id: generateId('h'),
          fromStatus: 'PAYMENT_CONFIRMED',
          toStatus: 'COMPLETED',
          actor: req.auth!.displayName,
          role: req.auth!.effectiveRole,
          note: `Règlement fournisseur validé (${settRef} · ${d.paymentReference}).`,
          createdAt: now,
        });
        recomputeOrderOverallStatus(sub.orderId, state);
      }

      state.ledger.unshift({
        id: generateId('led'),
        direction: 'OUTFLOW',
        entryType: 'SUPPLIER_SETTLEMENT',
        amountXof,
        reference: d.paymentReference.trim(),
        orderId: eligibleSubs[0]?.orderId || null,
        supplierId: supplier.id,
        description: `Règlement ${supplier.businessName} — ${settRef}`,
        actor: req.auth!.displayName,
        createdAt: now,
      });

      pushAudit(
        state,
        'SETTLEMENT_PAID',
        'SETTLEMENT',
        settId,
        `Reversement ${settRef} (${amountXof} FCFA) vers ${supplier.businessName} — réf. ${d.paymentReference}.`,
        'DUE',
        'PAID',
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return entry;
    });
    res.status(201).json(settlement);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

financeRouter.post('/expenses', requirePermission('finance'), async (req, res) => {
  const schema = z.object({
    category: z.enum(['LOGISTICS_EXTRA', 'PACKAGING', 'COMMUNICATION', 'FAILED_DELIVERY', 'MARKETING', 'OTHER']),
    label: z.string().min(3).max(160),
    amountXof: z.coerce.number().int().min(50),
    orderId: z.string().nullable().optional().default(null),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Dépense invalide.' });
    return;
  }
  const expense = await withTransaction((state) => {
    const now = new Date().toISOString();
    const ref = `EXP-2026-${String(state.expenses.length + 1).padStart(2, '0')}`;
    const entry = {
      id: generateId('exp'),
      category: parsed.data.category,
      label: parsed.data.label.trim(),
      amountXof: Math.round(parsed.data.amountXof),
      orderId: parsed.data.orderId,
      reference: ref,
      recordedBy: req.auth!.displayName,
      createdAt: now,
    };
    state.expenses.unshift(entry);
    state.ledger.unshift({
      id: generateId('led'),
      direction: 'OUTFLOW',
      entryType: 'EXPENSE',
      amountXof: entry.amountXof,
      reference: ref,
      orderId: entry.orderId,
      supplierId: null,
      description: entry.label,
      actor: req.auth!.displayName,
      createdAt: now,
    });
    pushAudit(
      state,
      'EXPENSE_RECORDED',
      'EXPENSE',
      entry.id,
      `Dépense ${ref} : ${entry.label} (${entry.amountXof} FCFA).`,
      null,
      null,
      { name: req.auth!.displayName, role: req.auth!.effectiveRole }
    );
    return entry;
  });
  res.status(201).json(expense);
});

financeRouter.get('/finance/export-csv', requirePermission('finance'), (_req, res) => {
  const state = loadState();
  const headers = ['Date', 'Direction', 'Type', 'Reference', 'Description', 'Montant_XOF', 'Acteur'];
  const rows = state.ledger.map((l) =>
    [l.createdAt, l.direction, l.entryType, l.reference, l.description, l.amountXof, l.actor]
      .map(escapeCsvCell)
      .join(';')
  );
  const csv = [headers.join(';'), ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="babisource-grand-livre-fcfa.csv"');
  res.send('\uFEFF' + csv);
});
