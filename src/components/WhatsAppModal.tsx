import { useEffect, useState } from 'react';
import { Copy, Check, ExternalLink, Phone, MessageSquare } from 'lucide-react';
import { Modal } from './ModalDrawer.tsx';
import { api } from '../lib/api.ts';

export function WhatsAppModal({
  open,
  onClose,
  supplierId,
  supplierName,
  subOrderId,
  initialTemplate = 'ORDER_CONFIRM',
  onLogged,
  notify,
}: {
  open: boolean;
  onClose: () => void;
  supplierId: string | null;
  supplierName: string;
  subOrderId?: string | null;
  initialTemplate?: 'ORDER_CONFIRM' | 'STOCK_CHECK' | 'PICKUP_READY' | 'SETTLEMENT_NOTICE';
  onLogged: () => void;
  notify: (type: 'success' | 'error', text: string) => void;
}) {
  const [templateType, setTemplateType] = useState(initialTemplate);
  const [message, setMessage] = useState('');
  const [waUrl, setWaUrl] = useState('');
  const [phone, setPhone] = useState('');
  const [copied, setCopied] = useState(false);
  const [channel, setChannel] = useState<'WHATSAPP' | 'PHONE' | 'SMS'>('WHATSAPP');
  const [supplierReply, setSupplierReply] = useState('');
  const [replyCode, setReplyCode] = useState<'AVAILABLE' | 'LOW_STOCK' | 'UNAVAILABLE' | 'NO_ANSWER' | ''>('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !supplierId) return;
    setLoading(true);
    api
      .previewWhatsApp({ supplierId, subOrderId: subOrderId || null, templateType })
      .then((res) => {
        setMessage(res.message);
        setWaUrl(res.waUrl);
        setPhone(res.phone);
      })
      .catch((err) => notify('error', err.message))
      .finally(() => setLoading(false));
  }, [open, supplierId, subOrderId, templateType, notify]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('error', 'Impossible de copier le message automatiquement.');
    }
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId) return;
    setSaving(true);
    try {
      await api.logCommunication({
        supplierId,
        subOrderId: subOrderId || null,
        channel,
        templateType,
        message,
        supplierReply: supplierReply.trim() || null,
        replyCode: replyCode || null,
      });
      notify('success', 'Échange enregistré dans le journal fournisseur.');
      setSupplierReply('');
      setReplyCode('');
      onLogged();
      onClose();
    } catch (err) {
      notify('error', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Communication assistée — ${supplierName}`}
      subtitle="Message préformaté pour commerçant traditionnel (aucune automatisation non autorisée)."
      maxWidth="max-w-xl"
    >
      <form onSubmit={handleSaveLog} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-700">
            Modèle de message
            <select
              value={templateType}
              onChange={(e) => setTemplateType(e.target.value as typeof templateType)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="ORDER_CONFIRM">Confirmation de commande</option>
              <option value="STOCK_CHECK">Vérification rapide de stock</option>
              <option value="PICKUP_READY">Notification passage livreur</option>
              <option value="SETTLEMENT_NOTICE">Avis de règlement effectué</option>
            </select>
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Canal utilisé
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value as typeof channel)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="WHATSAPP">WhatsApp assisté</option>
              <option value="PHONE">Appel téléphonique</option>
              <option value="SMS">SMS</option>
            </select>
          </label>
        </div>

        <label className="block text-xs font-medium text-slate-700">
          Texte prêt à transmettre
          <textarea
            rows={7}
            value={loading ? 'Préparation du message...' : message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-900 font-mono leading-relaxed"
          />
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copié' : 'Copier le message'}
          </button>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Ouvrir dans WhatsApp
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {phone && (
            <a
              href={`tel:${phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Phone className="w-3.5 h-3.5" />
              Appeler {phone}
            </a>
          )}
        </div>

        <div className="pt-3 border-t border-slate-200 space-y-3">
          <p className="text-xs font-semibold text-slate-800">Consigner la réponse du commerçant (optionnel)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block text-xs font-medium text-slate-700">
              Code réponse
              <select
                value={replyCode}
                onChange={(e) => setReplyCode(e.target.value as typeof replyCode)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">Aucune réponse pour l’instant</option>
                <option value="AVAILABLE">1 — Disponible</option>
                <option value="LOW_STOCK">2 — Stock insuffisant</option>
                <option value="UNAVAILABLE">3 — Indisponible / Rupture</option>
                <option value="NO_ANSWER">Injoignable</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-slate-700">
              Détail saisi par l’opérateur
              <input
                type="text"
                value={supplierReply}
                onChange={(e) => setSupplierReply(e.target.value)}
                placeholder="Ex: Confirmé, prêt vers 15h"
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-md border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Fermer
          </button>
          <button
            type="submit"
            disabled={saving || loading}
            className="px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            {saving ? 'Enregistrement...' : 'Journaliser l’échange'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
