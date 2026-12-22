import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  MessageSquare,
  GitBranch,
  CheckCircle2,
  XCircle,
  Truck,
  ArrowRightLeft,
} from 'lucide-react';
import {
  ALLOWED_SUBORDER_TRANSITIONS,
  ASSIGNABLE_SUBORDER_STATUSES,
  NOT_DUE_SUBORDER_STATUSES,
  PAYMENT_METHOD_LABELS,
  formatDateTime,
  formatXOF,
  type AttributionCandidate,
  type AttributionMode,
  type PaymentMethod,
  type StaffSubOrder,
} from '../../shared/types.ts';
import { api, type BootstrapPayload } from '../lib/api.ts';
import { Drawer, Modal } from '../components/ModalDrawer.tsx';
import { OrderStatusText, StockStatusText } from '../components/StatusText.tsx';
import { WhatsAppModal } from '../components/WhatsAppModal.tsx';

export function OrdersView({
  data,
  onRefresh,
  notify,
  initialFilter = 'ALL',
}: {
  data: BootstrapPayload;
  onRefresh: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
  initialFilter?: string;
}) {
  const [filter, setFilter] = useState(initialFilter);
  const [search, setSearch] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  // Modale d'attribution / basculement fournisseur
  const [assignSub, setAssignSub] = useState<StaffSubOrder | null>(null);
  const [candidates, setCandidates] = useState<AttributionCandidate[]>([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);
  const [assignMode, setAssignMode] = useState<AttributionMode>(data.settings.defaultAttributionMode);

  // Modale livraison avec code 4 chiffres
  const [deliverSub, setDeliverSub] = useState<StaffSubOrder | null>(null);
  const [deliveryCode, setDeliveryCode] = useState('');
  const [courierId, setCourierId] = useState('');

  // Code de remise à dicter au client (affiché une seule fois)
  const [issuedCode, setIssuedCode] = useState<{ reference: string; code: string } | null>(null);

  // WhatsApp assisté
  const [waCtx, setWaCtx] = useState<{
    supplierId: string;
    supplierName: string;
    subOrderId: string;
    templateType: 'ORDER_CONFIRM' | 'PICKUP_READY';
  } | null>(null);

  // Formulaire nouvelle commande (multi-produits)
  const [orderForm, setOrderForm] = useState({
    customerName: '',
    customerPhone: '+225 ',
    commune: 'Marcory',
    addressLandmark: '',
    paymentMethod: 'COD' as PaymentMethod,
    autoAssignMode: data.settings.defaultAttributionMode,
    notes: '',
    items: [{ productId: data.products[0]?.id || '', quantity: 1 }],
  });

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.orders.filter((ord) => {
      const subs = data.subOrders.filter((s) => s.orderId === ord.id);
      if (filter === 'PENDING' && !subs.some((s) => s.status === 'PENDING')) return false;
      if (
        filter === 'AWAITING_SUPPLIER_CONFIRMATION' &&
        !subs.some((s) => s.status === 'AWAITING_SUPPLIER_CONFIRMATION')
      )
        return false;
      if (filter === 'SUPPLIER_REJECTED' && !subs.some((s) => s.status === 'SUPPLIER_REJECTED')) return false;
      if (
        filter === 'PREPARING' &&
        !subs.some((s) => ['SUPPLIER_CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'IN_TRANSIT'].includes(s.status))
      )
        return false;
      if (
        filter === 'DELIVERED' &&
        !['DELIVERED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED'].includes(ord.overallStatus)
      )
        return false;
      if (filter === 'COMPLETED' && ord.overallStatus !== 'COMPLETED') return false;

      if (!q) return true;
      return (
        ord.reference.toLowerCase().includes(q) ||
        ord.customerName.toLowerCase().includes(q) ||
        ord.customerPhone.toLowerCase().includes(q) ||
        ord.commune.toLowerCase().includes(q)
      );
    });
  }, [data.orders, data.subOrders, filter, search]);

  const selectedOrder = data.orders.find((o) => o.id === selectedOrderId) || null;
  const selectedSubs = selectedOrder ? data.subOrders.filter((s) => s.orderId === selectedOrder.id) : [];
  const selectedPayment = selectedOrder ? data.payments.find((p) => p.orderId === selectedOrder.id) : null;

  const openAttribution = async (sub: StaffSubOrder) => {
    setAssignSub(sub);
    setLoadingCandidates(true);
    try {
      const res = await api.getCandidates(sub.id);
      setCandidates(res.candidates);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setLoadingCandidates(false);
    }
  };

  const handleAssign = async (offerId: string, reason: string) => {
    if (!assignSub) return;
    try {
      await api.assignSubOrder(assignSub.id, { offerId, mode: assignMode, reason });
      notify('success', 'Sous-commande attribuée — confirmation de disponibilité fournisseur requise avant préparation.');
      setAssignSub(null);
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleTransition = async (
    sub: StaffSubOrder,
    toStatus: string,
    extra: Record<string, unknown> = {}
  ) => {
    try {
      await api.transitionSubOrder(sub.id, { toStatus, ...extra });
      notify('success', `${sub.reference} mis à jour.`);
      setDeliverSub(null);
      setDeliveryCode('');
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleReissueCode = async (order: { id: string; reference: string }) => {
    if (!window.confirm(`Émettre un nouveau code pour ${order.reference} ? L’ancien code du client ne marchera plus.`)) return;
    try {
      const res = await api.reissueDeliveryCode(order.id);
      setIssuedCode({ reference: order.reference, code: res.deliveryConfirmationCode });
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await api.createOrder(orderForm);
      notify('success', `Commande ${created.order.reference} créée et fractionnée par ligne produit.`);
      setCreateOpen(false);
      setSelectedOrderId(created.order.id);
      setIssuedCode({ reference: created.order.reference, code: created.deliveryConfirmationCode });
      setOrderForm({
        customerName: '',
        customerPhone: '+225 ',
        commune: 'Marcory',
        addressLandmark: '',
        paymentMethod: 'COD',
        autoAssignMode: data.settings.defaultAttributionMode,
        notes: '',
        items: [{ productId: data.products[0]?.id || '', quantity: 1 }],
      });
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const addItemLine = () => {
    const nextProd = data.products.find((p) => !orderForm.items.some((i) => i.productId === p.id)) || data.products[0];
    setOrderForm({
      ...orderForm,
      items: [...orderForm.items, { productId: nextProd?.id || '', quantity: 1 }],
    });
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Commandes & moteur d’attribution</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Aucune commande ne part en préparation sans confirmation explicite de disponibilité fournisseur.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nouvelle commande
        </button>
      </div>

      {/* Filtres */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-0.5 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
          {[
            { id: 'ALL', label: `Toutes (${data.orders.length})` },
            { id: 'PENDING', label: 'À attribuer' },
            { id: 'AWAITING_SUPPLIER_CONFIRMATION', label: 'Attente fourn.' },
            { id: 'SUPPLIER_REJECTED', label: 'Rupture / Bascule' },
            { id: 'PREPARING', label: 'En cours' },
            { id: 'DELIVERED', label: 'Livrées / COD' },
            { id: 'COMPLETED', label: 'Clôturées' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                filter === t.id ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Réf. CMD, client, commune, +225..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
          />
        </div>
      </div>

      {/* Tableau des commandes */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                <th className="text-left px-5 py-3">Référence</th>
                <th className="text-left px-4 py-3">Client / Commune</th>
                <th className="text-left px-4 py-3">Sous-commandes</th>
                <th className="text-left px-4 py-3">Paiement</th>
                <th className="text-right px-4 py-3">Total client</th>
                <th className="text-right px-4 py-3">Encaissé</th>
                <th className="text-left px-5 py-3">Statut global</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                    Aucune commande pour ce filtre.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((ord) => {
                  const subs = data.subOrders.filter((s) => s.orderId === ord.id);
                  const pay = data.payments.find((p) => p.orderId === ord.id);
                  const uniqueSuppliers = new Set(subs.map((s) => s.assignedSupplierId).filter(Boolean)).size;
                  return (
                    <tr
                      key={ord.id}
                      onClick={() => setSelectedOrderId(ord.id)}
                      className="hover:bg-slate-50 cursor-pointer transition-colors"
                    >
                      <td className="px-5 py-3.5 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {ord.reference}
                        <p className="text-xs font-normal text-slate-500">{formatDateTime(ord.createdAt)}</p>
                      </td>
                      <td className="px-4 py-3.5">
                        <p className="font-medium text-slate-900">{ord.customerName}</p>
                        <p className="text-xs text-slate-500">
                          {ord.commune} · <span className="font-mono">{ord.customerPhone}</span>
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        <span className="font-mono font-semibold">{subs.length}</span> colis
                        {uniqueSuppliers > 1 ? ` · ${uniqueSuppliers} fournisseurs` : ''}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                        {PAYMENT_METHOD_LABELS[ord.paymentMethod]}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {formatXOF(ord.totalCustomerXof)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono font-tabular whitespace-nowrap">
                        <span className={pay && pay.collectedAmountXof > 0 ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                          {formatXOF(pay?.collectedAmountXof || 0)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <OrderStatusText status={ord.overallStatus} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* TIROIR DÉTAIL COMMANDE & SOUS-COMMANDES MULTI-FOURNISSEURS */}
      <Drawer
        open={!!selectedOrder}
        onClose={() => setSelectedOrderId(null)}
        title={selectedOrder ? `Commande ${selectedOrder.reference}` : ''}
        subtitle={selectedOrder ? `${selectedOrder.customerName} · ${selectedOrder.commune} · ${PAYMENT_METHOD_LABELS[selectedOrder.paymentMethod]}` : ''}
        widthClass="max-w-3xl"
      >
        {selectedOrder && (
          <div className="space-y-6">
            {/* Résumé client & financier */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-4 border-b border-slate-200 text-xs">
              <div className="space-y-1">
                <p className="font-semibold text-slate-500">Livraison client</p>
                <p className="text-sm font-medium text-slate-900">{selectedOrder.customerName}</p>
                <p className="font-mono text-slate-700">{selectedOrder.customerPhone}</p>
                <p className="text-slate-600">{selectedOrder.commune} — {selectedOrder.addressLandmark}</p>
              </div>
              <div className="space-y-1 sm:text-right">
                <p className="font-semibold text-slate-500">Décompte FCFA (strict)</p>
                <p className="font-mono font-tabular text-slate-700">
                  Produits : {formatXOF(selectedOrder.subtotalXof)} · Livraison : {formatXOF(selectedOrder.deliveryFeeChargedXof)}
                </p>
                <p className="font-mono font-tabular text-sm font-semibold text-slate-900">
                  Total dû client : {formatXOF(selectedOrder.totalCustomerXof)}
                </p>
                <p className="font-mono font-tabular text-slate-700">
                  Encaissé :{' '}
                  <strong className={selectedPayment && selectedPayment.collectedAmountXof > 0 ? 'text-emerald-700' : 'text-amber-700'}>
                    {formatXOF(selectedPayment?.collectedAmountXof || 0)}
                  </strong>{' '}
                  ({selectedPayment?.status || 'PENDING'})
                </p>
                {selectedOrder.refundedXof > 0 && (
                  <p className="font-mono font-tabular text-red-700">Remboursé : {formatXOF(selectedOrder.refundedXof)}</p>
                )}
                {selectedSubs.some((s) => !s.deliveredAt && !NOT_DUE_SUBORDER_STATUSES.includes(s.status)) && (
                  <button
                    type="button"
                    onClick={() => handleReissueCode(selectedOrder)}
                    className="font-medium text-teal-700 underline underline-offset-2 hover:text-teal-800"
                  >
                    Le client a perdu son code de remise
                  </button>
                )}
              </div>
            </div>

            {/* Sous-commandes fournisseurs */}
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-slate-500" />
                <h3 className="text-sm font-semibold text-slate-900">
                  Sous-commandes fournisseurs ({selectedSubs.length})
                </h3>
              </div>

              {selectedSubs.map((sub) => {
                const supplier = data.suppliers.find((s) => s.id === sub.assignedSupplierId);
                const courier = data.couriers.find((c) => c.id === sub.courierId);
                const grossMargin =
                  sub.unitPurchasePriceSnapshotXof !== null
                    ? (sub.unitPublicPriceXof - sub.unitPurchasePriceSnapshotXof) * sub.quantity
                    : null;

                return (
                  <div key={sub.id} className="border border-slate-200 rounded-lg bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900">
                          {sub.reference} · {sub.quantity}× {sub.productNameSnapshot}
                        </p>
                        <p className="text-xs text-slate-500">
                          Variante : {sub.variantLabel} · Prix public unitaire :{' '}
                          <span className="font-mono">{formatXOF(sub.unitPublicPriceXof)}</span>
                        </p>
                      </div>
                      <OrderStatusText status={sub.status} />
                    </div>

                    {/* Bloc fournisseur attribué */}
                    <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <p className="font-medium text-slate-900">
                          Fournisseur :{' '}
                          {supplier ? `${supplier.businessName} (${supplier.commune})` : 'Non attribué'}
                        </p>
                        <p className="text-slate-600 font-mono font-tabular">
                          {sub.unitPurchasePriceSnapshotXof !== null
                            ? `PA snapshot : ${formatXOF(sub.unitPurchasePriceSnapshotXof)} · Coût : ${formatXOF(sub.supplierTotalCostXof)} · Marge : ${formatXOF(grossMargin)}`
                            : sub.attributionReason}
                        </p>
                        {sub.stockReserved && (
                          <p className="text-emerald-700 font-medium">Stock réservé physiquement chez le fournisseur</p>
                        )}
                        {sub.rejectionReason && (
                          <p className="text-red-700 font-medium">Motif refus : {sub.rejectionReason}</p>
                        )}
                        {courier && (
                          <p className="text-slate-600">
                            Livreur assigné : {courier.name} ({courier.phone})
                          </p>
                        )}
                      </div>

                      {!sub.settlementId && ASSIGNABLE_SUBORDER_STATUSES.includes(sub.status) && (
                        <button
                          type="button"
                          onClick={() => openAttribution(sub)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          {sub.status === 'SUPPLIER_REJECTED' ? 'Basculer vers secondaire' : supplier ? 'Réattribuer' : 'Choisir fournisseur'}
                        </button>
                      )}
                    </div>

                    {/* Actions du workflow machine à états */}
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {supplier && !['COMPLETED', 'CANCELLED'].includes(sub.status) && (
                        <button
                          type="button"
                          onClick={() =>
                            setWaCtx({
                              supplierId: supplier.id,
                              supplierName: supplier.businessName,
                              subOrderId: sub.id,
                              templateType: sub.status === 'READY_FOR_PICKUP' ? 'PICKUP_READY' : 'ORDER_CONFIRM',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-teal-700 hover:bg-teal-50"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          WhatsApp fournisseur
                        </button>
                      )}

                      {sub.status === 'AWAITING_SUPPLIER_CONFIRMATION' && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleTransition(sub, 'SUPPLIER_CONFIRMED', {
                                note: 'Disponibilité confirmée par le fournisseur. Stock réservé.',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Confirmer dispo & réserver stock
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleTransition(sub, 'SUPPLIER_REJECTED', {
                                rejectionReason: 'Rupture signalée lors de la vérification.',
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Signaler rupture
                          </button>
                        </>
                      )}

                      {sub.status === 'SUPPLIER_CONFIRMED' && (
                        <button
                          type="button"
                          onClick={() => handleTransition(sub, 'PREPARING', { note: 'Fournisseur prépare le colis.' })}
                          className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                        >
                          Lancer préparation
                        </button>
                      )}

                      {sub.status === 'PREPARING' && (
                        <button
                          type="button"
                          onClick={() => handleTransition(sub, 'READY_FOR_PICKUP', { note: 'Colis emballé prêt à collecter.' })}
                          className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                        >
                          Marquer prête collecte
                        </button>
                      )}

                      {sub.status === 'READY_FOR_PICKUP' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleTransition(sub, 'PICKED_UP', {
                              courierId: sub.courierId || data.couriers[0]?.id || null,
                              note: 'Récupérée chez le fournisseur.',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          Confirmer collecte livreur
                        </button>
                      )}

                      {sub.status === 'PICKED_UP' && (
                        <button
                          type="button"
                          onClick={() => handleTransition(sub, 'IN_TRANSIT', { note: 'Colis parti en livraison.' })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          Départ en livraison
                        </button>
                      )}

                      {sub.status === 'IN_TRANSIT' && (
                        <button
                          type="button"
                          onClick={() => {
                            setDeliverSub(sub);
                            setCourierId(sub.courierId || data.couriers[0]?.id || '');
                            setDeliveryCode('');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirmer livraison (code)
                        </button>
                      )}

                      {ALLOWED_SUBORDER_TRANSITIONS[sub.status].includes('RETURN_REQUESTED') && (
                        <button
                          type="button"
                          onClick={() => handleTransition(sub, 'RETURN_REQUESTED', { note: 'Colis refusé ou retour demandé par le client.' })}
                          className="px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          Refus / retour client
                        </button>
                      )}

                      {sub.status === 'RETURN_REQUESTED' && (
                        <button
                          type="button"
                          onClick={() => handleTransition(sub, 'RETURNED', { note: 'Colis retourné et contrôlé.' })}
                          className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800"
                        >
                          Retour reçu
                        </button>
                      )}

                      {ASSIGNABLE_SUBORDER_STATUSES.includes(sub.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Annuler ${sub.reference} (${sub.productNameSnapshot}) ? Le montant dû par le client sera réduit.`)) {
                              handleTransition(sub, 'CANCELLED', { note: 'Ligne annulée.' });
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Annuler la ligne
                        </button>
                      )}

                      {sub.settlementId && (
                        <span className="text-xs font-mono text-emerald-700 font-medium">
                          Réglée ({sub.settlementId})
                        </span>
                      )}
                    </div>

                    {/* Historique compact */}
                    <div className="pt-2 border-t border-slate-100 space-y-1">
                      {sub.history.slice(-3).map((h) => (
                        <p key={h.id} className="text-xs text-slate-500">
                          <span className="font-mono">{formatDateTime(h.createdAt)}</span> · {h.actor} — {h.note}
                        </p>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Drawer>

      {/* MODALE MOTEUR D'ATTRIBUTION MULTI-CRITÈRES */}
      <Modal
        open={!!assignSub}
        onClose={() => setAssignSub(null)}
        title={`Attribution fournisseur — ${assignSub?.reference || ''}`}
        subtitle="Score pondéré : stock vérifié (35), fiabilité (25), priorité (15), délai (10), zone (5), marge (10). Jamais le prix seul."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-slate-600">
              {assignSub?.quantity}× {assignSub?.productNameSnapshot}
            </p>
            <select
              value={assignMode}
              onChange={(e) => setAssignMode(e.target.value as AttributionMode)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium"
            >
              <option value="MANUAL">Mode : Attribution manuelle</option>
              <option value="PRIORITY">Mode : Priorité P1/P2</option>
              <option value="AUTO_SCORE">Mode : Score multi-critères</option>
            </select>
          </div>

          {loadingCandidates ? (
            <p className="text-xs text-slate-500 py-6 text-center">Calcul des scores fournisseurs...</p>
          ) : candidates.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">Aucune offre fournisseur liée à ce produit.</p>
          ) : (
            <div className="space-y-2.5">
              {candidates.map((cand) => (
                <div
                  key={cand.offerId}
                  className={`p-4 rounded-md border text-xs ${
                    cand.disqualifiedReason
                      ? 'border-slate-200 bg-slate-50 opacity-75'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">{cand.supplierName}</span>
                        <span className="text-slate-500">· {cand.commune} · P{cand.priority}</span>
                        <StockStatusText status={cand.stockStatus} isStale={cand.isStale} />
                      </div>
                      <p className="font-mono font-tabular text-slate-700">
                        PA : <strong>{formatXOF(cand.purchasePriceXof)}</strong> · Marge :{' '}
                        <span className="text-teal-700">{formatXOF(cand.unitMarginXof)} ({cand.marginPct}%)</span> ·{' '}
                        Dispo : {cand.availableToSell} · Fiabilité : {cand.reliabilityRate}% · Prép. : {cand.preparationDelayHours}h
                      </p>
                      {cand.disqualifiedReason ? (
                        <p className="text-red-700 font-medium">Exclu : {cand.disqualifiedReason}</p>
                      ) : (
                        <p className="text-slate-500">{cand.reasons.join(' · ')}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {!cand.disqualifiedReason && (
                        <div className="text-right">
                          <p className="font-mono text-base font-semibold text-slate-900">{cand.score}/100</p>
                          <p className="text-[11px] text-slate-500">Score</p>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={!!cand.disqualifiedReason}
                        onClick={() =>
                          handleAssign(
                            cand.offerId,
                            `Attribué en mode ${assignMode} (score ${cand.score}/100). Demande de confirmation requise.`
                          )
                        }
                        className="px-3 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        Attribuer
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>

      {/* CODE DE REMISE À DICTER AU CLIENT */}
      <Modal
        open={!!issuedCode}
        onClose={() => setIssuedCode(null)}
        title={`Code de remise — ${issuedCode?.reference || ''}`}
        subtitle="Dictez-le au client maintenant : il ne sera plus affiché ensuite. Ne le donnez pas au livreur."
      >
        <p className="text-center font-mono text-3xl font-semibold tracking-widest text-slate-900 py-4">{issuedCode?.code}</p>
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setIssuedCode(null)}
            className="px-4 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
          >
            Code transmis au client
          </button>
        </div>
      </Modal>

      {/* MODALE LIVRAISON AVEC CODE DE CONFIRMATION */}
      <Modal
        open={!!deliverSub}
        onClose={() => setDeliverSub(null)}
        title="Confirmer la livraison client"
        subtitle="Le code à 4 chiffres évite les clôtures fictives. La commande passera en paiement attendu tant que le cash n’est pas reversé."
      >
        {deliverSub && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleTransition(deliverSub, 'DELIVERED', {
                courierId,
                deliveryConfirmationCode: deliveryCode,
                note: 'Remise confirmée avec le code du client.',
              });
            }}
            className="space-y-4"
          >
            <p className="text-xs text-slate-600">
              Le client a reçu ce code avec sa commande et le retrouve dans son compte. S’il l’a perdu, émettez-en un
              nouveau depuis la fiche commande.
            </p>
            <label className="block text-xs font-medium text-slate-700">
              Livreur ayant remis le colis
              <select
                value={courierId}
                onChange={(e) => setCourierId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {data.couriers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Code de confirmation fourni par le client *
              <input
                required
                type="text"
                value={deliveryCode}
                onChange={(e) => setDeliveryCode(e.target.value)}
                placeholder="4 chiffres"
                inputMode="numeric"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDeliverSub(null)} className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800">
                Valider la livraison
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODALE CRÉATION COMMANDE MULTI-PRODUITS */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Enregistrer une commande client"
        subtitle="Le système fractionne automatiquement la commande en sous-commandes fournisseurs indépendantes."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-700">
              Nom complet client *
              <input
                required
                type="text"
                value={orderForm.customerName}
                onChange={(e) => setOrderForm({ ...orderForm, customerName: e.target.value })}
                placeholder="Ex: Kouassi Serge"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Téléphone (+225) *
              <input
                required
                type="text"
                value={orderForm.customerPhone}
                onChange={(e) => setOrderForm({ ...orderForm, customerPhone: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Commune Abidjan *
              <select
                value={orderForm.commune}
                onChange={(e) => setOrderForm({ ...orderForm, commune: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {data.deliveryZones.map((z) => (
                  <option key={z.id} value={z.commune}>
                    {z.commune} ({formatXOF(z.customerFeeXof)})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Mode de paiement
              <select
                value={orderForm.paymentMethod}
                onChange={(e) => setOrderForm({ ...orderForm, paymentMethod: e.target.value as PaymentMethod })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700 sm:col-span-2">
              Repère / Adresse précise *
              <input
                required
                type="text"
                value={orderForm.addressLandmark}
                onChange={(e) => setOrderForm({ ...orderForm, addressLandmark: e.target.value })}
                placeholder="Ex: Près de la pharmacie du Carrefour, immeuble B"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-800">Articles commandés</p>
              <button
                type="button"
                onClick={addItemLine}
                className="text-xs font-medium text-teal-700 hover:text-teal-800"
              >
                + Ajouter une ligne
              </button>
            </div>
            {orderForm.items.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <select
                  value={item.productId}
                  onChange={(e) => {
                    const next = [...orderForm.items];
                    next[idx] = { ...next[idx], productId: e.target.value };
                    setOrderForm({ ...orderForm, items: next });
                  }}
                  className="flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs"
                >
                  {data.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({formatXOF(p.publicPriceXof)})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={item.quantity}
                  onChange={(e) => {
                    const next = [...orderForm.items];
                    next[idx] = { ...next[idx], quantity: Number(e.target.value) };
                    setOrderForm({ ...orderForm, items: next });
                  }}
                  className="w-16 rounded-md border border-slate-300 px-2 py-2 text-xs font-mono text-center"
                />
                {orderForm.items.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setOrderForm({ ...orderForm, items: orderForm.items.filter((_, i) => i !== idx) })
                    }
                    className="text-xs text-red-600 hover:text-red-800 px-2"
                  >
                    Retirer
                  </button>
                )}
              </div>
            ))}
          </div>

          <label className="block text-xs font-medium text-slate-700">
            Stratégie d’attribution initiale
            <select
              value={orderForm.autoAssignMode}
              onChange={(e) => setOrderForm({ ...orderForm, autoAssignMode: e.target.value as AttributionMode })}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="MANUAL">Manuelle (l’opérateur sélectionne chaque fournisseur)</option>
              <option value="PRIORITY">Par priorité P1 puis P2 (vérification requise)</option>
              <option value="AUTO_SCORE">Score multi-critères (vérification requise)</option>
            </select>
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium">
              Annuler
            </button>
            <button type="submit" className="px-4 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800">
              Créer & fractionner
            </button>
          </div>
        </form>
      </Modal>

      <WhatsAppModal
        open={!!waCtx}
        onClose={() => setWaCtx(null)}
        supplierId={waCtx?.supplierId || null}
        supplierName={waCtx?.supplierName || ''}
        subOrderId={waCtx?.subOrderId || null}
        initialTemplate={waCtx?.templateType || 'ORDER_CONFIRM'}
        onLogged={onRefresh}
        notify={notify}
      />
    </div>
  );
}
