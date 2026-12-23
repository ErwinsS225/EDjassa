import { useEffect, useState, type FormEvent } from 'react';
import { PackageCheck, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import {
  DISPUTE_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  formatDateTime,
  formatXOF,
  type DisputeCategory,
} from '../../../shared/types.ts';
import { storefrontApi, type StorefrontTrackingResult } from '../../lib/storefrontApi.ts';

const CONDITION_LABELS: Record<'SEALED' | 'OPENED' | 'DAMAGED' | 'WRONG_ITEM', string> = {
  SEALED: 'Neuf / scellé',
  OPENED: 'Ouvert complet',
  DAMAGED: 'Endommagé / défectueux',
  WRONG_ITEM: 'Mauvaise référence',
};

export function OrderTrackingView({
  initialRef = '',
  initialPhone = '',
}: {
  initialRef?: string;
  initialPhone?: string;
}) {
  const [reference, setReference] = useState(initialRef);
  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<StorefrontTrackingResult | null>(null);

  // Formulaire client self-service (retour / litige)
  const [savForm, setSavForm] = useState<{
    parcelNumber: number;
    action: 'REQUEST_RETURN' | 'OPEN_DISPUTE';
    condition: 'SEALED' | 'OPENED' | 'DAMAGED' | 'WRONG_ITEM';
    disputeCategory: DisputeCategory;
    reason: string;
  } | null>(null);
  const [savSaving, setSavSaving] = useState(false);
  const [savMessage, setSavMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const runSearch = async (refVal: string, phoneVal: string) => {
    setError(null);
    setLoading(true);
    try {
      const data = await storefrontApi.trackOrder({ reference: refVal, phone: phoneVal });
      setResult(data);
    } catch (err) {
      setResult(null);
      setError((err as Error).message || 'Commande introuvable.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialRef && initialPhone) {
      runSearch(initialRef, initialPhone);
    }
  }, [initialRef, initialPhone]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSavForm(null);
    setSavMessage(null);
    runSearch(reference, phone);
  };

  const handleSavSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!savForm || !result) return;
    setSavSaving(true);
    setSavMessage(null);
    try {
      await storefrontApi.submitAfterSalesRequest({
        reference: result.reference,
        phone,
        parcelNumber: savForm.parcelNumber,
        action: savForm.action,
        condition: savForm.action === 'REQUEST_RETURN' ? savForm.condition : undefined,
        disputeCategory: savForm.action === 'OPEN_DISPUTE' ? savForm.disputeCategory : undefined,
        reason: savForm.reason.trim(),
      });
      setSavMessage({
        type: 'success',
        text:
          savForm.action === 'REQUEST_RETURN'
            ? `Votre demande de retour pour le colis ${savForm.parcelNumber} a bien été enregistrée. Notre équipe SAV vous contactera rapidement.`
            : `Votre signalement pour le colis ${savForm.parcelNumber} a bien été transmis à notre équipe SAV.`,
      });
      setSavForm(null);
      await runSearch(result.reference, phone);
    } catch (err) {
      setSavMessage({ type: 'error', text: (err as Error).message });
    } finally {
      setSavSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-neutral-100 tracking-tight">Suivre ma commande</h1>
        <p className="text-sm text-slate-600 dark:text-neutral-400">
          Saisissez votre référence de commande et le numéro de téléphone utilisé lors de l’achat pour consulter l’état de chaque colis ou solliciter le SAV.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <label className="sm:col-span-5 block text-xs font-medium text-slate-700 dark:text-neutral-300">
          Référence commande
          <input
            type="text"
            required
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Ex : CMD-2026-101"
            className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500"
          />
        </label>
        <label className="sm:col-span-4 block text-xs font-medium text-slate-700 dark:text-neutral-300">
          Téléphone
          <input
            type="tel"
            required
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+225 07 00 00 00 00"
            className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm font-mono text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500"
          />
        </label>
        <button
          type="submit"
          disabled={loading}
          className="sm:col-span-3 inline-flex items-center justify-center gap-2 h-10 px-4 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50"
        >
          <Search className="w-3.5 h-3.5" />
          {loading ? 'Recherche...' : 'Vérifier'}
        </button>
      </form>

      {error && (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-sm text-red-700 dark:text-red-300">{error}</div>
      )}

      {savMessage && (
        <div
          className={`p-4 rounded-lg border text-sm ${
            savMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-700 dark:text-red-300'
          }`}
        >
          {savMessage.text}
        </div>
      )}

      {result && (
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 dark:text-neutral-400">Commande {result.reference}</p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-neutral-100 mt-0.5">{result.overallStatusLabel}</h2>
            </div>
            <div className="text-sm sm:text-right">
              <p className="font-mono font-tabular font-bold text-slate-900 dark:text-neutral-100">{formatXOF(result.totalCustomerXof)}</p>
              {(result.refundedXof || 0) > 0 && (
                <p className="text-xs font-mono text-teal-700 dark:text-teal-400 font-medium">
                  Remboursé : {formatXOF(result.refundedXof || 0)}
                </p>
              )}
              <p className="text-xs text-slate-500 dark:text-neutral-400">{PAYMENT_METHOD_LABELS[result.paymentMethod]} · {result.commune}</p>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
              Suivi par colis ({result.parcels.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-neutral-800">
              {result.parcels.map((parcel) => {
                const isEditingThis = savForm?.parcelNumber === parcel.parcelNumber;
                return (
                  <div key={parcel.parcelNumber} className="py-4 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <PackageCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">
                            Colis {parcel.parcelNumber}/{parcel.parcelTotal} — {parcel.productName}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-neutral-400 mt-0.5">
                            {parcel.variantLabel} · Qté {parcel.quantity}
                          </p>
                        </div>
                      </div>
                      <div className="sm:text-right pl-7 sm:pl-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-neutral-100">{parcel.statusLabel}</p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-neutral-400 mt-0.5">
                          {formatDateTime(parcel.deliveredAt || parcel.updatedAt)}
                        </p>
                      </div>
                    </div>

                    {parcel.returnInfo && (
                      <div className="ml-7 p-3 rounded-md bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 space-y-0.5">
                        <p className="font-semibold">
                          Suivi retour ({CONDITION_LABELS[parcel.returnInfo.condition] || parcel.returnInfo.condition})
                        </p>
                        <p>{parcel.returnInfo.reason}</p>
                        <p className="text-[11px] opacity-80">
                          Demandé le {formatDateTime(parcel.returnInfo.requestedAt)}
                          {parcel.returnInfo.receivedAt ? ` · Reçu le ${formatDateTime(parcel.returnInfo.receivedAt)}` : ''}
                          {parcel.returnInfo.refundedAt ? ` · Remboursé le ${formatDateTime(parcel.returnInfo.refundedAt)}` : ''}
                        </p>
                        {parcel.returnInfo.rejectedReason && (
                          <p className="text-red-700 dark:text-red-300 font-medium pt-0.5">
                            Demande refusée : {parcel.returnInfo.rejectedReason}
                          </p>
                        )}
                      </div>
                    )}

                    {parcel.disputeInfo && (
                      <div className="ml-7 p-3 rounded-md bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 text-xs text-red-900 dark:text-red-200 space-y-0.5">
                        <p className="font-semibold">
                          Signalement SAV : {parcel.disputeInfo.categoryLabel}
                        </p>
                        <p>{parcel.disputeInfo.reason}</p>
                        {parcel.disputeInfo.resolution && (
                          <p className="text-emerald-800 dark:text-emerald-300 font-medium pt-0.5">
                            Décision : {parcel.disputeInfo.resolution}
                          </p>
                        )}
                      </div>
                    )}

                    {(parcel.canRequestReturn || parcel.canOpenDispute) && !isEditingThis && (
                      <div className="ml-7 flex flex-wrap gap-2">
                        {parcel.canRequestReturn && (
                          <button
                            type="button"
                            onClick={() => {
                              setSavMessage(null);
                              setSavForm({
                                parcelNumber: parcel.parcelNumber,
                                action: 'REQUEST_RETURN',
                                condition: 'SEALED',
                                disputeCategory: 'DAMAGED_PRODUCT',
                                reason: '',
                              });
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium text-slate-700 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Demander un retour
                          </button>
                        )}
                        {parcel.canOpenDispute && (
                          <button
                            type="button"
                            onClick={() => {
                              setSavMessage(null);
                              setSavForm({
                                parcelNumber: parcel.parcelNumber,
                                action: 'OPEN_DISPUTE',
                                condition: 'SEALED',
                                disputeCategory: 'DAMAGED_PRODUCT',
                                reason: '',
                              });
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-200 dark:border-red-900 bg-red-50/60 dark:bg-red-950/30 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100/70"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Signaler un souci
                          </button>
                        )}
                      </div>
                    )}

                    {isEditingThis && savForm && (
                      <form
                        onSubmit={handleSavSubmit}
                        className="ml-7 p-4 rounded-lg border border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-950/70 space-y-3"
                      >
                        <p className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
                          {savForm.action === 'REQUEST_RETURN'
                            ? `Demande de retour — Colis ${parcel.parcelNumber}`
                            : `Signaler un souci — Colis ${parcel.parcelNumber}`}
                        </p>
                        {savForm.action === 'REQUEST_RETURN' ? (
                          <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                            État du produit
                            <select
                              value={savForm.condition}
                              onChange={(e) =>
                                setSavForm({
                                  ...savForm,
                                  condition: e.target.value as typeof savForm.condition,
                                })
                              }
                              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-slate-900 dark:text-neutral-100"
                            >
                              <option value="SEALED">Neuf / scellé (emballage intact)</option>
                              <option value="OPENED">Ouvert mais complet</option>
                              <option value="DAMAGED">Endommagé / défectueux</option>
                              <option value="WRONG_ITEM">Mauvaise référence / taille</option>
                            </select>
                          </label>
                        ) : (
                          <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                            Nature du problème
                            <select
                              value={savForm.disputeCategory}
                              onChange={(e) =>
                                setSavForm({
                                  ...savForm,
                                  disputeCategory: e.target.value as DisputeCategory,
                                })
                              }
                              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-slate-900 dark:text-neutral-100"
                            >
                              {Object.entries(DISPUTE_CATEGORY_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                  {label}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                          Expliquez votre demande *
                          <textarea
                            required
                            minLength={5}
                            rows={2}
                            value={savForm.reason}
                            onChange={(e) => setSavForm({ ...savForm, reason: e.target.value })}
                            placeholder="Ex : Le carton est arrivé abîmé ou la taille ne convient pas..."
                            className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-xs text-slate-900 dark:text-neutral-100"
                          />
                        </label>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSavForm(null)}
                            className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-neutral-700 text-xs font-medium text-slate-700 dark:text-neutral-300"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            disabled={savSaving}
                            className="px-3 py-1.5 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50"
                          >
                            {savSaving ? 'Envoi...' : 'Envoyer la demande'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-neutral-400">
              <span>
                Livraison prévue à : <strong className="text-slate-800 dark:text-neutral-200">{result.commune}</strong> — {result.addressLandmark}
              </span>
              {typeof result.returnPolicyDays === 'number' && result.returnPolicyDays > 0 && (
                <span>Délai de retour : {result.returnPolicyDays} jours après livraison</span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
