import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { formatXOF } from '../../../shared/types.ts';
import {
  StorefrontApiError,
  setCustomerToken,
  storefrontApi,
  validateIvoryCoastPhone,
  type StorefrontCustomer,
  type StorefrontZone,
} from '../../lib/storefrontApi.ts';

export function CustomerAuthView({
  mode,
  zones,
  pendingCartCount,
  pendingCartTotalXof,
  fromCheckoutGuard,
  onSwitchMode,
  onAuthenticated,
  onBack,
}: {
  mode: 'login' | 'register';
  zones: StorefrontZone[];
  pendingCartCount: number;
  pendingCartTotalXof: number;
  fromCheckoutGuard: boolean;
  onSwitchMode: (mode: 'login' | 'register') => void;
  onAuthenticated: (customer: StorefrontCustomer) => void;
  onBack: () => void;
}) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+225 ');
  const [commune, setCommune] = useState(zones[0]?.commune || 'Cocody');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: string) => {
    setFormError(null);
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    if (mode === 'register') {
      const errs: Record<string, string> = {};
      if (fullName.trim().length < 2) errs.fullName = 'Saisissez votre nom complet.';
      if (!email.trim().includes('@')) errs.email = 'Adresse e-mail invalide.';
      if (!validateIvoryCoastPhone(phone).valid) {
        errs.phone = 'Numéro ivoirien à 10 chiffres attendu (ex : 07 01 02 03 04).';
      }
      if (password.length < 8) errs.password = '8 caractères minimum requis.';
      if (password !== passwordConfirm) {
        errs.passwordConfirm = 'Les mots de passe ne correspondent pas.';
      }
      if (Object.keys(errs).length > 0) {
        setFieldErrors(errs);
        setFormError('Veuillez corriger les champs indiqués.');
        return;
      }

      setSubmitting(true);
      try {
        const res = await storefrontApi.registerCustomer({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: validateIvoryCoastPhone(phone).normalized || phone.trim(),
          commune,
          password,
          passwordConfirm,
        });
        setCustomerToken(res.token);
        onAuthenticated(res.customer);
      } catch (err) {
        if (err instanceof StorefrontApiError) {
          setFieldErrors(err.fieldErrors);
          setFormError(err.message);
        } else {
          setFormError((err as Error).message || 'Inscription impossible.');
        }
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (!email.trim().includes('@') || !password) {
      setFormError('Renseignez votre adresse e-mail et votre mot de passe.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await storefrontApi.loginCustomer({
        email: email.trim(),
        password,
      });
      setCustomerToken(res.token);
      onAuthenticated(res.customer);
    } catch (err) {
      setFormError((err as Error).message || 'Connexion impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Retour à la boutique
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Panneau contextuel (avantages & garde-fou panier) */}
        <div className="lg:col-span-5 bg-slate-900 dark:bg-neutral-900 dark:border dark:border-neutral-800 text-white rounded-xl p-8 space-y-6">
          {fromCheckoutGuard && pendingCartCount > 0 ? (
            <div className="space-y-3 pb-5 border-b border-white/15">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-teal-400">
                <ShoppingBag className="w-4 h-4" />
                <span>Votre panier est conservé</span>
              </div>
              <p className="text-lg font-semibold leading-snug">
                {pendingCartCount} article{pendingCartCount > 1 ? 's' : ''} en attente de validation
              </p>
              <p className="text-xs text-neutral-300 leading-relaxed">
                Montant estimé hors livraison :{' '}
                <strong className="font-mono font-tabular text-white">
                  {formatXOF(pendingCartTotalXof)}
                </strong>
                . Connectez-vous ou créez votre compte client pour finaliser votre livraison à domicile.
              </p>
            </div>
          ) : (
            <div className="space-y-2 pb-5 border-b border-white/15">
              <p className="text-xs font-medium text-teal-400">Espace client BabiSource</p>
              <h2 className="text-xl font-semibold leading-snug">
                Un seul compte pour suivre chaque commande
              </h2>
            </div>
          )}

          <ul className="space-y-4 text-xs text-neutral-300">
            <li className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white block">Validation sécurisée</strong>
                Vos coordonnées sont vérifiées pour confirmer la disponibilité et protéger vos livraisons en espèces.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Truck className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white block">Historique & suivi centralisé</strong>
                Retrouvez l’état de tous vos colis et vos codes de remise à 4 chiffres au même endroit.
              </span>
            </li>
            <li className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
              <span>
                <strong className="text-white block">Commande plus rapide</strong>
                Votre nom, numéro +225 et commune d’Abidjan sont pré-remplis lors de vos prochains achats.
              </span>
            </li>
          </ul>
        </div>

        {/* Formulaire Connexion / Inscription */}
        <div className="lg:col-span-7 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-neutral-800 rounded-lg w-fit">
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setFieldErrors({});
                onSwitchMode('register');
              }}
              className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white dark:bg-neutral-950 text-slate-900 dark:text-neutral-100 shadow-xs'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
              }`}
            >
              Créer un compte
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setFieldErrors({});
                onSwitchMode('login');
              }}
              className={`px-4 py-2 rounded-md text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white dark:bg-neutral-950 text-slate-900 dark:text-neutral-100 shadow-xs'
                  : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
              }`}
            >
              Se connecter
            </button>
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-neutral-100 tracking-tight">
              {mode === 'register' ? 'Inscription client' : 'Connexion client'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-neutral-400 mt-1">
              {mode === 'register'
                ? 'Quelques secondes suffisent pour activer votre compte et valider vos commandes.'
                : 'Accédez à votre espace pour finaliser votre panier ou suivre vos livraisons.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                  Nom complet *
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      clearError('fullName');
                    }}
                    placeholder="Ex : Kouadio Konan"
                    className={`mt-1 w-full rounded-md border px-3 py-2.5 text-sm text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 placeholder:text-slate-400 dark:placeholder:text-neutral-500 ${
                      fieldErrors.fullName ? 'border-red-500 bg-red-50/40 dark:bg-red-950/30' : 'border-slate-300 dark:border-neutral-700'
                    }`}
                  />
                  {fieldErrors.fullName && (
                    <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">{fieldErrors.fullName}</span>
                  )}
                </label>

                <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                  Téléphone (+225) *
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      clearError('phone');
                    }}
                    placeholder="+225 07 01 02 03 04"
                    className={`mt-1 w-full rounded-md border px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 placeholder:text-slate-400 dark:placeholder:text-neutral-500 ${
                      fieldErrors.phone ? 'border-red-500 bg-red-50/40 dark:bg-red-950/30' : 'border-slate-300 dark:border-neutral-700'
                    }`}
                  />
                  {fieldErrors.phone && (
                    <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">{fieldErrors.phone}</span>
                  )}
                </label>
              </div>
            )}

            <div className={`grid grid-cols-1 ${mode === 'register' ? 'sm:grid-cols-2' : ''} gap-4`}>
              <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                Adresse e-mail *
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearError('email');
                  }}
                  placeholder="vous@exemple.com"
                  className={`mt-1 w-full rounded-md border px-3 py-2.5 text-sm text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 placeholder:text-slate-400 dark:placeholder:text-neutral-500 ${
                    fieldErrors.email ? 'border-red-500 bg-red-50/40 dark:bg-red-950/30' : 'border-slate-300 dark:border-neutral-700'
                  }`}
                />
                {fieldErrors.email && (
                  <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">{fieldErrors.email}</span>
                )}
              </label>

              {mode === 'register' && (
                <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                  Commune habituelle (Abidjan)
                  <select
                    value={commune}
                    onChange={(e) => setCommune(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2.5 text-sm text-slate-900 dark:text-neutral-100"
                  >
                    {zones.map((z) => (
                      <option key={z.id} value={z.commune}>
                        {z.commune}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className={`grid grid-cols-1 ${mode === 'register' ? 'sm:grid-cols-2' : ''} gap-4`}>
              <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                Mot de passe *
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearError('password');
                    }}
                    placeholder={mode === 'register' ? '8 caractères minimum' : 'Votre mot de passe'}
                    className={`w-full rounded-md border px-3 py-2.5 pr-10 text-sm text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 placeholder:text-slate-400 dark:placeholder:text-neutral-500 ${
                      fieldErrors.password ? 'border-red-500 bg-red-50/40 dark:bg-red-950/30' : 'border-slate-300 dark:border-neutral-700'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-neutral-500 hover:text-slate-700 dark:hover:text-neutral-200"
                    aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">{fieldErrors.password}</span>
                )}
              </label>

              {mode === 'register' && (
                <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                  Confirmer le mot de passe *
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={passwordConfirm}
                    onChange={(e) => {
                      setPasswordConfirm(e.target.value);
                      clearError('passwordConfirm');
                    }}
                    placeholder="Répétez le mot de passe"
                    className={`mt-1 w-full rounded-md border px-3 py-2.5 text-sm text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 placeholder:text-slate-400 dark:placeholder:text-neutral-500 ${
                      fieldErrors.passwordConfirm ? 'border-red-500 bg-red-50/40 dark:bg-red-950/30' : 'border-slate-300 dark:border-neutral-700'
                    }`}
                  />
                  {fieldErrors.passwordConfirm && (
                    <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">
                      {fieldErrors.passwordConfirm}
                    </span>
                  )}
                </label>
              )}
            </div>

            {formError && (
              <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300">
                {formError}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-sm font-medium hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 transition-colors"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {mode === 'register'
                ? fromCheckoutGuard
                  ? 'Créer mon compte et valider ma commande'
                  : 'Créer mon compte'
                : fromCheckoutGuard
                  ? 'Me connecter et continuer la commande'
                  : 'Me connecter'}
            </button>

            <p className="text-center text-xs text-slate-500 dark:text-neutral-400 pt-1">
              {mode === 'register' ? (
                <>
                  Vous avez déjà un compte ?{' '}
                  <button
                    type="button"
                    onClick={() => onSwitchMode('login')}
                    className="font-semibold text-teal-800 dark:text-teal-400 hover:underline"
                  >
                    Connectez-vous
                  </button>
                </>
              ) : (
                <>
                  Nouveau sur BabiSource ?{' '}
                  <button
                    type="button"
                    onClick={() => onSwitchMode('register')}
                    className="font-semibold text-teal-800 dark:text-teal-400 hover:underline"
                  >
                    Créer un compte gratuitement
                  </button>
                </>
              )}
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}
