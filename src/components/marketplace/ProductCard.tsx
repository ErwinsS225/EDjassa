import { useState } from 'react';
import { Package, Plus } from 'lucide-react';
import { formatXOF } from '../../../shared/types.ts';
import { PUBLIC_AVAILABILITY_META, type StorefrontProduct } from '../../lib/storefrontApi.ts';

export function ProductCard({
  product,
  onSelect,
  onQuickAdd,
}: {
  product: StorefrontProduct;
  onSelect: (product: StorefrontProduct) => void;
  onQuickAdd: (product: StorefrontProduct) => void;
}) {
  const [imgError, setImgError] = useState(false);
  const avail = PUBLIC_AVAILABILITY_META[product.availability];
  const isOutOfStock = product.availability === 'OUT_OF_STOCK';

  return (
    <article className="group flex flex-col bg-white border border-slate-200/80 rounded-lg overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <button
        type="button"
        onClick={() => onSelect(product)}
        className="relative aspect-[4/3] w-full bg-[#F2F2F0] overflow-hidden text-left"
        aria-label={`Voir ${product.name}`}
      >
        {product.imageUrl && !imgError ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
              isOutOfStock ? 'opacity-70 grayscale-[35%]' : ''
            }`}
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-slate-400">
            <Package className="w-8 h-8 stroke-[1.5]" />
            <span className="text-xs text-center text-slate-500 line-clamp-2">{product.name}</span>
          </div>
        )}

        {/* Badge dynamique de disponibilité fournisseur (strictement anonymisé) */}
        <span
          className={`absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold tracking-tight backdrop-blur-sm shadow-xs ${avail.badgeClassName}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${avail.dotClassName}`} aria-hidden="true" />
          {avail.label}
        </span>
      </button>

      <div className="flex-1 flex flex-col p-4 sm:p-5">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="truncate">{product.categoryName}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{product.brand}</span>
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className="mt-1.5 text-left text-base font-semibold text-slate-900 leading-snug line-clamp-2 hover:text-teal-800 transition-colors"
        >
          {product.name}
        </button>

        <div className="mt-auto pt-4 flex items-end justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-mono font-tabular text-[15px] font-semibold text-slate-900">
                {formatXOF(product.publicPriceXof)}
              </span>
              {product.compareAtPriceXof && product.compareAtPriceXof > product.publicPriceXof && (
                <span className="font-mono font-tabular text-xs text-slate-400 line-through">
                  {formatXOF(product.compareAtPriceXof)}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {isOutOfStock
                ? 'Réassort en cours'
                : product.estimatedDelayHours
                  ? `Expédition env. ${product.estimatedDelayHours} h`
                  : 'Livraison Abidjan'}
            </p>
          </div>

          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => onQuickAdd(product)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-900 hover:bg-slate-900 hover:text-white hover:border-slate-900 disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            aria-label={isOutOfStock ? `${product.name} en rupture` : `Ajouter ${product.name} au panier`}
          >
            {isOutOfStock ? (
              <span>Rupture</span>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Ajouter</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
