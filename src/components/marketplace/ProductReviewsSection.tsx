import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, Star, Trash2 } from 'lucide-react';
import { formatDateTime } from '../../../shared/types.ts';
import {
  StorefrontApiError,
  storefrontApi,
  type ProductReviewsPayload,
} from '../../lib/storefrontApi.ts';

const RATING_LABELS: Record<number, string> = {
  1: 'Décevant',
  2: 'Passable',
  3: 'Correct',
  4: 'Très bien',
  5: 'Excellent',
};

function StarDisplay({ rating, size = 'sm' }: { rating: number; size?: 'sm' | 'md' }) {
  const iconClass = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';
  return (
    <span className="inline-flex items-center gap-0.5 shrink-0" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((value) => {
        const filled = value <= Math.round(rating);
        return (
          <Star
            key={value}
            className={`${iconClass} ${
              filled
                ? 'fill-amber-400 text-amber-400'
                : 'text-slate-300 dark:text-neutral-600'
            }`}
          />
        );
      })}
    </span>
  );
}

export function ProductReviewsSection({
  productId,
  productName,
  isAuthenticated,
  onRequireAuth,
  onSummaryChange,
  onNotify,
}: {
  productId: string;
  productName: string;
  isAuthenticated: boolean;
  onRequireAuth: (mode: 'login' | 'register') => void;
  onSummaryChange: (averageRating: number | null, reviewCount: number) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}) {
  const [data, setData] = useState<ProductReviewsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starFilter, setStarFilter] = useState<number | null>(null);

  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setStarFilter(null);
    setConfirmDelete(false);
    setFieldErrors({});
    setFormError(null);

    storefrontApi
      .getProductReviews(productId)
      .then((res) => {
        if (!active) return;
        setData(res);
        onSummaryChange(res.averageRating, res.reviewCount);
        if (res.myReview) {
          setRating(res.myReview.rating);
          setTitle(res.myReview.title);
          setComment(res.myReview.comment);
        } else {
          setRating(0);
          setTitle('');
          setComment('');
        }
      })
      .catch((err) => {
        if (active) setError((err as Error).message || 'Impossible de charger les avis clients.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, isAuthenticated]);

  const filteredReviews = useMemo(() => {
    const list = data?.reviews || [];
    if (!starFilter) return list;
    return list.filter((r) => r.rating === starFilter);
  }, [data, starFilter]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const errs: Record<string, string> = {};
    if (rating < 1 || rating > 5) errs.rating = 'Veuillez attribuer une note de 1 à 5 étoiles.';
    if (comment.trim().length < 10) {
      errs.comment = 'Votre avis doit contenir au moins 10 caractères.';
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setFormError('Veuillez compléter votre note et votre commentaire.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await storefrontApi.submitProductReview(productId, {
        rating,
        title: title.trim(),
        comment: comment.trim(),
      });
      setData(res);
      onSummaryChange(res.averageRating, res.reviewCount);
      setConfirmDelete(false);
      onNotify(
        'success',
        res.updated ? 'Votre avis a bien été mis à jour.' : 'Merci ! Votre avis est publié.'
      );
    } catch (err) {
      if (err instanceof StorefrontApiError) {
        if (err.status === 401) {
          onRequireAuth('login');
          return;
        }
        setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError((err as Error).message || 'Publication impossible pour le moment.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setFormError(null);
    try {
      const res = await storefrontApi.deleteMyProductReview(productId);
      setData(res);
      onSummaryChange(res.averageRating, res.reviewCount);
      setRating(0);
      setTitle('');
      setComment('');
      setConfirmDelete(false);
      onNotify('success', 'Votre avis a été supprimé.');
    } catch (err) {
      setFormError((err as Error).message || 'Suppression impossible.');
    } finally {
      setDeleting(false);
    }
  };

  const activeStar = hoverRating || rating;
  const totalCount = data?.reviewCount || 0;
  const avgDisplay =
    data?.averageRating != null ? data.averageRating.toFixed(1).replace('.', ',') : null;

  return (
    <section
      id="avis-clients"
      className="space-y-8 pt-10 border-t border-slate-200 dark:border-neutral-800 scroll-mt-24"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-neutral-100 tracking-tight">
            Avis et notes clients
          </h2>
          <p className="text-sm text-slate-500 dark:text-neutral-400 mt-1">
            Retours d’expérience partagés sur {productName}.
          </p>
        </div>
        {totalCount > 0 && avgDisplay && (
          <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-neutral-300">
            <StarDisplay rating={data!.averageRating!} size="md" />
            <span className="font-mono font-tabular font-semibold text-slate-900 dark:text-neutral-100">
              {avgDisplay}/5
            </span>
            <span className="text-slate-400 dark:text-neutral-500">·</span>
            <span className="text-slate-500 dark:text-neutral-400 font-tabular">
              {totalCount} avis
            </span>
          </div>
        )}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-10 text-center text-xs text-slate-500 dark:text-neutral-400 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
          Chargement des avis...
        </div>
      ) : error ? (
        <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Colonne gauche : Synthèse & répartition */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-6 space-y-5">
              {totalCount > 0 && avgDisplay ? (
                <>
                  <div className="flex items-center gap-4">
                    <div className="font-mono font-tabular text-4xl font-bold text-slate-900 dark:text-neutral-100 leading-none">
                      {avgDisplay}
                    </div>
                    <div className="space-y-1">
                      <StarDisplay rating={data!.averageRating!} size="md" />
                      <p className="text-xs text-slate-500 dark:text-neutral-400 font-tabular">
                        Basé sur {totalCount} avis client{totalCount > 1 ? 's' : ''}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-neutral-800">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = data?.distribution[star as 1 | 2 | 3 | 4 | 5] || 0;
                      const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                      const isActive = starFilter === star;
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setStarFilter(isActive ? null : star)}
                          className={`w-full flex items-center gap-2.5 text-xs rounded px-1.5 py-1 transition-colors ${
                            isActive
                              ? 'bg-slate-100 dark:bg-neutral-800 text-slate-900 dark:text-neutral-100 font-semibold'
                              : 'text-slate-600 dark:text-neutral-400 hover:bg-slate-50 dark:hover:bg-neutral-800/60'
                          }`}
                          aria-pressed={isActive}
                        >
                          <span className="font-mono w-7 text-left shrink-0">{star} ★</span>
                          <span className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-neutral-800 overflow-hidden">
                            <span
                              className="block h-full bg-amber-400 rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </span>
                          <span className="font-mono font-tabular w-6 text-right shrink-0 text-slate-500 dark:text-neutral-400">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {starFilter !== null && (
                    <button
                      type="button"
                      onClick={() => setStarFilter(null)}
                      className="text-xs font-medium text-teal-800 dark:text-teal-400 hover:underline"
                    >
                      Afficher tous les avis
                    </button>
                  )}
                </>
              ) : (
                <div className="space-y-2 text-sm">
                  <p className="font-semibold text-slate-900 dark:text-neutral-100">
                    Pas encore d’avis
                  </p>
                  <p className="text-xs text-slate-500 dark:text-neutral-400 leading-relaxed">
                    Soyez le premier client à partager votre retour sur la qualité et la livraison de cet article.
                  </p>
                </div>
              )}
            </div>

            {/* Formulaire d'avis (ou invitation connexion) */}
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-6 space-y-4">
              {isAuthenticated ? (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">
                      {data?.myReview ? 'Modifier votre avis' : 'Laisser un avis'}
                    </h3>
                    {data?.myReview && !confirmDelete && (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-neutral-400 hover:text-red-700 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Supprimer
                      </button>
                    )}
                  </div>

                  {confirmDelete && (
                    <div className="p-3 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 space-y-2 text-xs">
                      <p className="text-red-800 dark:text-red-300 font-medium">
                        Supprimer définitivement votre avis ?
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-2.5 py-1 rounded border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-slate-700 dark:text-neutral-200"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={handleDelete}
                          className="px-2.5 py-1 rounded bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-50"
                        >
                          {deleting ? 'Suppression...' : 'Confirmer'}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                      Votre note *
                    </span>
                    <div className="flex items-center gap-1" role="radiogroup" aria-label="Note sur 5 étoiles">
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={rating === value}
                          aria-label={`${value} étoile${value > 1 ? 's' : ''} — ${RATING_LABELS[value]}`}
                          onMouseEnter={() => setHoverRating(value)}
                          onMouseLeave={() => setHoverRating(0)}
                          onClick={() => {
                            setRating(value);
                            setFieldErrors((p) => {
                              const next = { ...p };
                              delete next.rating;
                              return next;
                            });
                            setFormError(null);
                          }}
                          className="p-1 rounded hover:bg-slate-100 dark:hover:bg-neutral-800 transition-colors"
                        >
                          <Star
                            className={`w-6 h-6 transition-colors ${
                              value <= activeStar
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-neutral-600'
                            }`}
                          />
                        </button>
                      ))}
                      {activeStar > 0 && (
                        <span className="ml-2 text-xs text-slate-600 dark:text-neutral-400">
                          {RATING_LABELS[activeStar]}
                        </span>
                      )}
                    </div>
                    {fieldErrors.rating && (
                      <p className="text-[11px] text-red-700 dark:text-red-400">{fieldErrors.rating}</p>
                    )}
                  </div>

                  <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                    Titre court (optionnel)
                    <input
                      type="text"
                      maxLength={80}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex : Conforme et livré rapidement"
                      className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-3 py-2 text-sm text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500"
                    />
                  </label>

                  <label className="block text-xs font-medium text-slate-700 dark:text-neutral-300">
                    <span className="flex items-center justify-between">
                      <span>Votre commentaire *</span>
                      <span className="font-mono text-[11px] text-slate-400 dark:text-neutral-500 font-tabular">
                        {comment.length}/800
                      </span>
                    </span>
                    <textarea
                      rows={4}
                      maxLength={800}
                      value={comment}
                      onChange={(e) => {
                        setComment(e.target.value);
                        setFieldErrors((p) => {
                          const next = { ...p };
                          delete next.comment;
                          return next;
                        });
                        setFormError(null);
                      }}
                      placeholder="Décrivez la qualité du produit, la finition et votre expérience de livraison..."
                      className={`mt-1 w-full rounded-md border px-3 py-2 text-sm text-slate-900 dark:text-neutral-100 bg-white dark:bg-neutral-950 placeholder:text-slate-400 dark:placeholder:text-neutral-500 ${
                        fieldErrors.comment
                          ? 'border-red-500 dark:border-red-500'
                          : 'border-slate-300 dark:border-neutral-700'
                      }`}
                    />
                    {fieldErrors.comment && (
                      <span className="block text-[11px] text-red-700 dark:text-red-400 mt-1">
                        {fieldErrors.comment}
                      </span>
                    )}
                  </label>

                  {formError && (
                    <p className="text-xs text-red-700 dark:text-red-400">{formError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-500 disabled:opacity-50 transition-colors"
                  >
                    {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {data?.myReview ? 'Mettre à jour mon avis' : 'Publier mon avis'}
                  </button>
                </form>
              ) : (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">
                    Partagez votre expérience
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-neutral-400 leading-relaxed">
                    Connectez-vous à votre compte client pour attribuer une note et publier un avis. Les achats confirmés sont automatiquement signalés.
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onRequireAuth('login')}
                      className="flex-1 px-4 py-2 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-500 transition-colors whitespace-nowrap"
                    >
                      Se connecter
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequireAuth('register')}
                      className="flex-1 px-4 py-2 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-800 dark:text-neutral-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-neutral-800 transition-colors whitespace-nowrap"
                    >
                      Créer un compte
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Colonne droite : Liste des avis */}
          <div className="lg:col-span-8">
            {filteredReviews.length === 0 ? (
              <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-neutral-100">
                  {starFilter
                    ? `Aucun avis avec ${starFilter} étoile${starFilter > 1 ? 's' : ''}`
                    : 'Aucun avis publié pour cet article'}
                </p>
                <p className="text-xs text-slate-500 dark:text-neutral-400">
                  {starFilter
                    ? 'Sélectionnez une autre note ou affichez l’ensemble des retours.'
                    : 'Votre retour aidera les autres acheteurs à Abidjan à faire le bon choix.'}
                </p>
              </div>
            ) : (
              <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg divide-y divide-slate-100 dark:divide-neutral-800">
                {filteredReviews.map((review) => (
                  <article key={review.id} className="p-6 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <StarDisplay rating={review.rating} />
                        <span className="font-semibold text-slate-900 dark:text-neutral-100">
                          {review.authorDisplayName}
                        </span>
                        {review.verifiedPurchase && (
                          <>
                            <span className="text-slate-300 dark:text-neutral-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Achat vérifié
                            </span>
                          </>
                        )}
                        {review.isMine && (
                          <>
                            <span className="text-slate-300 dark:text-neutral-600" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-teal-800 dark:text-teal-400 font-medium">
                              Votre avis
                            </span>
                          </>
                        )}
                      </div>
                      <time
                        dateTime={review.updatedAt || review.createdAt}
                        className="text-[11px] font-mono text-slate-400 dark:text-neutral-500"
                      >
                        {formatDateTime(review.updatedAt || review.createdAt)}
                      </time>
                    </div>

                    {review.title && (
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">
                        {review.title}
                      </h3>
                    )}

                    <p className="text-sm text-slate-600 dark:text-neutral-300 leading-relaxed whitespace-pre-line">
                      {review.comment}
                    </p>
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
