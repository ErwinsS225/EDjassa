import { useState } from 'react';
import { Plus, Phone } from 'lucide-react';
import { formatXOF } from '../../shared/types.ts';
import { api, type BootstrapPayload } from '../lib/api.ts';
import { Modal } from '../components/ModalDrawer.tsx';
import { OrderStatusText } from '../components/StatusText.tsx';

export function LogisticsView({
  data,
  onRefresh,
  notify,
}: {
  data: BootstrapPayload;
  onRefresh: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [subTab, setSubTab] = useState<'RUNS' | 'COURIERS' | 'ZONES'>('RUNS');
  const [createOpen, setCreateOpen] = useState(false);
  const [courierForm, setCourierForm] = useState({
    name: '',
    phone: '+225 ',
    vehicle: 'MOTO' as 'MOTO' | 'VOITURE' | 'TRICYCLE',
    communes: 'Plateau, Cocody, Marcory',
    notes: '',
  });

  const activeRuns = data.subOrders.filter((s) =>
    ['READY_FOR_PICKUP', 'PICKED_UP', 'IN_TRANSIT', 'PREPARING'].includes(s.status)
  );

  const handleCreateCourier = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createCourier({
        name: courierForm.name,
        phone: courierForm.phone,
        vehicle: courierForm.vehicle,
        communes: courierForm.communes.split(',').map((s) => s.trim()).filter(Boolean),
        notes: courierForm.notes,
      });
      notify('success', `Livreur partenaire « ${courierForm.name} » ajouté.`);
      setCreateOpen(false);
      setCourierForm({ name: '', phone: '+225 ', vehicle: 'MOTO', communes: 'Plateau, Cocody, Marcory', notes: '' });
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleAssignCourier = async (subId: string, courierId: string) => {
    const sub = data.subOrders.find((s) => s.id === subId);
    if (!sub) return;
    try {
      const nextStatus = sub.status === 'READY_FOR_PICKUP' ? 'PICKED_UP' : sub.status;
      await api.transitionSubOrder(subId, {
        toStatus: nextStatus === sub.status ? 'PICKED_UP' : nextStatus,
        courierId,
        note: 'Livreur affecté depuis le module logistique.',
      });
      notify('success', 'Course affectée au livreur.');
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleZoneUpdate = async (zoneId: string, customerFeeXof: number, courierCostXof: number) => {
    try {
      await api.updateZone(zoneId, { customerFeeXof, courierCostXof });
      notify('success', 'Tarif de livraison mis à jour.');
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-5 animate-panel-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Logistique & livraisons Abidjan</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Coordination des collectes fournisseurs, livreurs partenaires indépendants et grilles par commune.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Ajouter un livreur
        </button>
      </div>

      <div className="flex items-center gap-0.5 p-1 bg-slate-200/70 rounded-lg w-fit">
        {[
          { id: 'RUNS', label: `Courses actives (${activeRuns.length})` },
          { id: 'COURIERS', label: `Livreurs (${data.couriers.length})` },
          { id: 'ZONES', label: `Zones & tarifs (${data.deliveryZones.length})` },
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

      {subTab === 'RUNS' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                  <th className="text-left px-5 py-3">Colis</th>
                  <th className="text-left px-4 py-3">Collecte (Fournisseur)</th>
                  <th className="text-left px-4 py-3">Destination (Client)</th>
                  <th className="text-left px-4 py-3">Statut</th>
                  <th className="text-left px-4 py-3">Code remise</th>
                  <th className="text-right px-5 py-3">Livreur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeRuns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                      Aucune course en préparation ou en transit actuellement.
                    </td>
                  </tr>
                ) : (
                  activeRuns.map((sub) => {
                    const order = data.orders.find((o) => o.id === sub.orderId);
                    const sup = data.suppliers.find((s) => s.id === sub.assignedSupplierId);
                    const courier = data.couriers.find((c) => c.id === sub.courierId);
                    return (
                      <tr key={sub.id} className="hover:bg-slate-50">
                        <td className="px-5 py-3.5">
                          <p className="font-mono font-semibold text-slate-900">{sub.reference}</p>
                          <p className="text-xs text-slate-500">{sub.quantity}× {sub.productNameSnapshot}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-slate-900">{sup?.businessName || '—'}</p>
                          <p className="text-slate-500">{sup?.commune} · {sup?.phonePrimary}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs">
                          <p className="font-medium text-slate-900">{order?.customerName} ({order?.commune})</p>
                          <p className="text-slate-500">{order?.addressLandmark}</p>
                        </td>
                        <td className="px-4 py-3.5"><OrderStatusText status={sub.status} /></td>
                        <td className="px-4 py-3.5 font-mono font-semibold text-slate-900">{sub.deliveryConfirmationCode}</td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          {courier ? (
                            <span className="text-xs font-medium text-slate-800">{courier.name}</span>
                          ) : sub.status === 'READY_FOR_PICKUP' ? (
                            <select
                              defaultValue=""
                              onChange={(e) => {
                                if (e.target.value) handleAssignCourier(sub.id, e.target.value);
                              }}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                              <option value="">Assigner...</option>
                              {data.couriers.map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs text-slate-400">En prép.</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'COURIERS' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                <th className="text-left px-5 py-3">Livreur partenaire</th>
                <th className="text-left px-4 py-3">Téléphone</th>
                <th className="text-left px-4 py-3">Véhicule</th>
                <th className="text-left px-4 py-3">Communes couvertes</th>
                <th className="text-right px-5 py-3">Courses actives</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.couriers.map((c) => {
                const count = data.subOrders.filter((s) => s.courierId === c.id && !['COMPLETED', 'CANCELLED'].includes(s.status)).length;
                return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">{c.notes}</p>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                      <a href={`tel:${c.phone.replace(/\s+/g, '')}`} className="inline-flex items-center gap-1 hover:text-teal-700">
                        <Phone className="w-3 h-3" />
                        {c.phone}
                      </a>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">{c.vehicle}</td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{c.communes.join(', ')}</td>
                    <td className="px-5 py-3.5 text-right font-mono font-tabular font-semibold">{count}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'ZONES' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                <th className="text-left px-5 py-3">Commune</th>
                <th className="text-left px-4 py-3">Secteur</th>
                <th className="text-right px-4 py-3">Tarif client (FCFA)</th>
                <th className="text-right px-4 py-3">Coût livreur (FCFA)</th>
                <th className="text-right px-4 py-3">Délai est.</th>
                <th className="text-right px-5 py-3">Marge course</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.deliveryZones.map((z) => (
                <tr key={z.id} className="hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">{z.commune}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">{z.zoneLabel}</td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      step={100}
                      defaultValue={z.customerFeeXof}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v !== z.customerFeeXof && v >= 0) handleZoneUpdate(z.id, v, z.courierCostXof);
                      }}
                      className="w-24 text-right rounded border border-slate-200 px-2 py-1 text-xs font-mono font-tabular"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <input
                      type="number"
                      step={100}
                      defaultValue={z.courierCostXof}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v !== z.courierCostXof && v >= 0) handleZoneUpdate(z.id, z.customerFeeXof, v);
                      }}
                      className="w-24 text-right rounded border border-slate-200 px-2 py-1 text-xs font-mono font-tabular"
                    />
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-tabular text-xs text-slate-600">
                    {z.estimatedDelayHours}h
                  </td>
                  <td className="px-5 py-3 text-right font-mono font-tabular text-xs font-semibold text-teal-700">
                    {formatXOF(z.customerFeeXof - z.courierCostXof)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nouveau livreur partenaire">
        <form onSubmit={handleCreateCourier} className="space-y-4">
          <label className="block text-xs font-medium text-slate-700">
            Nom complet *
            <input
              required
              type="text"
              value={courierForm.name}
              onChange={(e) => setCourierForm({ ...courierForm, name: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-700">
              Téléphone (+225) *
              <input
                required
                type="text"
                value={courierForm.phone}
                onChange={(e) => setCourierForm({ ...courierForm, phone: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Véhicule
              <select
                value={courierForm.vehicle}
                onChange={(e) => setCourierForm({ ...courierForm, vehicle: e.target.value as typeof courierForm.vehicle })}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="MOTO">Moto</option>
                <option value="VOITURE">Voiture</option>
                <option value="TRICYCLE">Tricycle</option>
              </select>
            </label>
          </div>
          <label className="block text-xs font-medium text-slate-700">
            Communes couvertes (séparées par virgule)
            <input
              type="text"
              value={courierForm.communes}
              onChange={(e) => setCourierForm({ ...courierForm, communes: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium">
              Annuler
            </button>
            <button type="submit" className="px-4 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800">
              Enregistrer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
