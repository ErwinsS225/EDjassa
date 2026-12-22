import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, CheckCircle2, Loader2, Lock, Trash2 } from 'lucide-react';
import {
  StorefrontApiError,
  storefrontApi,
  validateIvoryCoastPhone,
  type NotificationPrefs,
  type StorefrontCustomer,
  type StorefrontZone,
} from '../../lib/storefrontApi.ts';
import { CustomerAvatar } from './CustomerAvatar.tsx';

function resizeImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      reject(new Error('Format non supporté. Utilisez une image JPEG, PNG ou WebP.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire le fichier image.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide ou corrompue.'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Traitement image indisponible.'));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function CustomerSettingsPanel({
  customer,
  zones,
  onCustomerUpdated,
  onNotify,
}: {
  customer: StorefrontCustomer;
  zones: StorefrontZone[];
  onCustomerUpdated: (updated: StorefrontCustomer) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [fullName, setFullName] = useState(customer.fullName);
  const [phone, setPhone] = useState(customer.phone);
  const [commune, setCommune] = useState(customer.commune || zones[0]?.commune || 'Cocody');
  const [defaultAddressLandmark, setDefaultAddressLandmark] = useState(
    customer.defaultAddressLandmark || ''
  );
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    orderUpdates: customer.notificationPrefs?.orderUpdates ?? true,
    arrivals: customer.notificationPrefs?.arrivals ?? true,
    whatsappAlerts: customer.notificationPrefs?.whatsappAlerts ?? true,
  });

  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [profileSaved, setProfileSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const handleAvatarSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadingAvatar(true);
    try {
      const dataUrl = await resizeImageToAvatarDataUrl(file);
      const res = await storefrontApi.updateProfile({ avatarDataUrl: dataUrl });
      onCustomerUpdated(res.customer);
      onNotify('success', 'Photo de profil mise à jour.');
    } catch (err) {
      onNotify('error', (err as Error).message || 'Impossible de mettre à jour la photo.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      const res = await storefrontApi.updateProfile({ avatarDataUrl: null });
      onCustomerUpdated(res.customer);
      onNotify('success', 'Avatar supprimé.');
    } catch (err) {
      onNotify('error', (err as Error).message || 'Suppression impossible.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setProfileErrors({});
    setProfileSaved(false);

    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = 'Nom complet requis (2 caractères minimum).';
    const phoneCheck = validateIvoryCoastPhone(phone);
    if (!phoneCheck.valid) {
      errs.phone = 'Numéro ivoirien à 10 chiffres attendu (ex : 07 01 02 03 04).';
    }
    if (Object.keys(errs).length > 0) {
      setProfileErrors(errs);
      return;
    }

    setSavingProfile(true);
    try {
      const res = await storefrontApi.updateProfile({
        fullName: fullName.trim(),
        phone: phoneCheck.normalized || phone.trim(),
        commune,
        defaultAddressLandmark: defaultAddressLandmark.trim(),
        notificationPrefs: prefs,
      });
      onCustomerUpdated(res.customer);
      setPhone(res.customer.phone);
      setProfileSaved(true);
      onNotify('success', 'Paramètres du compte enregistrés.');
    } catch (err) {
      if (err instanceof StorefrontApiError) {
        setProfileErrors(err.fieldErrors);
        onNotify('error', err.message);
      } else {
        onNotify('error', (err as Error).message || 'Enregistrement impossible.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSaved(false);

    if (!currentPassword) {
      setPasswordError('Saisissez votre mot de passe actuel.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Les nouveaux mots de passe ne correspondent pas.');
      return;
    }

    setSavingPassword(true);
    try {
      const res = await storefrontApi.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
      onNotify('success', res.message);
    } catch (err) {
      setPasswordError((err as Error).message || 'Impossible de modifier le mot de passe.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bloc Avatar */}
      <section className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <CustomerAvatar
            fullName={customer.fullName}
            avatarDataUrl={customer.avatarDataUrl}
            size="lg"
          />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Photo de profil</h2>
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              JPEG, PNG ou WebP · Redimensionnée automatiquement (256 × 256 px).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAvatarSelected}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploadingAvatar}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium text-slate-900 dark:text-neutral-100 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-50"
          >
            {uploadingAvatar ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
            {customer.avatarDataUrl ? 'Changer' : 'Importer'}
          </button>
          {customer.avatarDataUrl && (
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={handleRemoveAvatar}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-200 dark:border-neutral-700 text-xs text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Retirer
            </button>
          )}
        </div>
      </section>

      {/* Formulaire Profil & Adresse & Préférences */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-6 space-y-6"
      >
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-neutral-100 border-b border-slate-100 dark:border-neutral-800 pb-3">
            Coordonnées & livraison par défaut
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
              Nom complet
              <input
                type="text"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setProfileSaved(false);
                }}
                className={`mt-1 w-full rounded-md border px-3 py-2 text-sm text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 ${
                  profileErrors.fullName ? 'border-red-500' : 'border-slate-300 dark:border-neutral-700'
                }`}
              />
              {profileErrors.fullName && (
                <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">{profileErrors.fullName}</span>
              )}
            </label>

            <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
              Téléphone (+225)
              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setProfileSaved(false);
                }}
                className={`mt-1 w-full rounded-md border px-3 py-2 text-sm font-mono text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 ${
                  profileErrors.phone ? 'border-red-500' : 'border-slate-300 dark:border-neutral-700'
                }`}
              />
              {profileErrors.phone && (
                <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">{profileErrors.phone}</span>
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
              Adresse e-mail
              <input
                type="email"
                value={customer.email}
                disabled
                className="mt-1 w-full rounded-md border border-slate-200 dark:border-neutral-800 bg-slate-50 dark:bg-neutral-950/60 px-3 py-2 text-sm text-slate-500 dark:text-neutral-500 cursor-not-allowed"
              />
            </label>

            <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
              Commune par défaut (Abidjan)
              <select
                value={commune}
                onChange={(e) => {
                  setCommune(e.target.value);
                  setProfileSaved(false);
                }}
                className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm text-slate-900 dark:text-neutral-100"
              >
                {zones.map((z) => (
                  <option key={z.id} value={z.commune}>
                    {z.commune}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
            Quartier & repère par défaut
            <input
              type="text"
              value={defaultAddressLandmark}
              onChange={(e) => {
                setDefaultAddressLandmark(e.target.value);
                setProfileSaved(false);
              }}
              placeholder="Ex : Angré 8e tranche, face à la pharmacie des Perles"
              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500"
            />
          </label>
        </div>

        {/* Préférences de notifications */}
        <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-neutral-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Préférences de notifications</h2>
          <label className="flex items-start gap-3 text-xs text-slate-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.orderUpdates}
              onChange={(e) => {
                setPrefs((p) => ({ ...p, orderUpdates: e.target.checked }));
                setProfileSaved(false);
              }}
              className="mt-0.5 w-4 h-4 accent-slate-900 dark:accent-teal-500 rounded"
            />
            <span>
              <strong className="text-slate-900 dark:text-neutral-100 block">Suivi des commandes</strong>
              Alertes à chaque changement de statut (vérification stock, expédition, livraison).
            </span>
          </label>
          <label className="flex items-start gap-3 text-xs text-slate-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.whatsappAlerts}
              onChange={(e) => {
                setPrefs((p) => ({ ...p, whatsappAlerts: e.target.checked }));
                setProfileSaved(false);
              }}
              className="mt-0.5 w-4 h-4 accent-slate-900 dark:accent-teal-500 rounded"
            />
            <span>
              <strong className="text-slate-900 dark:text-neutral-100 block">Alertes WhatsApp / Appel (+225)</strong>
              Autoriser le livreur et le support à vous contacter pour confirmer votre créneau.
            </span>
          </label>
          <label className="flex items-start gap-3 text-xs text-slate-700 dark:text-neutral-300 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.arrivals}
              onChange={(e) => {
                setPrefs((p) => ({ ...p, arrivals: e.target.checked }));
                setProfileSaved(false);
              }}
              className="mt-0.5 w-4 h-4 accent-slate-900 dark:accent-teal-500 rounded"
            />
            <span>
              <strong className="text-slate-900 dark:text-neutral-100 block">Nouveaux arrivages</strong>
              Recevoir les notifications sur les nouveautés publiées et retours en stock.
            </span>
          </label>
        </div>

        <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-neutral-800">
          {profileSaved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              Modifications enregistrées
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={savingProfile}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50"
          >
            {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Enregistrer les paramètres
          </button>
        </div>
      </form>

      {/* Sécurité / Changement mot de passe */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-6 space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-neutral-800 pb-3">
          <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Sécurité & mot de passe</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
            Mot de passe actuel
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => {
                setCurrentPassword(e.target.value);
                setPasswordError(null);
              }}
              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm text-slate-900 dark:text-neutral-100"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
            Nouveau mot de passe
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => {
                setNewPassword(e.target.value);
                setPasswordError(null);
              }}
              placeholder="8 caractères min."
              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500"
            />
          </label>
          <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
            Confirmer
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setPasswordError(null);
              }}
              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm text-slate-900 dark:text-neutral-100"
            />
          </label>
        </div>

        {passwordError && <p className="text-xs text-red-700 dark:text-red-400">{passwordError}</p>}
        {passwordSaved && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            Mot de passe mis à jour.
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPassword}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium text-slate-900 dark:text-neutral-100 hover:bg-slate-50 dark:hover:bg-neutral-800 disabled:opacity-50"
          >
            {savingPassword && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Modifier le mot de passe
          </button>
        </div>
      </form>
    </div>
  );
}
