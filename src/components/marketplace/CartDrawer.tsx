import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Loader2,
  Minus,
  Package,
  Plus,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatXOF } from '../../../shared/types.ts';
import {
  PUBLIC_AVAILABILITY_META,
  storefrontApi,
  type CartItem,
  type StorefrontCartQuote,
  type StorefrontZone,
} from '../../lib/storefrontApi.ts';

export function CartDrawer({
  open,
  items,
  zones,
  selectedCommune,
  shippingRule,
  onSelectCommune,
  onClose,
  onUpdateQty,
  onRemove,
  onClearCart,
  onSyncPrices,
  onCheckout,
  isAuthenticated = false,
}: {
  open: boolean;
  items: CartItem[];
  zones: StorefrontZone[];
  selectedCommune: string;
  shippingRule: 'PER_SUBORDER' | 'GROUPED_FLAT';
  isAuthenticated?: boolean;
  onSelectCommune: (commune: string) => void;
  onClose: () => void;
  onUpdateQty: (productId: string, variantLabel: string, qty: number) => void;
  onRemove: (productId: string, variantLabel: string) => void;
  onClearCart: () => void;
  onSyncPrices: (quote: StorefrontCartQuote) => void;
  onCheckout: () => void;
}) {
  const [quote, setQuote] = useState<StorefrontCartQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const itemsSignature = useMemo(
    () =>
      items
        .map((i) => `${i.productId}:${i.variantLabel}:${i.quantity}:${i.unitPriceXof}`)
        .join('|'),
    [items]
  );

  useEffect(() => {
    if (!open || items.length === 0) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    let cancelled = false;
    setQuoting(true);
    setQuoteError(null);

    const timer = window.setTimeout(async () => {
      try {
        const res = await storefrontApi.getCartQuote({
          commune: selectedCommune || undefined,
          items: items.map((i) => ({
            productId: i.productId,
            variantLabel: i.variantLabel,
            quantity: i.quantity,
            clientUnitPriceXof: i.unitPriceXof,
          })),
        });
        if (!cancelled) {
          setQuote(res);
          if (res.hasPriceChanges) {
            onSyncPrices(res);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setQuoteError((err as Error).message || 'Vérification temporairement indisponible.');
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, selectedCommune, itemsSignature]);

  const fallbackSubtotal = items.reduce((sum, i) => sum + i.unitPriceXof * i.quantity, 0);
  const activeZone = zones.find((z) => z.commune === selectedCommune) || zones[0] || null;
  const fallbackFee = activeZone
    ? shippingRule === 'PER_SUBORDER'
      ? activeZone.customerFeeXof * items.length
      : activeZone.customerFeeXof
    : 0;

  const subtotal = quote ? quote.subtotalXof : fallbackSubtotal;
  const deliveryFee = quote ? quote.deliveryFeeXof : fallbackFee;
  const total = quote ? quote.totalXof : fallbackSubtotal + fallbackFee;
  const parcelCount = quote ? quote.parcelCount : items.length;
  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
  const hasBlockingIssues = quote?.hasBlockingIssues || false;

  const quoteByKey = useMemo(() => {
    const map = new Map<string, StorefrontCartQuote['lines'][number]>();
    if (quote) {
      for (const l of quote.lines) {
        map.set(`${l.productId}::${l.variantLabel}`, l);
      }
    }
    return map;
  }, [quote]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Panier dynamique"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40"
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full max-w-md bg-white h-full flex flex-col shadow-xl"
          >
            {/* En-tête panier */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Votre panier ({totalUnits})
                </h2>
                {items.length > 0 && (
                  <p className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                    {quoting ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin text-teal-700" />
                        Actualisation des tarifs et disponibilités...
                      </>
                    ) : (
                      <span>
                        {parcelCount} colis prévu{parcelCount > 1 ? 's' : ''} · Tarifs en FCFA vérifiés
                      </span>
                    )}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {items.length > 0 && !confirmClear && (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="text-[11px] font-medium text-slate-500 hover:text-red-700 px-2 py-1"
                  >
                    Vider
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  aria-label="Fermer le panier"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {confirmClear && (
              <div className="px-6 py-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 text-xs">
                <span className="text-red-800 font-medium">Vider tout le panier ?</span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClearCart();
                      setConfirmClear(false);
                    }}
                    className="px-2.5 py-1 rounded bg-red-700 text-white font-medium hover:bg-red-800"
                  >
                    Confirmer
                  </button>
                </div>
              </div>
            )}

            {/* Alertes dynamiques globales */}
            {quoteError && (
              <div className="mx-6 mt-4 p-3 rounded-md bg-amber-50 border border-amber-200 text-xs text-amber-800">
                {quoteError} Les montants affichés seront revérifiés à la validation.
              </div>
            )}

            {hasBlockingIssues && (
              <div className="mx-6 mt-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" />
                <span>
                  Un ou plusieurs articles ne sont plus disponibles. Retirez-les pour passer commande.
                </span>
              </div>
            )}

            {/* Liste des articles */}
            <div className="flex-1 overflow-y-auto px-6 py-3 divide-y divide-slate-100">
              {items.length === 0 ? (
                <div className="py-20 text-center space-y-2.5">
                  <Package className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-sm font-medium text-slate-900">Votre panier est vide</p>
                  <p className="text-xs text-slate-500 max-w-xs mx-auto">
                    Ajoutez des articles vérifiés du catalogue pour estimer vos frais de livraison sur Abidjan.
                  </p>
                  <button
                    type="button"
                    onClick={onClose}
                    className="mt-3 px-4 py-2 rounded-md border border-slate-300 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    Parcourir la boutique
                  </button>
                </div>
              ) : (
                items.map((item) => {
                  const key = `${item.productId}::${item.variantLabel}`;
                  const qLine = quoteByKey.get(key);
                  const isBlocked =
                    qLine?.status === 'UNAVAILABLE' ||
                    qLine?.status === 'OUT_OF_STOCK' ||
                    qLine?.status === 'INVALID_VARIANT';
                  const effectiveUnitPrice = qLine ? qLine.unitPriceXof : item.unitPriceXof;
                  const availMeta = qLine ? PUBLIC_AVAILABILITY_META[qLine.availability] : null;

                  return (
                    <div key={key} className={`py-4 flex gap-4 ${isBlocked ? 'opacity-80' : ''}`}>
                      <div className="w-20 h-20 rounded-md bg-[#F2F2F0] overflow-hidden shrink-0 border border-slate-200/70">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-slate-400">
                            <Package className="w-5 h-5" />
                          </div>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-slate-900 line-clamp-2">{item.name}</p>
                          <button
                            type="button"
                            onClick={() => onRemove(item.productId, item.variantLabel)}
                            className="p-1 text-slate-400 hover:text-red-700 shrink-0"
                            aria-label={`Retirer ${item.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <p className="text-xs text-slate-500 mt-0.5">
                          {item.variantLabel}
                          {availMeta && (
                            <>
                              {' '}
                              · <span className={`font-medium ${availMeta.className}`}>{availMeta.label}</span>
                            </>
                          )}
                        </p>

                        {qLine?.message && (
                          <p
                            className={`text-[11px] mt-1.5 leading-snug ${
                              isBlocked ? 'text-red-700 font-medium' : 'text-amber-700'
                            }`}
                          >
                            {qLine.message}
                          </p>
                        )}

                        <div className="mt-3 flex items-center justify-between gap-3">
                          {isBlocked ? (
                            <button
                              type="button"
                              onClick={() => onRemove(item.productId, item.variantLabel)}
                              className="text-xs font-medium text-red-700 underline underline-offset-2"
                            >
                              Retirer cet article
                            </button>
                          ) : (
                            <div className="inline-flex items-center border border-slate-200 rounded bg-white">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(item.productId, item.variantLabel, item.quantity - 1)}
                                className="p-1.5 text-slate-600 hover:text-slate-900"
                                aria-label="Diminuer la quantité"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="font-mono font-tabular text-xs w-7 text-center">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={item.quantity >= 20}
                                onClick={() => onUpdateQty(item.productId, item.variantLabel, item.quantity + 1)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40"
                                aria-label="Augmenter la quantité"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          )}

                          <div className="text-right">
                            <span
                              className={`font-mono font-tabular text-sm font-semibold ${
                                isBlocked ? 'text-slate-400 line-through' : 'text-slate-900'
                              }`}
                            >
                              {formatXOF(effectiveUnitPrice * item.quantity)}
                            </span>
                            {item.quantity > 1 && !isBlocked && (
                              <p className="text-[10px] font-mono font-tabular text-slate-400">
                                {formatXOF(effectiveUnitPrice)} / u
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Pied du panier avec estimation commune en direct */}
            {items.length > 0 && (
              <div className="border-t border-slate-200 px-6 py-5 space-y-4 bg-slate-50/80">
                {zones.length > 0 && (
                  <label className="block text-xs font-medium text-slate-700">
                    <span className="inline-flex items-center gap-1.5 mb-1">
                      <Truck className="w-3.5 h-3.5 text-teal-700" />
                      Estimer la livraison à domicile (Abidjan)
                    </span>
                    <select
                      value={selectedCommune}
                      onChange={(e) => onSelectCommune(e.target.value)}
                      className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.commune}>
                          {z.commune} — {formatXOF(z.customerFeeXof)} ({z.estimatedDelayLabel})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Sous-total articles</span>
                    <span className="font-mono font-tabular text-slate-900">{formatXOF(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      Livraison ({activeZone?.commune || 'Abidjan'}
                      {shippingRule === 'PER_SUBORDER' && parcelCount > 1 ? ` × ${parcelCount} colis` : ''})
                    </span>
                    <span className="font-mono font-tabular text-slate-900">{formatXOF(deliveryFee)}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-bold text-slate-900 pt-2 border-t border-slate-200">
                    <span>Total estimé</span>
                    <span className="font-mono font-tabular">{formatXOF(total)}</span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 flex items-center gap-1.5">
                  <Banknote className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  Paiement en espèces à la livraison disponible (aucun débit immédiat).
                </p>

                {!isAuthenticated && (
                  <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-md px-3 py-2 leading-snug">
                    Un compte client gratuit sera demandé à l’étape suivante pour sécuriser et suivre votre commande (votre panier est conservé).
                  </p>
                )}

                <button
                  type="button"
                  disabled={hasBlockingIssues || quoting}
                  onClick={onCheckout}
                  className="w-full py-3 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 disabled:opacity-50 transition-colors"
                >
                  {hasBlockingIssues
                    ? 'Corrigez le panier pour continuer'
                    : isAuthenticated
                      ? `Commander · ${formatXOF(total)}`
                      : `S’inscrire & commander · ${formatXOF(total)}`}
                </button>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
