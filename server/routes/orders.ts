import express from 'express';
import { z } from 'zod';
import type { OrderStatus, PaymentMethod } from '../../shared/types.ts';
import {
  ALLOWED_SUBORDER_TRANSITIONS,
  ASSIGNABLE_SUBORDER_STATUSES,
  NOT_DUE_SUBORDER_STATUSES,
  ORDER_STATUS_LABELS,
} from '../../shared/types.ts';
import { generateId, loadState, withTransaction } from '../store.ts';
import { buildWhatsAppTemplate, rankSupplierCandidates, recomputeOrderOverallStatus } from '../engine.ts';
import { pushAudit } from '../lib/audit.ts';
import { generateDeliveryCode, releaseSubOrderFromDue, toStaffSubOrder } from '../lib/orders.ts';
import { requireAuth, requirePermission } from '../middleware/auth.ts';

export const ordersRouter = express.Router();

// Un code à 4 chiffres se devine en quelques milliers d'essais : 5 erreurs bloquent la commande 15 min.
const MAX_CODE_FAILURES = 5;
const CODE_LOCK_MS = 15 * 60 * 1000;
const codeFailures = new Map<string, { count: number; lastAt: number }>();

function checkDeliveryCode(orderId: string, expected: string, given: string | undefined): void {
  if (!given?.trim()) {
    throw Object.assign(new Error('Code de confirmation du client obligatoire pour valider la livraison.'), {
      status: 400,
    });
  }
  const seen = codeFailures.get(orderId);
  const active = seen && Date.now() - seen.lastAt < CODE_LOCK_MS ? seen.count : 0;
  if (active >= MAX_CODE_FAILURES) {
    throw Object.assign(new Error('Trop de codes erronés sur cette commande. Réessayez dans 15 minutes.'), {
      status: 429,
    });
  }
  if (given.trim() !== expected) {
    codeFailures.set(orderId, { count: active + 1, lastAt: Date.now() });
    throw Object.assign(new Error('Code de confirmation incorrect. Demandez au client le code reçu avec sa commande.'), {
      status: 400,
    });
  }
  codeFailures.delete(orderId);
}

