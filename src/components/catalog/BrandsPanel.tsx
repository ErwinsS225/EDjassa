import { useState, type FormEvent } from 'react';
import { Tag, CheckCircle2, Ban } from 'lucide-react';
import { api, type BootstrapPayload } from '../../lib/api.ts';

export function BrandsPanel({
  data,
  onRefresh,
  notify,
}: {
  data: BootstrapPayload;
  onRefresh: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const brands = data.brands || [];

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.createBrand({ name: name.trim(), country: country.trim(), description: description.trim() });
      notify('success', `Marque « ${name.trim()} » ajoutée.`);
      setName('');
      setCountry('');
      setDescription('');
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (id: string, isActive: boolean, brandName: string) => {
    try {
      await api.updateBrand(id, { isActive: !isActive });
      notify('success', `Marque « ${brandName} » ${!isActive ? 'activée' : 'désactivée'}.`);
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <p className="text-sm font-semibold text-slate-900">Référentiel des marques ({brands.length})</p>
            <p className="text-xs text-slate-500">Table dédiée brands reliée aux fiches produits centralisées.</p>
          </div>
          <Tag className="w-4 h-4 text-slate-400" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                <th className="text-left px-5 py-2.5">Marque</th>
                <th className="text-left px-4 py-2.5">Origine</th>
                <th className="text-right px-4 py-2.5">Produits</th>
                <th className="text-left px-4 py-2.5">Statut</th>
                <th className="text-right px-5 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {brands.map((b) => {
                const count = data.products.filter((p) => p.brandId === b.id || p.brand === b.name).length;
                return (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 text-xs">{b.name}</p>
                      {b.description && <p className="text-[11px] text-slate-500 mt-0.5">{b.description}</p>}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{b.country || '—'}</td>
                    <td className="px-4 py-3 text-right font-mono font-tabular text-xs">{count}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium ${
                          b.isActive ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {b.isActive ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" /> Active
                          </>
                        ) : (
                          <>
                            <Ban className="w-3.5 h-3.5" /> Inactive
                          </>
                        )}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleToggle(b.id, b.isActive, b.name)}
                        className="px-2.5 py-1 rounded border border-slate-300 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        {b.isActive ? 'Désactiver' : 'Réactiver'}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {brands.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs text-slate-500">
                    Aucune marque enregistrée.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form onSubmit={handleCreate} className="bg-white border border-slate-200 rounded-lg p-5 space-y-3 h-fit">
        <h2 className="text-sm font-semibold text-slate-900">Nouvelle marque</h2>
        <label className="block text-xs font-medium text-slate-700">
          Nom de la marque *
          <input
            required
            type="text"
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex : Ivoire Audio"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          Pays / origine
          <input
            type="text"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
            placeholder="Ex : Côte d’Ivoire"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="block text-xs font-medium text-slate-700">
          Description
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Positionnement qualité / origine..."
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {submitting ? 'Enregistrement...' : 'Ajouter la marque'}
        </button>
      </form>
    </div>
  );
}
