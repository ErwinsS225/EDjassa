import { useCallback, useEffect, useState } from 'react';
import {
  Store,
  LogOut,
  RefreshCw,
  Package,
  ShoppingBag,
  Wallet,
  CheckCircle2,
  XCircle,
  Clock,
  Truck,
  Save,
} from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  ORDER_STATUS_LABELS,
  STOCK_STATUS_LABELS,
  formatDateTime,
  formatXOF,
  type OrderStatus,
} from '../../shared/types.ts';
import { api, type AuthUser, type SupplierPortalOverview } from '../lib/api.ts';

type PortalTab = 'SUBORDERS' | 'OFFERS' | 'SETTLEMENTS';

export function SupplierPortalView({
  user,
  onLogout,
  notify,
}: {
  user: AuthUser;
  onLogout: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [tab, setTab] = useState<PortalTab>('SUBORDERS');
  const [overview, setOverview] = useState<SupplierPortalOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState<Record<string, number>>({});
  const [draftStatus, setDraftStatus] = useState<Record<string, 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'PAUSED'>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.supplierPortalOverview();
      setOverview(data);
      const qMap: Record<string, number> = {};
      const sMap: Record<string, 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'PAUSED'> = {};
      for (const o of data.offers) {
        qMap[o.id] = o.declaredQty;
        if (['AVAILABLE', 'LOW_STOCK', 'OUT_OF_STOCK', 'PAUSED'].includes(o.stockStatus)) {
          sMap[o.id] = o.stockStatus as 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'PAUSED';
        } else {
          sMap[o.id] = o.declaredQty <= 0 ? 'OUT_OF_STOCK' : o.declaredQty <= 5 ? 'LOW_STOCK' : 'AVAILABLE';
        }
      }
      setDraftQty(qMap);
      setDraftStatus(sMap);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRespond = async (
    subOrderId: string,
    action: 'CONFIRM' | 'REJECT' | 'PREPARING' | 'READY_FOR_PICKUP'
  ) => {
    setBusyId(subOrderId);
    try {
      await api.supplierRespondSubOrder(subOrderId, { action });
      const labels: Record<typeof action, string> = {
        CONFIRM: 'Commande confirmée et stock réservé.',
        REJECT: 'Indisponibilité signalée à l’équipe BabiSource.',
        PREPARING: 'Commande marquée en préparation.',
        READY_FOR_PICKUP: 'Colis marqué prêt pour enlèvement livreur.',
      };
      notify('success', labels[action]);
      await load();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveStock = async (offerId: string) => {
    setBusyId(offerId);
    try {
      await api.supplierUpdateStock(offerId, {
        declaredQty: Math.max(0, Math.round(draftQty[offerId] ?? 0)),
        stockStatus: draftStatus[offerId],
      });
      notify('success', 'Stock déclaré mis à jour.');
      await load();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7F8] text-slate-900 flex flex-col">
      <header className="bg-[#0F172A] text-white border-b border-slate-800 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-teal-600/20 border border-teal-500/40 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5 text-teal-400" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold truncate">
                {overview?.supplier.businessName || 'Portail Fournisseur'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">
                Espace partenaire isolé · {user.displayName}
                {overview?.supplier.commune ? ` · ${overview.supplier.commune}` : ''}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800/70 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-700 bg-slate-800/70 text-xs font-medium text-rose-300 hover:bg-slate-800"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6 flex-1">
        {error && (
          <div className="bg-white border border-rose-200 rounded-lg p-5 text-sm text-rose-700 space-y-2">
            <p className="font-semibold">Impossible de charger l’espace fournisseur</p>
            <p className="text-xs text-slate-600">{error}</p>
          </div>
        )}

        {overview && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <p className="text-xs text-slate-500">À confirmer</p>
                <p className="text-2xl font-semibold font-mono text-amber-700 mt-1">
                  {overview.kpis.pendingConfirmationCount}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <p className="text-xs text-slate-500">À préparer</p>
                <p className="text-2xl font-semibold font-mono text-teal-700 mt-1">
                  {overview.kpis.toPrepareCount}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <p className="text-xs text-slate-500">Solde dû (livré)</p>
                <p className="text-xl sm:text-2xl font-semibold font-mono text-slate-900 mt-1">
                  {formatXOF(overview.kpis.dueBalanceXof)}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg p-4">
                <p className="text-xs text-slate-500">Déjà réglé</p>
                <p className="text-xl sm:text-2xl font-semibold font-mono text-emerald-700 mt-1">
                  {formatXOF(overview.kpis.paidTotalXof)}
                </p>
              </div>
            </div>

            <div className="border-b border-slate-200 overflow-x-auto">
              <nav className="flex gap-1 min-w-max">
                {[
                  { id: 'SUBORDERS' as const, label: 'Mes commandes', icon: ShoppingBag, count: overview.subOrders.length },
                  { id: 'OFFERS' as const, label: 'Mon stock & offres', icon: Package, count: overview.offers.length },
                  { id: 'SETTLEMENTS' as const, label: 'Mes règlements', icon: Wallet, count: overview.settlements.length },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setTab(item.id)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors ${
                        active
                          ? 'border-teal-700 text-teal-800'
                          : 'border-transparent text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {item.label}
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {tab === 'SUBORDERS' && (
              <div className="space-y-3">
                {overview.subOrders.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
                    Aucune sous-commande ne vous est actuellement attribuée.
                  </div>
                ) : (
                  overview.subOrders.map((sub) => {
                    const isBusy = busyId === sub.id;
                    const statusLabel = ORDER_STATUS_LABELS[sub.status as OrderStatus] || sub.status;
                    return (
                      <div
                        key={sub.id}
                        className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-semibold text-slate-900">
                              {sub.reference}
                            </span>
                            <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                              {statusLabel}
                            </span>
                            {sub.settlementId && (
                              <span className="text-[11px] font-medium text-emerald-700">
                                • Réglée
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-medium text-slate-900">
                            {sub.quantity}× {sub.productNameSnapshot}{' '}
                            <span className="text-xs font-normal text-slate-500">({sub.variantLabel})</span>
                          </p>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                            <span>Montant fournisseur : <strong className="font-mono text-slate-800">{formatXOF(sub.supplierTotalCostXof)}</strong></span>
                            <span>Client : {sub.customerDisplay} ({sub.customerPhoneMasked})</span>
                            <span>Zone : {sub.destinationCommune}</span>
                            {sub.courierName && (
                              <span className="inline-flex items-center gap-1 text-teal-700">
                                <Truck className="w-3.5 h-3.5" /> {sub.courierName} ({sub.courierPhone})
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-400">
                            Reçue le {formatDateTime(sub.createdAt)}
                          </p>
                          {sub.returnSummary && (
                            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1.5">
                              <strong>Retour ({sub.returnSummary.condition}) :</strong> {sub.returnSummary.reason}
                              {sub.returnSummary.receivedAt ? ' · Colis reçu' : ''}
                              {sub.returnSummary.restockOffer ? ' · Remis en stock' : ''}
                              {sub.returnSummary.rejectedAt ? ' · Demande refusée' : ''}
                            </p>
                          )}
                          {sub.disputeSummary && (
                            <p className="text-[11px] text-red-800 bg-red-50 border border-red-200 rounded px-2.5 py-1.5">
                              <strong>Litige :</strong> {sub.disputeSummary.reason}
                              {sub.disputeSummary.resolution ? ` — Résolu : ${sub.disputeSummary.resolution}` : ''}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {sub.status === 'AWAITING_SUPPLIER_CONFIRMATION' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRespond(sub.id, 'CONFIRM')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Confirmer stock
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleRespond(sub.id, 'REJECT')}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-rose-200 bg-rose-50 text-rose-700 text-xs font-medium hover:bg-rose-100 disabled:opacity-50"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Rupture
                              </button>
                            </>
                          )}
                          {sub.status === 'SUPPLIER_CONFIRMED' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRespond(sub.id, 'PREPARING')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              Démarrer préparation
                            </button>
                          )}
                          {sub.status === 'PREPARING' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRespond(sub.id, 'READY_FOR_PICKUP')}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              Prêt pour enlèvement
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {tab === 'OFFERS' && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                        <th className="text-left px-4 py-2.5">Produit</th>
                        <th className="text-right px-4 py-2.5">Prix fournisseur</th>
                        <th className="text-right px-4 py-2.5">Réservé</th>
                        <th className="text-left px-4 py-2.5">Quantité déclarée</th>
                        <th className="text-left px-4 py-2.5">Disponibilité</th>
                        <th className="text-right px-4 py-2.5">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.offers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                            Aucune offre rattachée à votre boutique.
                          </td>
                        </tr>
                      ) : (
                        overview.offers.map((offer) => (
                          <tr key={offer.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3">
                              <p className="text-xs font-semibold text-slate-900">{offer.productName}</p>
                              <p className="text-[11px] font-mono text-slate-500">
                                {offer.productSku} · Réf. {offer.supplierReference}
                              </p>
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                              {formatXOF(offer.purchasePriceXof)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs text-slate-600">
                              {offer.reservedQty}
                            </td>
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min={0}
                                max={100000}
                                value={draftQty[offer.id] ?? offer.declaredQty}
                                onChange={(e) =>
                                  setDraftQty((prev) => ({
                                    ...prev,
                                    [offer.id]: Number(e.target.value),
                                  }))
                                }
                                className="w-24 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                              />
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={draftStatus[offer.id] || 'AVAILABLE'}
                                onChange={(e) =>
                                  setDraftStatus((prev) => ({
                                    ...prev,
                                    [offer.id]: e.target.value as 'AVAILABLE' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'PAUSED',
                                  }))
                                }
                                className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs"
                              >
                                <option value="AVAILABLE">{STOCK_STATUS_LABELS.AVAILABLE}</option>
                                <option value="LOW_STOCK">{STOCK_STATUS_LABELS.LOW_STOCK}</option>
                                <option value="OUT_OF_STOCK">{STOCK_STATUS_LABELS.OUT_OF_STOCK}</option>
                                <option value="PAUSED">{STOCK_STATUS_LABELS.PAUSED}</option>
                              </select>
                            </td>
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                disabled={busyId === offer.id}
                                onClick={() => handleSaveStock(offer.id)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50"
                              >
                                <Save className="w-3.5 h-3.5" />
                                Enregistrer
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'SETTLEMENTS' && (
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                        <th className="text-left px-4 py-2.5">Référence</th>
                        <th className="text-left px-4 py-2.5">Moyen</th>
                        <th className="text-left px-4 py-2.5">Réf. paiement</th>
                        <th className="text-right px-4 py-2.5">Montant</th>
                        <th className="text-left px-4 py-2.5">Statut</th>
                        <th className="text-left px-4 py-2.5">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.settlements.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-4 py-8 text-center text-xs text-slate-500">
                            Aucun règlement enregistré pour le moment.
                          </td>
                        </tr>
                      ) : (
                        overview.settlements.map((st) => (
                          <tr key={st.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                              {st.reference}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700">
                              {PAYMENT_METHOD_LABELS[st.paymentMethod]}
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-500">
                              {st.paymentReference || '—'}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-slate-900">
                              {formatXOF(st.amountXof)}
                            </td>
                            <td className="px-4 py-3 text-xs">
                              <span
                                className={
                                  st.status === 'PAID'
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-amber-700 font-medium'
                                }
                              >
                                {st.status === 'PAID' ? 'Payé' : 'En attente'}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                              {formatDateTime(st.paidAt || st.createdAt)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