ordersRouter.post('/orders', requirePermission('orders'), async (req, res) => {
  const schema = z.object({
    customerName: z.string().min(2).max(120),
    customerPhone: z.string().min(8).max(30),
    commune: z.string().min(2).max(60),
    addressLandmark: z.string().min(4).max(240),
    paymentMethod: z.enum(['COD', 'WAVE', 'ORANGE_MONEY', 'MTN_MOMO', 'MOOV_MONEY']),
    items: z
      .array(
        z.object({
          productId: z.string().min(1),
          variantLabel: z.string().max(80).optional().default('Standard'),
          quantity: z.coerce.number().int().min(1).max(50),
        })
      )
      .min(1),
    notes: z.string().max(300).optional().default(''),
    autoAssignMode: z.enum(['MANUAL', 'PRIORITY', 'AUTO_SCORE']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Commande invalide.', details: parsed.error.flatten() });
    return;
  }
  try {
    const created = await withTransaction((state) => {
      const d = parsed.data;
      const now = new Date().toISOString();
      const orderNum = 101 + state.orders.length + Math.floor(Math.random() * 5);
      const ref = `CMD-2026-${orderNum}`;
      const zone = state.deliveryZones.find((z) => z.commune.toLowerCase() === d.commune.toLowerCase());
      const baseCustomerFee = zone ? zone.customerFeeXof : 2000;
      const baseCourierCost = zone ? zone.courierCostXof : 1500;

      const items = d.items.map((item) => {
        const prod = state.products.find((p) => p.id === item.productId);
        if (!prod) throw Object.assign(new Error(`Produit introuvable : ${item.productId}`), { status: 400 });
        return {
          id: generateId('oi'),
          productId: prod.id,
          variantLabel: item.variantLabel || prod.variants[0]?.label || 'Standard',
          productNameSnapshot: prod.name,
          skuSnapshot: prod.sku,
          unitPublicPriceXof: prod.publicPriceXof,
          quantity: item.quantity,
          lineTotalXof: prod.publicPriceXof * item.quantity,
        };
      });

      const subtotalXof = items.reduce((s, i) => s + i.lineTotalXof, 0);
      const feeRule = state.settings.multiSupplierShippingRule;
      const deliveryFeeChargedXof = feeRule === 'PER_SUBORDER' ? baseCustomerFee * items.length : baseCustomerFee;
      const logisticsCostBorneXof =
        feeRule === 'PER_SUBORDER' ? Math.round(baseCourierCost * items.length * 0.85) : baseCourierCost;
      const totalCustomerXof = subtotalXof + deliveryFeeChargedXof;
      const orderId = generateId('ord');
      const confirmationCode = generateDeliveryCode();

      const mode = d.autoAssignMode || state.settings.defaultAttributionMode;
      const subOrders = items.map((item, idx) => {
        const sub: ReturnType<typeof loadState>['subOrders'][number] = {
          id: generateId('sub'),
          reference: `SUB-${orderNum}-${idx + 1}`,
          orderId,
          orderItemId: item.id,
          productId: item.productId,
          productNameSnapshot: item.productNameSnapshot,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
          unitPublicPriceXof: item.unitPublicPriceXof,
          assignedSupplierId: null,
          assignedOfferId: null,
          attributionModeUsed: null,
          attributionScore: null,
          attributionReason: 'En attente de sélection fournisseur.',
          unitPurchasePriceSnapshotXof: null,
          supplierTotalCostXof: 0,
          stockReserved: false,
          status: 'PENDING',
          rejectionReason: null,
          rejectedSupplierIds: [],
          courierId: null,
          pickupFeeAllocatedXof: Math.round(logisticsCostBorneXof / items.length),
          deliveryConfirmationCode: confirmationCode,
          deliveredAt: null,
          settlementId: null,
          whatsappLastSentAt: null,
          history: [
            {
              id: generateId('h'),
              fromStatus: null,
              toStatus: 'PENDING',
              actor: req.auth!.displayName,
              role: req.auth!.effectiveRole,
              note: 'Sous-commande créée (aucune réservation sans confirmation fournisseur).',
              createdAt: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };

        if (mode !== 'MANUAL') {
          const candidates = rankSupplierCandidates(sub, d.commune, state).filter((c) => !c.disqualifiedReason);
          const pick =
            mode === 'PRIORITY' ? [...candidates].sort((a, b) => a.priority - b.priority)[0] : candidates[0];
          if (pick) {
            sub.assignedSupplierId = pick.supplierId;
            sub.assignedOfferId = pick.offerId;
            sub.attributionModeUsed = mode;
            sub.attributionScore = pick.score;
            sub.attributionReason =
              mode === 'PRIORITY'
                ? `Pré-affecté au fournisseur prioritaire P${pick.priority} (vérification disponibilité requise).`
                : `Pré-affecté par score multi-critères (${pick.score}/100) — vérification disponibilité requise.`;
            sub.unitPurchasePriceSnapshotXof = pick.purchasePriceXof;
            sub.supplierTotalCostXof = pick.purchasePriceXof * sub.quantity;
            sub.status = 'AWAITING_SUPPLIER_CONFIRMATION';
            sub.history.push({
              id: generateId('h'),
              fromStatus: 'PENDING',
              toStatus: 'AWAITING_SUPPLIER_CONFIRMATION',
              actor: 'Moteur d’attribution',
              role: req.auth!.effectiveRole,
              note: sub.attributionReason,
              createdAt: now,
            });
          }
        }
        return sub;
      });

      const order = {
        id: orderId,
        reference: ref,
        customerId: null,
        shippingRule: feeRule,
        customerName: d.customerName.trim(),
        customerPhone: d.customerPhone.trim(),
        commune: d.commune.trim(),
        addressLandmark: d.addressLandmark.trim(),
        paymentMethod: d.paymentMethod as PaymentMethod,
        items,
        subtotalXof,
        deliveryFeeChargedXof,
        discountXof: 0,
        refundedXof: 0,
        totalCustomerXof,
        logisticsCostBorneXof,
        overallStatus: 'PENDING' as OrderStatus,
        notes: d.notes.trim(),
        createdAt: now,
        updatedAt: now,
      };

      const paymentFeePct = state.settings.mobileMoneyFeePct[order.paymentMethod] || 0;
      const payment = {
        id: generateId('pay'),
        orderId,
        orderReference: ref,
        method: order.paymentMethod,
        expectedAmountXof: totalCustomerXof,
        collectedAmountXof: 0,
        paymentFeeXof: Math.round((totalCustomerXof * paymentFeePct) / 100),
        varianceXof: -totalCustomerXof,
        collectorName: order.paymentMethod === 'COD' ? 'À assigner' : `Passerelle ${order.paymentMethod}`,
        courierId: null,
        reference: `${order.paymentMethod}-${orderNum}`,
        status: 'PENDING' as const,
        collectedAt: null,
        remittedAt: null,
        verifiedBy: null,
        note:
          order.paymentMethod === 'COD'
            ? 'Paiement attendu à la livraison.'
            : 'Paiement Mobile Money en attente de confirmation.',
        createdAt: now,
      };

      state.orders.unshift(order);
      state.subOrders.unshift(...subOrders);
      state.payments.unshift(payment);
      recomputeOrderOverallStatus(orderId, state);

      pushAudit(
        state,
        'ORDER_CREATED',
        'ORDER',
        orderId,
        `Nouvelle commande ${ref} (${items.length} sous-commande(s), ${totalCustomerXof} FCFA).`,
        null,
        order.overallStatus,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      // Seule réponse qui montre le code au back-office : il faut le dicter au client au téléphone
      return { order, subOrders: subOrders.map(toStaffSubOrder), payment, deliveryConfirmationCode: confirmationCode };
    });
    res.status(201).json(created);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

// Client ayant perdu son code : on en émet un nouveau, tracé au journal d'audit, sans révéler l'ancien.
ordersRouter.post('/orders/:id/delivery-code', requirePermission('orders'), async (req, res) => {
  try {
    const result = await withTransaction((state) => {
      const order = state.orders.find((o) => o.id === req.params.id);
      if (!order) throw Object.assign(new Error('Commande introuvable.'), { status: 404 });
      const pending = state.subOrders.filter(
        (s) => s.orderId === order.id && !s.deliveredAt && !NOT_DUE_SUBORDER_STATUSES.includes(s.status)
      );
      if (pending.length === 0) {
        throw Object.assign(new Error('Aucun colis en attente de livraison sur cette commande.'), { status: 409 });
      }
      const code = generateDeliveryCode();
      const now = new Date().toISOString();
      for (const sub of pending) {
        sub.deliveryConfirmationCode = code;
        sub.updatedAt = now;
      }
      pushAudit(
        state,
        'DELIVERY_CODE_REISSUED',
        'ORDER',
        order.id,
        `Nouveau code de remise émis pour ${order.reference} (${pending.length} colis).`,
        null,
        null,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return { deliveryConfirmationCode: code };
    });
    res.json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

ordersRouter.get('/suborders/:id/candidates', requireAuth, (req, res) => {
  const state = loadState();
  const sub = state.subOrders.find((s) => s.id === req.params.id);
  if (!sub) {
    res.status(404).json({ error: 'Sous-commande introuvable.' });
    return;
  }
  const order = state.orders.find((o) => o.id === sub.orderId);
  const candidates = rankSupplierCandidates(sub, order?.commune || 'Plateau', state);
  res.json({ candidates });
});

ordersRouter.post('/suborders/:id/assign', requirePermission('orders'), async (req, res) => {
  const schema = z.object({
    offerId: z.string().min(1),
    mode: z.enum(['MANUAL', 'PRIORITY', 'AUTO_SCORE']).default('MANUAL'),
    reason: z.string().max(240).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Attribution invalide.' });
    return;
  }
  try {
    const result = await withTransaction((state) => {
      const sub = state.subOrders.find((s) => s.id === req.params.id);
      if (!sub) throw Object.assign(new Error('Sous-commande introuvable.'), { status: 404 });
      if (sub.settlementId) {
        throw Object.assign(new Error('Sous-commande déjà réglée — réattribution interdite.'), { status: 400 });
      }
      if (!ASSIGNABLE_SUBORDER_STATUSES.includes(sub.status)) {
        throw Object.assign(
          new Error(`Réattribution impossible au statut « ${ORDER_STATUS_LABELS[sub.status]} ».`),
          { status: 409 }
        );
      }
      const offer = state.offers.find((o) => o.id === parsed.data.offerId);
      if (!offer) throw Object.assign(new Error('Offre fournisseur introuvable.'), { status: 404 });
      if (offer.productId !== sub.productId) {
        throw Object.assign(new Error('Cette offre concerne un autre produit que celui commandé.'), { status: 400 });
      }
      if (!offer.isActive) {
        throw Object.assign(new Error('Cette offre fournisseur est désactivée.'), { status: 400 });
      }
      const supplier = state.suppliers.find((s) => s.id === offer.supplierId);
      if (!supplier || supplier.status !== 'ACTIVE') {
        throw Object.assign(new Error("Impossible d'attribuer à un fournisseur non actif."), { status: 400 });
      }

      if (sub.stockReserved && sub.assignedOfferId) {
        const oldOffer = state.offers.find((o) => o.id === sub.assignedOfferId);
        if (oldOffer) oldOffer.reservedQty = Math.max(0, oldOffer.reservedQty - sub.quantity);
        sub.stockReserved = false;
      }

      const order = state.orders.find((o) => o.id === sub.orderId);
      const ranked = rankSupplierCandidates(sub, order?.commune || 'Plateau', state);
      const candidate = ranked.find((c) => c.offerId === offer.id);
      const prevStatus = sub.status;
      const now = new Date().toISOString();

      sub.assignedSupplierId = supplier.id;
      sub.assignedOfferId = offer.id;
      sub.attributionModeUsed = parsed.data.mode;
      sub.attributionScore = candidate?.score ?? null;
      sub.attributionReason =
        parsed.data.reason ||
        `Attribué à ${supplier.businessName} (${parsed.data.mode}). Vérification disponibilité obligatoire avant préparation.`;
      sub.unitPurchasePriceSnapshotXof = offer.purchasePriceXof;
      sub.supplierTotalCostXof = offer.purchasePriceXof * sub.quantity;
      sub.rejectionReason = null;
      sub.status = 'AWAITING_SUPPLIER_CONFIRMATION';
      sub.updatedAt = now;
      sub.history.push({
        id: generateId('h'),
        fromStatus: prevStatus,
        toStatus: 'AWAITING_SUPPLIER_CONFIRMATION',
        actor: req.auth!.displayName,
        role: req.auth!.effectiveRole,
        note: sub.attributionReason,
        createdAt: now,
      });

      recomputeOrderOverallStatus(sub.orderId, state);
      pushAudit(
        state,
        'SUBORDER_ASSIGNED',
        'SUB_ORDER',
        sub.id,
        `Attribution ${sub.reference} → ${supplier.businessName} (PA snapshot: ${offer.purchasePriceXof} FCFA).`,
        prevStatus,
        'AWAITING_SUPPLIER_CONFIRMATION',
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return toStaffSubOrder(sub);
    });
    res.json(result);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

ordersRouter.post('/suborders/:id/transition', requirePermission('orders'), async (req, res) => {
  const schema = z.object({
    toStatus: z.string().min(1),
    note: z.string().max(300).optional().default(''),
    courierId: z.string().nullable().optional(),
    deliveryConfirmationCode: z.string().max(12).optional(),
    rejectionReason: z.string().max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Transition invalide.' });
    return;
  }
  try {
    const updated = await withTransaction((state) => {
      const sub = state.subOrders.find((s) => s.id === req.params.id);
      if (!sub) throw Object.assign(new Error('Sous-commande introuvable.'), { status: 404 });
      const target = parsed.data.toStatus as OrderStatus;
      if (target === 'REFUNDED') {
        throw Object.assign(
          new Error('Un remboursement se saisit dans Finance, avec son montant et sa référence de paiement.'),
          { status: 400 }
        );
      }
      const allowed = ALLOWED_SUBORDER_TRANSITIONS[sub.status] || [];
      if (!allowed.includes(target)) {
        throw Object.assign(new Error(`Transition interdite : ${sub.status} → ${target}.`), { status: 400 });
      }

      // Litige ou retour ne doivent pas servir à clôturer un colis jamais remis avec le code client
      if (['PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'COMPLETED'].includes(target) && !sub.deliveredAt) {
        throw Object.assign(new Error('Ce colis n’a pas été livré avec le code du client.'), { status: 400 });
      }

      const now = new Date().toISOString();
      const prevStatus = sub.status;

      if (target === 'CANCELLED' || target === 'RETURNED') releaseSubOrderFromDue(sub, target, state);

      if (target === 'SUPPLIER_CONFIRMED') {
        if (!sub.assignedOfferId || !sub.assignedSupplierId) {
          throw Object.assign(new Error('Aucun fournisseur attribué pour confirmer.'), { status: 400 });
        }
        const offer = state.offers.find((o) => o.id === sub.assignedOfferId);
        if (!offer) throw Object.assign(new Error('Offre introuvable.'), { status: 404 });
        const free = Math.max(0, (offer.verifiedQty > 0 ? offer.verifiedQty : offer.declaredQty) - offer.reservedQty);
        if (free < sub.quantity) {
          throw Object.assign(
            new Error(`Stock insuffisant pour réserver (${free} dispo pour ${sub.quantity} demandé).`),
            { status: 409 }
          );
        }
        const prevReserved = offer.reservedQty;
        const prevVerified = offer.verifiedQty;
        offer.verifiedQty = Math.max(offer.verifiedQty, offer.declaredQty);
        offer.reservedQty += sub.quantity;
        offer.lastStockCheckAt = now;
        const remaining = offer.verifiedQty - offer.reservedQty;
        offer.stockStatus = remaining <= 0 ? 'RESERVED' : remaining <= 5 ? 'LOW_STOCK' : 'AVAILABLE';
        offer.updatedAt = now;
        sub.stockReserved = true;

        state.inventoryEvents.unshift({
          id: generateId('iev'),
          offerId: offer.id,
          supplierId: offer.supplierId,
          productId: offer.productId,
          type: 'RESERVE',
          previousDeclaredQty: offer.declaredQty,
          newDeclaredQty: offer.declaredQty,
          previousVerifiedQty: prevVerified,
          newVerifiedQty: offer.verifiedQty,
          previousReservedQty: prevReserved,
          newReservedQty: offer.reservedQty,
          source: 'ORDER_CONFIRM',
          actor: req.auth!.displayName,
          note: `Réservation atomique de ${sub.quantity} unité(s) pour ${sub.reference}.`,
          createdAt: now,
        });
      }

      if (target === 'SUPPLIER_REJECTED') {
        if (sub.assignedOfferId) {
          const offer = state.offers.find((o) => o.id === sub.assignedOfferId);
          if (offer) {
            if (sub.stockReserved) offer.reservedQty = Math.max(0, offer.reservedQty - sub.quantity);
            offer.stockStatus = 'OUT_OF_STOCK';
            offer.verifiedQty = 0;
            offer.declaredQty = 0;
            offer.lastStockCheckAt = now;
            offer.updatedAt = now;
          }
        }
        sub.stockReserved = false;
        if (sub.assignedSupplierId && !sub.rejectedSupplierIds.includes(sub.assignedSupplierId)) {
          sub.rejectedSupplierIds.push(sub.assignedSupplierId);
        }
        sub.rejectionReason =
          parsed.data.rejectionReason || parsed.data.note || 'Indisponibilité signalée par le fournisseur.';
      }

      if (target === 'CANCELLED' && sub.stockReserved && sub.assignedOfferId) {
        const offer = state.offers.find((o) => o.id === sub.assignedOfferId);
        if (offer) {
          offer.reservedQty = Math.max(0, offer.reservedQty - sub.quantity);
          offer.stockStatus = offer.verifiedQty - offer.reservedQty <= 5 ? 'LOW_STOCK' : 'AVAILABLE';
          offer.updatedAt = now;
        }
        sub.stockReserved = false;
      }

      if (parsed.data.courierId !== undefined) {
        const { courierId } = parsed.data;
        if (courierId !== null && !state.couriers.some((c) => c.id === courierId && c.isActive)) {
          throw Object.assign(new Error('Livreur introuvable ou inactif.'), { status: 400 });
        }
        sub.courierId = courierId;
      }

      if (target === 'DELIVERED') {
        if (!sub.courierId) {
          throw Object.assign(new Error('Indiquez le livreur qui a remis le colis.'), { status: 400 });
        }
        // Un litige tranché sur un colis déjà livré avec le code ne redemande pas le code
        if (!sub.deliveredAt) {
          checkDeliveryCode(sub.orderId, sub.deliveryConfirmationCode, parsed.data.deliveryConfirmationCode);
          sub.deliveredAt = now;
        }
        if (sub.stockReserved && sub.assignedOfferId) {
          const offer = state.offers.find((o) => o.id === sub.assignedOfferId);
          if (offer) {
            offer.reservedQty = Math.max(0, offer.reservedQty - sub.quantity);
            offer.declaredQty = Math.max(0, offer.declaredQty - sub.quantity);
            offer.verifiedQty = Math.max(0, offer.verifiedQty - sub.quantity);
            offer.updatedAt = now;
          }
          sub.stockReserved = false;
        }
        const order = state.orders.find((o) => o.id === sub.orderId);
        if (
          order &&
          !state.ledger.some((l) => l.entryType === 'LOGISTICS_COST' && l.reference === `LOG-${sub.reference}`)
        ) {
          state.ledger.unshift({
            id: generateId('led'),
            direction: 'OUTFLOW',
            entryType: 'LOGISTICS_COST',
            amountXof: sub.pickupFeeAllocatedXof,
            reference: `LOG-${sub.reference}`,
            orderId: sub.orderId,
            supplierId: null,
            description: `Coût course livreur (${sub.reference}) — ${order.commune}`,
            actor: req.auth!.displayName,
            createdAt: now,
          });
        }
      }

      sub.status = target;
      sub.updatedAt = now;
      sub.history.push({
        id: generateId('h'),
        fromStatus: prevStatus,
        toStatus: target,
        actor: req.auth!.displayName,
        role: req.auth!.effectiveRole,
        note: parsed.data.note || `Statut mis à jour : ${target}`,
        createdAt: now,
      });

      recomputeOrderOverallStatus(sub.orderId, state);
      pushAudit(
        state,
        'SUBORDER_TRANSITION',
        'SUB_ORDER',
        sub.id,
        `${sub.reference} : ${prevStatus} → ${target}.`,
        prevStatus,
        target,
        { name: req.auth!.displayName, role: req.auth!.effectiveRole }
      );
      return toStaffSubOrder(sub);
    });
    res.json(updated);
  } catch (err: unknown) {
    const e = err as { status?: number; message?: string };
    res.status(e.status || 500).json({ error: e.message || 'Erreur serveur' });
  }
});

ordersRouter.post('/communications/preview', requireAuth, (req, res) => {
  const state = loadState();
  const { supplierId, subOrderId, templateType } = req.body;
  const supplier = state.suppliers.find((s) => s.id === supplierId);
  if (!supplier) {
    res.status(404).json({ error: 'Fournisseur introuvable.' });
    return;
  }
  const sub = subOrderId ? state.subOrders.find((s) => s.id === subOrderId) : null;
  const order = sub ? state.orders.find((o) => o.id === sub.orderId) : null;
  const courier = sub?.courierId ? state.couriers.find((c) => c.id === sub.courierId) : null;
  const message = buildWhatsAppTemplate(templateType || 'ORDER_CONFIRM', supplier, {
    orderRef: order?.reference || sub?.reference,
    productName: sub?.productNameSnapshot,
    variantLabel: sub?.variantLabel,
    quantity: sub?.quantity,
    unitPurchasePriceXof: sub?.unitPurchasePriceSnapshotXof ?? undefined,
    courierName: courier?.name,
    courierPhone: courier?.phone,
  });
  const waUrl = `https://wa.me/${supplier.whatsappNumber}?text=${encodeURIComponent(message)}`;
  res.json({ message, waUrl, phone: supplier.phonePrimary });
});

ordersRouter.post('/communications/log', requirePermission('orders'), async (req, res) => {
  const schema = z.object({
    supplierId: z.string().min(1),
    subOrderId: z.string().nullable().optional().default(null),
    channel: z.enum(['WHATSAPP', 'PHONE', 'SMS']),
    templateType: z.enum(['ORDER_CONFIRM', 'STOCK_CHECK', 'PICKUP_READY', 'SETTLEMENT_NOTICE', 'CUSTOM']),
    message: z.string().min(2).max(1200),
    supplierReply: z.string().max(500).nullable().optional().default(null),
    replyCode: z.enum(['AVAILABLE', 'LOW_STOCK', 'UNAVAILABLE', 'NO_ANSWER']).nullable().optional().default(null),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Journalisation communication invalide.' });
    return;
  }
  const entry = await withTransaction((state) => {
    const now = new Date().toISOString();
    const log = {
      id: generateId('com'),
      ...parsed.data,
      actor: req.auth!.displayName,
      createdAt: now,
    };
    state.communications.unshift(log);
    if (parsed.data.subOrderId) {
      const sub = state.subOrders.find((s) => s.id === parsed.data.subOrderId);
      if (sub) {
        sub.whatsappLastSentAt = now;
        sub.updatedAt = now;
      }
    }
    return log;
  });
  res.status(201).json(entry);
});
