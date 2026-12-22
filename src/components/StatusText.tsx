import { useState } from 'react';
import { Package } from 'lucide-react';
import {
  ORDER_STATUS_LABELS,
  PUBLICATION_STATUS_LABELS,
  STOCK_STATUS_LABELS,
  SUPPLIER_STATUS_LABELS,
  type OrderStatus,
  type PublicationStatus,
  type StockStatus,
  type SupplierStatus,
} from '../../shared/types.ts';

// Discipline zéro-pill : les statuts sont rendus en texte net sans capsules arrondies ni pastilles décoratives.

export function OrderStatusText({ status }: { status: OrderStatus }) {
  const color =
    status === 'COMPLETED' || status === 'PAYMENT_CONFIRMED' || status === 'DELIVERED' || status === 'SUPPLIER_CONFIRMED'
      ? 'text-emerald-700'
      : status === 'SUPPLIER_REJECTED' || status === 'CANCELLED' || status === 'DISPUTED' || status === 'REFUNDED'
        ? 'text-red-700'
        : status === 'AWAITING_SUPPLIER_CONFIRMATION' || status === 'PAYMENT_PENDING' || status === 'PENDING' || status === 'RETURN_REQUESTED'
          ? 'text-amber-700'
          : 'text-slate-700';

  return <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>{ORDER_STATUS_LABELS[status]}</span>;
}

export function StockStatusText({ status, isStale }: { status: StockStatus; isStale?: boolean }) {
  const effective: StockStatus = isStale && status !== 'OUT_OF_STOCK' && status !== 'PAUSED' ? 'TO_CONFIRM' : status;
  const color =
    effective === 'AVAILABLE'
      ? 'text-emerald-700'
      : effective === 'OUT_OF_STOCK'
        ? 'text-red-700'
        : effective === 'TO_CONFIRM' || effective === 'LOW_STOCK'
          ? 'text-amber-700'
          : 'text-slate-500';
  return <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>{STOCK_STATUS_LABELS[effective]}</span>;
}

export function SupplierStatusText({ status }: { status: SupplierStatus }) {
  const color =
    status === 'ACTIVE'
      ? 'text-emerald-700'
      : status === 'PENDING_VALIDATION' || status === 'PROSPECT'
        ? 'text-amber-700'
        : status === 'SUSPENDED' || status === 'TERMINATED'
          ? 'text-red-700'
          : 'text-slate-500';
  return <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>{SUPPLIER_STATUS_LABELS[status]}</span>;
}

export function PublicationStatusText({ status }: { status: PublicationStatus }) {
  const color =
    status === 'PUBLISHED'
      ? 'text-emerald-700'
      : status === 'PENDING_REVIEW'
        ? 'text-amber-700'
        : status === 'SUSPENDED'
          ? 'text-red-700'
          : 'text-slate-500';
  return <span className={`text-xs font-semibold whitespace-nowrap ${color}`}>{PUBLICATION_STATUS_LABELS[status]}</span>;
}

export function ProductThumb({
  src,
  alt,
  size = 'md',
}: {
  src: string | null;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [failed, setFailed] = useState(false);
  const dim =
    size === 'sm' ? 'w-10 h-10' : size === 'lg' ? 'w-full aspect-square max-h-64' : 'w-12 h-12';

  if (!src || failed) {
    return (
      <div
        className={`${dim} shrink-0 rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400`}
        aria-label={alt}
      >
        <Package className={size === 'lg' ? 'w-10 h-10' : 'w-5 h-5'} strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dim} shrink-0 rounded-md object-cover border border-slate-200 bg-slate-100`}
    />
  );
}
