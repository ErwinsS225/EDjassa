import { useEffect, useState, type FormEvent } from 'react';
import { PackageCheck, Search } from 'lucide-react';
import { PAYMENT_METHOD_LABELS, formatDateTime, formatXOF } from '../../../shared/types.ts';
import { storefrontApi, type StorefrontTrackingResult } from '../../lib/storefrontApi.ts';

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
    runSearch(reference, phone);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-8">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-neutral-100 tracking-tight">Suivre ma commande</h1>
        <p className="text-sm text-slate-600 dark:text-neutral-400">
          Saisissez votre référence de commande et le numéro de téléphone utilisé lors de l’achat pour consulter l’état de chaque colis.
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

      {result && (
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs text-slate-500 dark:text-neutral-400">Commande {result.reference}</p>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-neutral-100 mt-0.5">{result.overallStatusLabel}</h2>
            </div>
            <div className="text-sm sm:text-right">
              <p className="font-mono font-tabular font-bold text-slate-900 dark:text-neutral-100">{formatXOF(result.totalCustomerXof)}</p>
              <p className="text-xs text-slate-500 dark:text-neutral-400">{PAYMENT_METHOD_LABELS[result.paymentMethod]} · {result.commune}</p>
            </div>
          </div>

          <div className="p-6 space-y-4">
            <h3 className="text-xs font-semibold text-slate-900 dark:text-neutral-100">
              Suivi par colis ({result.parcels.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-neutral-800">
              {result.parcels.map((parcel) => (
                <div key={parcel.parcelNumber} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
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
              ))}
            </div>
            <div className="pt-4 border-t border-slate-100 dark:border-neutral-800 text-xs text-slate-500 dark:text-neutral-400">
              Livraison prévue à : <strong className="text-slate-800 dark:text-neutral-200">{result.commune}</strong> — {result.addressLandmark}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
