import crypto from 'crypto';
import {
  NOT_DUE_SUBORDER_STATUSES,
  type DatabaseState,
  type Order,
  type PaymentRecord,
  type StaffSubOrder,
  type SupplierSubOrder,
} from '../../shared/types.ts';

export function generateDeliveryCode(): string {
  return String(crypto.randomInt(1000, 10000));
}

/** Retire le code de remise avant tout envoi au back-office. */
export function toStaffSubOrder(sub: SupplierSubOrder): StaffSubOrder {
  const { deliveryConfirmationCode: _code, ...rest } = sub;
  return rest;
}

/**
 * Une commande appartient au compte qui l'a passée. Les commandes antérieures au champ
 * `customerId` ne portent que « Compte : <email> » en tête des notes : on compare ce segment
 * en entier, car une simple recherche de texte confondait « a@b.co » et « a@b.com », et le
 * client peut écrire n'importe quoi dans la suite des notes.
 */
export function isOrderOwnedBy(order: Order, customer: { id: string; email: string }): boolean {
  if (order.customerId !== undefined && order.customerId !== null) return order.customerId === customer.id;
  return (order.notes || '').split(' | ')[0] === `Compte : ${customer.email}`;
}

function isDue(sub: SupplierSubOrder): boolean {
  return !NOT_DUE_SUBORDER_STATUSES.includes(sub.status);
}

/** Somme détenue au-delà de ce que le client doit encore : c'est le maximum remboursable. */
export function refundableAmount(pay: PaymentRecord, order: Order): number {
  return Math.max(0, pay.collectedAmountXof - order.refundedXof - pay.expectedAmountXof);
}

/** Recalcule écart et statut du paiement d'après l'encaissé, le remboursé et l'attendu. */
export function refreshPayment(pay: PaymentRecord, order: Order): void {
  const net = pay.collectedAmountXof - order.refundedXof;
  pay.varianceXof = net - pay.expectedAmountXof;
  if (order.refundedXof > 0 && net === 0 && pay.expectedAmountXof === 0) {
    pay.status = 'REFUNDED';
  } else if (pay.collectedAmountXof === 0) {
    pay.status = 'PENDING';
  } else if (net < pay.expectedAmountXof) {
    pay.status = 'PARTIAL';
  } else if (pay.status !== 'REMITTED') {
    pay.status = 'COLLECTED';
  }
}

/**
 * À appeler AVANT de passer une ligne à CANCELLED, RETURNED ou REFUNDED : retire la ligne du
 * montant dû. Sans effet si elle n'était déjà plus due. Quand plus aucune ligne n'est due, le
 * montant attendu tombe à 0 et la commande garde ses derniers montants pour l'historique.
 */
export function releaseSubOrderFromDue(
  sub: SupplierSubOrder,
  target: 'CANCELLED' | 'RETURNED' | 'REFUNDED',
  state: DatabaseState
): void {
  if (!isDue(sub)) return;
  const order = state.orders.find((o) => o.id === sub.orderId);
  const pay = state.payments.find((p) => p.orderId === sub.orderId);
  if (!order || !pay) return;

  const dueCount = state.subOrders.filter((s) => s.orderId === order.id && isDue(s)).length;
  if (dueCount <= 1) {
    pay.expectedAmountXof = 0;
  } else {
    order.subtotalXof -= sub.unitPublicPriceXof * sub.quantity;
    if ((order.shippingRule ?? state.settings.multiSupplierShippingRule) === 'PER_SUBORDER') {
      order.deliveryFeeChargedXof -= Math.round(order.deliveryFeeChargedXof / dueCount);
      // Un colis retourné ou remboursé a déjà coûté sa course ; un colis annulé, non.
      if (target === 'CANCELLED') {
        order.logisticsCostBorneXof = Math.max(0, order.logisticsCostBorneXof - sub.pickupFeeAllocatedXof);
      }
    }
    order.totalCustomerXof = Math.max(0, order.subtotalXof + order.deliveryFeeChargedXof - order.discountXof);
    pay.expectedAmountXof = order.totalCustomerXof;
  }
  // Commission seulement estimée tant que rien n'est encaissé
  if (pay.collectedAmountXof === 0) {
    const feePct = state.settings.mobileMoneyFeePct[pay.method] || 0;
    pay.paymentFeeXof = Math.round((pay.expectedAmountXof * feePct) / 100);
  }
  refreshPayment(pay, order);
}
