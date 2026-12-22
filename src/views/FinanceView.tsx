import { useMemo, useState } from 'react';
import { Download, Plus, CheckCircle2 } from 'lucide-react';
import {
  PAYMENT_METHOD_LABELS,
  REFUNDABLE_SUBORDER_STATUSES,
  formatDateTime,
  formatXOF,
  type PaymentMethod,
  type PaymentRecord,
} from '../../shared/types.ts';
import { api, type BootstrapPayload } from '../lib/api.ts';
import { Modal } from '../components/ModalDrawer.tsx';

export function FinanceView({
  data,
  onRefresh,
  notify,
}: {
  data: BootstrapPayload;
  onRefresh: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [subTab, setSubTab] = useState<'PAYMENTS' | 'SETTLEMENTS' | 'LEDGER' | 'EXPENSES'>('PAYMENTS');
  const [collectPay, setCollectPay] = useState<PaymentRecord | null>(null);
  const [collectForm, setCollectForm] = useState({
    collectedAmountXof: 0,
    collectorName: '',
    reference: '',
    markRemitted: true,
    note: '',
  });

  const [refundPay, setRefundPay] = useState<PaymentRecord | null>(null);
  const [refundForm, setRefundForm] = useState({ subOrderId: '', amountXof: 0, reference: '', note: '' });

  const [settModalSupplierId, setSettModalSupplierId] = useState<string | null>(null);
  const [settForm, setSettForm] = useState({
    paymentMethod: 'WAVE' as PaymentMethod,
    paymentReference: '',
    note: '',
  });

  const [expOpen, setExpOpen] = useState(false);
  const [expForm, setExpForm] = useState({
    category: 'PACKAGING' as 'LOGISTICS_EXTRA' | 'PACKAGING' | 'COMMUNICATION' | 'FAILED_DELIVERY' | 'MARKETING' | 'OTHER',
    label: '',
    amountXof: 2000,
  });

  const metrics = data.metrics;

  // Sous-commandes livrées, non encore réglées, groupées par fournisseur
  const payableGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        supplierId: string;
        supplierName: string;
        accountRef: string;
        eligibleSubs: typeof data.subOrders;
        blockedSubs: typeof data.subOrders;
        eligibleAmountXof: number;
        blockedAmountXof: number;
      }
    >();

    for (const sub of data.subOrders) {
      if (!sub.assignedSupplierId || sub.settlementId) continue;
      if (!['DELIVERED', 'PAYMENT_PENDING', 'PAYMENT_CONFIRMED', 'COMPLETED'].includes(sub.status)) continue;
      const sup = data.suppliers.find((s) => s.id === sub.assignedSupplierId);
      if (!sup) continue;

      const pay = data.payments.find((p) => p.orderId === sub.orderId);
      const isCollected = !!pay && (pay.status === 'COLLECTED' || pay.status === 'REMITTED');

      if (!map.has(sup.id)) {
        map.set(sup.id, {
          supplierId: sup.id,
          supplierName: sup.businessName,
          accountRef: sup.paymentAccountRef || sup.phonePrimary,
          eligibleSubs: [],
          blockedSubs: [],
          eligibleAmountXof: 0,
          blockedAmountXof: 0,
        });
      }
      const grp = map.get(sup.id)!;
      if (isCollected) {
        grp.eligibleSubs.push(sub);
        grp.eligibleAmountXof += sub.supplierTotalCostXof;
      } else {
        grp.blockedSubs.push(sub);
        grp.blockedAmountXof += sub.supplierTotalCostXof;
      }
    }
    return Array.from(map.values());
  }, [data.subOrders, data.suppliers, data.payments]);

  const handleOpenCollect = (pay: PaymentRecord) => {
    setCollectPay(pay);
    setCollectForm({
      collectedAmountXof: pay.expectedAmountXof,
      collectorName: pay.collectorName !== 'À assigner' && pay.collectorName !== 'Non assigné' ? pay.collectorName : 'Souleymane Cissé',
      reference: pay.reference.startsWith('COD-') ? `CASH-${pay.orderReference.slice(-3)}` : pay.reference,
      markRemitted: true,
      note: '',
    });
  };

  const handleSubmitCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectPay) return;
    try {
      await api.collectPayment(collectPay.id, collectForm);
      notify('success', `Encaissement enregistré pour ${collectPay.orderReference}.`);
      setCollectPay(null);
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const refundedOf = (pay: PaymentRecord) => data.orders.find((o) => o.id === pay.orderId)?.refundedXof || 0;
  const overpaidOf = (pay: PaymentRecord) =>
    Math.max(0, pay.collectedAmountXof - refundedOf(pay) - pay.expectedAmountXof);
  const refundableSubsOf = (pay: PaymentRecord) =>
    pay.collectedAmountXof > refundedOf(pay)
      ? data.subOrders.filter((s) => s.orderId === pay.orderId && REFUNDABLE_SUBORDER_STATUSES.includes(s.status))
      : [];

  const handleOpenRefund = (pay: PaymentRecord) => {
    const returned = refundableSubsOf(pay).find((s) => s.status === 'RETURNED');
    setRefundPay(pay);
    setRefundForm({ subOrderId: returned?.id || '', amountXof: overpaidOf(pay), reference: '', note: '' });
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundPay) return;
    try {
      await api.refundPayment(refundPay.id, { ...refundForm, subOrderId: refundForm.subOrderId || null });
      notify('success', `Remboursement de ${formatXOF(refundForm.amountXof)} enregistré pour ${refundPay.orderReference}.`);
      setRefundPay(null);
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const activeSettGroup = payableGroups.find((g) => g.supplierId === settModalSupplierId) || null;

  const handleSubmitSettlement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSettGroup) return;
    try {
      await api.createSettlement({
        supplierId: activeSettGroup.supplierId,
        subOrderIds: activeSettGroup.eligibleSubs.map((s) => s.id),
        paymentMethod: settForm.paymentMethod,
        paymentReference: settForm.paymentReference,
        note: settForm.note,
      });
      notify('success', `Règlement fournisseur validé (${formatXOF(activeSettGroup.eligibleAmountXof)}).`);
      setSettModalSupplierId(null);
      setSettForm({ paymentMethod: 'WAVE', paymentReference: '', note: '' });
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createExpense(expForm);
      notify('success', `Dépense « ${expForm.label} » comptabilisée.`);
      setExpOpen(false);
      setExpForm({ category: 'PACKAGING', label: '', amountXof: 2000 });
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Comptabilité FCFA & trésorerie</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Chaque FCFA encaissé, dépensé ou dû est tracé en entiers XOF dans un grand livre immuable.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setExpOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Dépense
          </button>
          <button
            type="button"
            onClick={async () => {
              try {
                await api.downloadFinanceCsv();
                notify('success', 'Export CSV du grand livre téléchargé.');
              } catch (err) {
                notify('error', (err as Error).message);
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter CSV
          </button>
        </div>
      </div>

      {/* Synthèse financière stricte */}
      <div className="grid grid-cols-2 lg:grid-cols-5 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {[
          { label: 'Commandé (GMV)', value: metrics.orderedGmvXof, color: 'text-slate-900' },
          { label: 'Encaissé réel', value: metrics.cashCollectedXof, color: 'text-emerald-700' },
          { label: 'COD en attente', value: metrics.pendingCodXof, color: 'text-amber-700' },
          { label: 'Dû fournisseurs', value: metrics.supplierDuePayableXof, color: 'text-amber-700' },
          { label: 'Résultat net est.', value: metrics.netOperatingResultXof, color: metrics.netOperatingResultXof >= 0 ? 'text-teal-700' : 'text-red-700' },
        ].map((item) => (
          <div key={item.label} className="p-4">
            <p className="text-xs text-slate-500">{item.label}</p>
            <p className={`mt-1 text-lg font-mono font-tabular font-semibold ${item.color}`}>
              {formatXOF(item.value)}
            </p>
          </div>
        ))}
      </div>

      {/* Sous-onglets */}
      <div className="flex items-center gap-0.5 p-1 bg-slate-200/70 rounded-lg overflow-x-auto w-fit">
        {[
          { id: 'PAYMENTS', label: `Encaissements & COD (${data.payments.length})` },
          { id: 'SETTLEMENTS', label: `Règlements fournisseurs (${data.settlements.length})` },
          { id: 'LEDGER', label: `Grand livre (${data.ledger.length})` },
          { id: 'EXPENSES', label: `Dépenses (${data.expenses.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
              subTab === t.id ? 'bg-white text-slate-900' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ENCAISSEMENTS & COD */}
      {subTab === 'PAYMENTS' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                  <th className="text-left px-5 py-3">Commande / Réf.</th>
                  <th className="text-left px-4 py-3">Méthode</th>
                  <th className="text-left px-4 py-3">Encaisseur</th>
                  <th className="text-right px-4 py-3">Attendu</th>
                  <th className="text-right px-4 py-3">Encaissé</th>
                  <th className="text-right px-4 py-3">Écart</th>
                  <th className="text-left px-4 py-3">Statut</th>
                  <th className="text-right px-5 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-mono font-semibold text-slate-900">{pay.orderReference}</p>
                      <p className="text-xs font-mono text-slate-500">{pay.reference}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700 whitespace-nowrap">
                      {PAYMENT_METHOD_LABELS[pay.method]}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{pay.collectorName}</td>
                    <td className="px-4 py-3.5 text-right font-mono font-tabular text-slate-900">
                      {formatXOF(pay.expectedAmountXof)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-tabular text-emerald-700 font-medium">
                      {formatXOF(pay.collectedAmountXof)}
                      {refundedOf(pay) > 0 && (
                        <span className="block text-xs text-red-700">− {formatXOF(refundedOf(pay))} remboursés</span>
                      )}
                    </td>
                    <td
                      className={`px-4 py-3.5 text-right font-mono font-tabular text-xs ${
                        pay.varianceXof === 0 ? 'text-slate-500' : 'text-red-700 font-semibold'
                      }`}
                    >
                      {formatXOF(pay.varianceXof)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold">
                      <span
                        className={
                          pay.status === 'REMITTED' || pay.status === 'COLLECTED'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }
                      >
                        {pay.status === 'REMITTED'
                          ? 'Reversé'
                          : pay.status === 'COLLECTED'
                            ? 'Encaissé'
                            : pay.status === 'PARTIAL'
                              ? 'Partiel'
                              : pay.status === 'REFUNDED'
                                ? 'Remboursé'
                                : pay.expectedAmountXof === 0
                                  ? 'Sans objet'
                                  : 'En attente'}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {(overpaidOf(pay) > 0 || refundableSubsOf(pay).length > 0) && (
                        <button
                          type="button"
                          onClick={() => handleOpenRefund(pay)}
                          className="mr-2 px-3 py-1.5 rounded-md border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50"
                        >
                          Rembourser
                        </button>
                      )}
                      {pay.status !== 'REMITTED' && pay.expectedAmountXof > 0 ? (
                        <button
                          type="button"
                          onClick={() => handleOpenCollect(pay)}
                          className="px-3 py-1.5 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
                        >
                          Encaisser
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">Verrouillé</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* RÈGLEMENTS FOURNISSEURS */}
      {subTab === 'SETTLEMENTS' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <p className="text-sm font-semibold text-slate-900">Soldes à reverser aux fournisseurs</p>
              <p className="text-xs text-slate-500">
                Règle de sécurité : un fournisseur ne peut être réglé que sur des commandes livrées ET effectivement encaissées.
              </p>
            </div>
            {payableGroups.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500">
                Aucun solde fournisseur en attente de reversement.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {payableGroups.map((g) => (
                  <div key={g.supplierId} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 text-xs">
                      <p className="text-sm font-semibold text-slate-900">{g.supplierName}</p>
                      <p className="text-slate-500">Compte : {g.accountRef}</p>
                      <p className="font-mono font-tabular text-emerald-700">
                        Éligible maintenant (encaissé) : <strong>{formatXOF(g.eligibleAmountXof)}</strong> ({g.eligibleSubs.length} sous-commande(s))
                      </p>
                      {g.blockedAmountXof > 0 && (
                        <p className="font-mono font-tabular text-amber-700">
                          Bloqué (COD non reversé) : {formatXOF(g.blockedAmountXof)} ({g.blockedSubs.length} sous-commande(s))
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={g.eligibleAmountXof === 0}
                      onClick={() => {
                        setSettModalSupplierId(g.supplierId);
                        setSettForm({ paymentMethod: 'WAVE', paymentReference: '', note: '' });
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Valider le règlement
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200">
              <p className="text-sm font-semibold text-slate-900">Historique des règlements validés (verrouillés)</p>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                  <th className="text-left px-5 py-2.5">Référence</th>
                  <th className="text-left px-4 py-2.5">Fournisseur</th>
                  <th className="text-left px-4 py-2.5">Canal / Justificatif</th>
                  <th className="text-right px-4 py-2.5">Montant</th>
                  <th className="text-right px-5 py-2.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.settlements.map((st) => {
                  const sup = data.suppliers.find((s) => s.id === st.supplierId);
                  return (
                    <tr key={st.id}>
                      <td className="px-5 py-3 font-mono font-semibold text-slate-900">{st.reference}</td>
                      <td className="px-4 py-3 text-slate-800">{sup?.businessName || st.supplierId}</td>
                      <td className="px-4 py-3 text-xs font-mono text-slate-600">
                        {PAYMENT_METHOD_LABELS[st.paymentMethod]} · {st.paymentReference}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-tabular font-semibold text-slate-900">
                        {formatXOF(st.amountXof)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-slate-500">
                        {formatDateTime(st.paidAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* GRAND LIVRE IMMUABLE */}
      {subTab === 'LEDGER' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                  <th className="text-left px-5 py-3">Date</th>
                  <th className="text-left px-4 py-3">Type</th>
                  <th className="text-left px-4 py-3">Référence</th>
                  <th className="text-left px-4 py-3">Description</th>
                  <th className="text-right px-5 py-3">Montant (FCFA)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.ledger.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(l.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">{l.entryType}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-800 whitespace-nowrap">{l.reference}</td>
                    <td className="px-4 py-3 text-xs text-slate-800">{l.description}</td>
                    <td
                      className={`px-5 py-3 text-right font-mono font-tabular font-semibold whitespace-nowrap ${
                        l.direction === 'INFLOW' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {l.direction === 'INFLOW' ? '+' : '−'} {formatXOF(l.amountXof)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DÉPENSES */}
      {subTab === 'EXPENSES' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                <th className="text-left px-5 py-3">Référence</th>
                <th className="text-left px-4 py-3">Catégorie</th>
                <th className="text-left px-4 py-3">Libellé</th>
                <th className="text-right px-4 py-3">Montant</th>
                <th className="text-right px-5 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.expenses.map((ex) => (
                <tr key={ex.id}>
                  <td className="px-5 py-3 font-mono font-medium text-slate-900">{ex.reference}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{ex.category}</td>
                  <td className="px-4 py-3 text-slate-800">{ex.label}</td>
                  <td className="px-4 py-3 text-right font-mono font-tabular font-semibold text-red-700">
                    {formatXOF(ex.amountXof)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-slate-500">
                    {formatDateTime(ex.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* MODALE ENCAISSEMENT / RAPPROCHEMENT COD */}
      <Modal
        open={!!collectPay}
        onClose={() => setCollectPay(null)}
        title={`Enregistrer un encaissement — ${collectPay?.orderReference || ''}`}
        subtitle="Une commande livrée en COD ne devient payée qu’après validation réelle de la collecte et du reversement."
      >
        {collectPay && (
          <form onSubmit={handleSubmitCollect} className="space-y-4">
            <p className="text-xs text-slate-600">
              Montant attendu : <strong className="font-mono text-slate-900">{formatXOF(collectPay.expectedAmountXof)}</strong>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-700">
                Montant réellement encaissé (FCFA) *
                <input
                  required
                  type="number"
                  min={0}
                  value={collectForm.collectedAmountXof}
                  onChange={(e) => setCollectForm({ ...collectForm, collectedAmountXof: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Nom de l’encaisseur / livreur *
                <input
                  required
                  type="text"
                  value={collectForm.collectorName}
                  onChange={(e) => setCollectForm({ ...collectForm, collectorName: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Référence reçu / transaction Mobile Money *
              <input
                required
                type="text"
                value={collectForm.reference}
                onChange={(e) => setCollectForm({ ...collectForm, reference: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={collectForm.markRemitted}
                onChange={(e) => setCollectForm({ ...collectForm, markRemitted: e.target.checked })}
              />
              Fonds effectivement reversés en caisse / compte principal
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCollectPay(null)} className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800">
                Valider l’encaissement
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODALE REMBOURSEMENT CLIENT */}
      <Modal
        open={!!refundPay}
        onClose={() => setRefundPay(null)}
        title={`Rembourser le client — ${refundPay?.orderReference || ''}`}
        subtitle="À saisir une fois l’argent rendu. Le montant est inscrit au grand livre et ne peut plus être modifié."
      >
        {refundPay && (
          <form onSubmit={handleSubmitRefund} className="space-y-4">
            <label className="block text-xs font-medium text-slate-700">
              Objet du remboursement
              <select
                value={refundForm.subOrderId}
                onChange={(e) => setRefundForm({ ...refundForm, subOrderId: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Trop-perçu ({formatXOF(overpaidOf(refundPay))})</option>
                {refundableSubsOf(refundPay).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.reference} · {s.quantity}× {s.productNameSnapshot} ({formatXOF(s.unitPublicPriceXof * s.quantity)})
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-slate-700">
                Montant rendu (FCFA) *
                <input
                  required
                  type="number"
                  min={1}
                  value={refundForm.amountXof}
                  onChange={(e) => setRefundForm({ ...refundForm, amountXof: Number(e.target.value) })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Référence du paiement *
                <input
                  required
                  minLength={2}
                  type="text"
                  value={refundForm.reference}
                  onChange={(e) => setRefundForm({ ...refundForm, reference: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Motif *
              <input
                required
                minLength={3}
                type="text"
                value={refundForm.note}
                onChange={(e) => setRefundForm({ ...refundForm, note: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRefundPay(null)} className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 rounded-md bg-red-700 text-white text-xs font-medium hover:bg-red-800">
                Enregistrer le remboursement
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODALE RÈGLEMENT FOURNISSEUR */}
      <Modal
        open={!!activeSettGroup}
        onClose={() => setSettModalSupplierId(null)}
        title={`Valider règlement — ${activeSettGroup?.supplierName || ''}`}
        subtitle="Protection anti-double règlement : les sous-commandes sélectionnées seront verrouillées définitivement."
      >
        {activeSettGroup && (
          <form onSubmit={handleSubmitSettlement} className="space-y-4">
            <div className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p className="font-mono font-semibold text-slate-900">
                Montant à reverser : {formatXOF(activeSettGroup.eligibleAmountXof)}
              </p>
              <p className="text-slate-600">
                Lignes : {activeSettGroup.eligibleSubs.map((s) => s.reference).join(', ')}
              </p>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Canal de versement
              <select
                value={settForm.paymentMethod}
                onChange={(e) => setSettForm({ ...settForm, paymentMethod: e.target.value as PaymentMethod })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Référence justificatif (Wave / OM / Reçu espèces) *
              <input
                required
                type="text"
                value={settForm.paymentReference}
                onChange={(e) => setSettForm({ ...settForm, paymentReference: e.target.value })}
                placeholder="Ex: WV-OUT-78412"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSettModalSupplierId(null)} className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800">
                Exécuter & verrouiller
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* MODALE DÉPENSE */}
      <Modal open={expOpen} onClose={() => setExpOpen(false)} title="Enregistrer une dépense opérationnelle">
        <form onSubmit={handleSubmitExpense} className="space-y-4">
          <label className="block text-xs font-medium text-slate-700">
            Catégorie
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value as typeof expForm.category })}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="PACKAGING">Emballages & sachets</option>
              <option value="COMMUNICATION">Crédit appel / WhatsApp</option>
              <option value="LOGISTICS_EXTRA">Supplément logistique</option>
              <option value="FAILED_DELIVERY">Course échouée</option>
              <option value="MARKETING">Marketing / visuels</option>
              <option value="OTHER">Autre dépense</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Libellé *
            <input
              required
              type="text"
              value={expForm.label}
              onChange={(e) => setExpForm({ ...expForm, label: e.target.value })}
              placeholder="Ex: Course retour colis non récupéré"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Montant (FCFA entier) *
            <input
              required
              type="number"
              min={50}
              value={expForm.amountXof}
              onChange={(e) => setExpForm({ ...expForm, amountXof: Number(e.target.value) })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExpOpen(false)} className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium">
              Annuler
            </button>
            <button type="submit" className="px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800">
              Comptabiliser
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
