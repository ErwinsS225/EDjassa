import { useEffect, useState } from 'react';
import { RotateCcw, Copy, Check, Database, RefreshCw } from 'lucide-react';
import {
  ATTRIBUTION_MODE_LABELS,
  ROLE_LABELS,
  ROLE_PERMISSIONS,
  formatDateTime,
  type AttributionMode,
  type RoleCode,
} from '../../shared/types.ts';
import { api, type BootstrapPayload } from '../lib/api.ts';

export function SettingsView({
  data,
  onRefresh,
  notify,
}: {
  data: BootstrapPayload;
  onRefresh: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [settings, setSettings] = useState(data.settings);
  const [saving, setSaving] = useState(false);
  const [sbInfo, setSbInfo] = useState<{
    status: string;
    url: string | null;
    bridgeActive: boolean;
    message: string;
    tablesFound: number;
    tablesExpected: number;
  } | null>(null);
  const [sbLoading, setSbLoading] = useState(false);
  const [copiedSql, setCopiedSql] = useState<'001' | '002' | null>(null);

  const loadSbStatus = async () => {
    setSbLoading(true);
    try {
      const info = await api.supabaseStatus();
      setSbInfo(info);
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSbLoading(false);
    }
  };

  useEffect(() => {
    loadSbStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCopySql = async (file: '001' | '002') => {
    try {
      const { sql } = await api.supabaseSql(file);
      await navigator.clipboard.writeText(sql);
      setCopiedSql(file);
      notify(
        'success',
        file === '001'
          ? 'Migration 001 copiée. Exécutez-la en premier dans Supabase > SQL Editor.'
          : 'Migration 002 (RBAC + RLS strict) copiée. Exécutez-la après la migration 001.'
      );
      setTimeout(() => setCopiedSql(null), 2200);
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  const handleSyncSupabase = async (seedIfEmpty: boolean) => {
    setSbLoading(true);
    try {
      const res = await api.supabaseSync(seedIfEmpty);
      setSbInfo({ ...res, url: sbInfo?.url || null });
      notify(res.bridgeActive ? 'success' : 'error', res.message);
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSbLoading(false);
    }
  };

  const handleSave = async (patch: Record<string, unknown>) => {
    setSaving(true);
    try {
      const updated = (await api.updateSettings(patch)) as typeof settings;
      setSettings(updated);
      notify('success', 'Paramètres enregistrés.');
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDemo = async () => {
    try {
      await api.resetDemo();
      notify('success', 'Données de démonstration réinitialisées.');
      onRefresh();
    } catch (err) {
      notify('error', (err as Error).message);
    }
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Paramètres, rôles & journal d’audit</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configuration opérationnelle centralisée pour la Côte d’Ivoire (Africa/Abidjan · XOF · +225).
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDemo}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Réinitialiser les données démo
        </button>
      </div>

      {/* Intégration Supabase PostgreSQL */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Database className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Base de données Supabase PostgreSQL</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {sbInfo ? sbInfo.message : 'Vérification du schéma Supabase...'}
                {sbInfo?.url ? ` · ${sbInfo.url}` : ''}
              </p>
            </div>
          </div>
          <span
            className={`text-xs font-semibold whitespace-nowrap ${
              sbInfo?.bridgeActive ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {sbInfo?.bridgeActive
              ? `Synchronisé (${sbInfo.tablesFound}/${sbInfo.tablesExpected})`
              : sbInfo
                ? `En attente (${sbInfo.tablesFound}/${sbInfo.tablesExpected} tables)`
                : '...'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleCopySql('001')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            {copiedSql === '001' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSql === '001' ? '001 copiée' : 'Copier 001_babisource_schema.sql'}
          </button>
          <button
            type="button"
            onClick={() => handleCopySql('002')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-teal-700 bg-teal-50/40 text-xs font-medium text-teal-800 hover:bg-teal-50"
          >
            {copiedSql === '002' ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedSql === '002' ? '002 copiée' : 'Copier 002_auth_rbac_rls.sql'}
          </button>
          <button
            type="button"
            disabled={sbLoading}
            onClick={() => handleSyncSupabase(false)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${sbLoading ? 'animate-spin' : ''}`} />
            Vérifier la connexion
          </button>
          <button
            type="button"
            disabled={sbLoading || sbInfo?.status !== 'connected'}
            onClick={() => handleSyncSupabase(true)}
            className="px-3 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            Initialiser Supabase (données Abidjan)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Règles du moteur dropshipping */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900">Règles du moteur de dropshipping</h2>

          <label className="block text-xs font-medium text-slate-700">
            Mode d’attribution par défaut
            <select
              value={settings.defaultAttributionMode}
              onChange={(e) => handleSave({ defaultAttributionMode: e.target.value as AttributionMode })}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {Object.entries(ATTRIBUTION_MODE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Durée de validité par défaut d’une confirmation de stock (heures)
            <input
              type="number"
              min={1}
              max={168}
              value={settings.defaultStockValidityHours}
              onChange={(e) => setSettings({ ...settings, defaultStockValidityHours: Number(e.target.value) })}
              onBlur={() => handleSave({ defaultStockValidityHours: settings.defaultStockValidityHours })}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-mono"
            />
          </label>

          <label className="block text-xs font-medium text-slate-700">
            Règle frais de livraison multi-fournisseurs
            <select
              value={settings.multiSupplierShippingRule}
              onChange={(e) => handleSave({ multiSupplierShippingRule: e.target.value })}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="PER_SUBORDER">Par sous-commande / colis (réaliste au lancement)</option>
              <option value="GROUPED_FLAT">Forfait unique regroupé</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
            <input
              type="checkbox"
              checked={settings.requireHumanValidationBeforeDispatch}
              onChange={(e) => handleSave({ requireHumanValidationBeforeDispatch: e.target.checked })}
            />
            Exiger validation humaine avant toute transmission fournisseur
          </label>
          {saving && <p className="text-xs text-slate-500">Enregistrement...</p>}
        </div>

        {/* Sélecteur de rôle pour tester les permissions RBAC */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Contrôle d’accès par rôle (RBAC)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Session vérifiée : <strong>{data.currentUser?.email || '—'}</strong> ({data.currentUser?.authSource === 'supabase' ? 'Supabase Auth' : 'Admin local scrypt'}). Seul un vrai Super Admin peut simuler un rôle inférieur pour tester les refus HTTP 403.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(Object.keys(ROLE_LABELS) as RoleCode[]).map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => handleSave({ activeDemoRole: role })}
                className={`p-3 rounded-md border text-left transition-colors ${
                  settings.activeDemoRole === role
                    ? 'border-teal-700 bg-teal-50/70'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900">{ROLE_LABELS[role]}</p>
                <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                  {ROLE_PERMISSIONS[role].join(', ')}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Note feuille de route progressive */}
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-sm font-semibold text-slate-900">Feuille de route progressive</h2>
        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
          Conformément à votre priorité, le périmètre livré couvre le <strong>back-office opérationnel et le moteur de dropshipping</strong> (fournisseurs sans compte, catalogue centralisé multi-offres, confirmation/attribution atomique, logistique Abidjan et comptabilité FCFA). La boutique publique complète (Phase 7) et les portails partenaires optionnels (Phase 8) s’y connecteront sans refonte.
        </p>
      </div>

      {/* Journal d'audit */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">Journal d’audit immuable ({data.auditLogs.length})</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500 font-medium">
                <th className="text-left px-5 py-2.5">Date</th>
                <th className="text-left px-4 py-2.5">Action</th>
                <th className="text-left px-4 py-2.5">Détail</th>
                <th className="text-left px-4 py-2.5">Acteur / Rôle</th>
                <th className="text-left px-5 py-2.5">Transition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.auditLogs.slice(0, 25).map((log) => (
                <tr key={log.id} className="hover:bg-slate-50">
                  <td className="px-5 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-slate-700">{log.summary}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                    {log.actor} · {log.role}
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {log.beforeValue || '—'} → {log.afterValue || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
