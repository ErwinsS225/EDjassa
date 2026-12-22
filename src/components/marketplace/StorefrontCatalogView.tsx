import { useMemo, useState } from 'react';
import { RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { formatXOF } from '../../../shared/types.ts';
import {
  PUBLIC_AVAILABILITY_META,
  type PublicAvailability,
  type StorefrontCategory,
  type StorefrontProduct,
} from '../../lib/storefrontApi.ts';
import { ProductCard } from './ProductCard.tsx';

export type CatalogSort = 'FEATURED' | 'NEWEST' | 'PRICE_ASC' | 'PRICE_DESC';
export type AvailabilityFilterValue = 'ALL' | PublicAvailability;

const PRICE_PRESETS: Array<{ id: string; label: string; min: string; max: string }> = [
  { id: 'all', label: 'Tous les prix', min: '', max: '' },
  { id: 'under-15k', label: 'Moins de 15 000', min: '', max: '15000' },
  { id: '15k-30k', label: '15 000 – 30 000', min: '15000', max: '30000' },
  { id: 'over-30k', label: 'Plus de 30 000', min: '30000', max: '' },
];

export function StorefrontCatalogView({
  products,
  categories,
  selectedCategory,
  sortBy,
  onSelectCategory,
  onChangeSort,
  onSelectProduct,
  onQuickAdd,
}: {
  products: StorefrontProduct[];
  categories: StorefrontCategory[];
  selectedCategory: string;
  sortBy: CatalogSort;
  onSelectCategory: (catId: string) => void;
  onChangeSort: (sort: CatalogSort) => void;
  onSelectProduct: (product: StorefrontProduct) => void;
  onQuickAdd: (product: StorefrontProduct) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [availabilityFilter, setAvailabilityFilter] = useState<AvailabilityFilterValue>('ALL');
  const [onlyOrderable, setOnlyOrderable] = useState(false);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const priceBounds = useMemo(() => {
    if (products.length === 0) return { min: 0, max: 50000 };
    const prices = products.map((p) => p.publicPriceXof);
    const min = Math.floor(Math.min(...prices) / 1000) * 1000;
    const max = Math.ceil(Math.max(...prices) / 1000) * 1000;
    return { min, max: Math.max(max, min + 5000) };
  }, [products]);

  const parsedMin = minPrice.trim() === '' ? null : Number(minPrice.replace(/[^\d]/g, ''));
  const parsedMax = maxPrice.trim() === '' ? null : Number(maxPrice.replace(/[^\d]/g, ''));
  const priceRangeInvalid =
    parsedMin !== null && parsedMax !== null && Number.isFinite(parsedMin) && Number.isFinite(parsedMax) && parsedMin > parsedMax;

  // Produits filtrés par catégorie + recherche + prix pour calculer les compteurs de disponibilité réels
  const baseForAvailabilityCounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'ALL' && p.categoryId !== selectedCategory) return false;
      if (parsedMin !== null && !priceRangeInvalid && p.publicPriceXof < parsedMin) return false;
      if (parsedMax !== null && !priceRangeInvalid && p.publicPriceXof > parsedMax) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, searchQuery, parsedMin, parsedMax, priceRangeInvalid]);

  const availabilityCounts = useMemo(() => {
    const counts: Record<PublicAvailability, number> = {
      IN_STOCK: 0,
      LOW_STOCK: 0,
      TO_CONFIRM: 0,
      OUT_OF_STOCK: 0,
    };
    for (const p of baseForAvailabilityCounts) {
      counts[p.availability] = (counts[p.availability] || 0) + 1;
    }
    return counts;
  }, [baseForAvailabilityCounts]);

  const filteredProducts = useMemo(() => {
    const list = baseForAvailabilityCounts.filter((p) => {
      if (onlyOrderable && p.availability === 'OUT_OF_STOCK') return false;
      if (availabilityFilter !== 'ALL' && p.availability !== availabilityFilter) return false;
      return true;
    });

    if (sortBy === 'PRICE_ASC') return [...list].sort((a, b) => a.publicPriceXof - b.publicPriceXof);
    if (sortBy === 'PRICE_DESC') return [...list].sort((a, b) => b.publicPriceXof - a.publicPriceXof);
    if (sortBy === 'NEWEST') {
      return [...list].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return [...list].sort((a, b) => Number(b.featured) - Number(a.featured));
  }, [baseForAvailabilityCounts, onlyOrderable, availabilityFilter, sortBy]);

  const activeFilterCount =
    (selectedCategory !== 'ALL' ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0) +
    (availabilityFilter !== 'ALL' ? 1 : 0) +
    (onlyOrderable ? 1 : 0) +
    (minPrice !== '' || maxPrice !== '' ? 1 : 0);

  const resetAllFilters = () => {
    onSelectCategory('ALL');
    setSearchQuery('');
    setAvailabilityFilter('ALL');
    setOnlyOrderable(false);
    setMinPrice('');
    setMaxPrice('');
  };

  const activePresetId =
    PRICE_PRESETS.find((pr) => pr.min === minPrice && pr.max === maxPrice)?.id || null;

  const sliderMaxValue = parsedMax !== null && parsedMax > 0 ? Math.min(parsedMax, priceBounds.max) : priceBounds.max;

  const filterPanel = (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-neutral-800 pb-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Filtres</h2>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={resetAllFilters}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 dark:text-teal-400 hover:underline"
          >
            <RotateCcw className="w-3 h-3" />
            Réinitialiser
          </button>
        )}
      </div>

      {/* Catégories */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold text-slate-700 dark:text-neutral-300">Catégories</h3>
        <div className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectCategory('ALL')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs transition-colors ${
              selectedCategory === 'ALL'
                ? 'bg-slate-900 dark:bg-teal-600 text-white font-medium'
                : 'text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800'
            }`}
          >
            <span>Toutes les catégories</span>
            <span className={`font-mono font-tabular ${selectedCategory === 'ALL' ? 'text-white/80' : 'text-slate-400 dark:text-neutral-500'}`}>
              {products.length}
            </span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-md text-xs transition-colors ${
                selectedCategory === cat.id
                  ? 'bg-slate-900 dark:bg-teal-600 text-white font-medium'
                  : 'text-slate-700 dark:text-neutral-300 hover:bg-slate-100 dark:hover:bg-neutral-800'
              }`}
            >
              <span className="truncate">{cat.name}</span>
              <span className={`font-mono font-tabular ${selectedCategory === cat.id ? 'text-white/80' : 'text-slate-400 dark:text-neutral-500'}`}>
                {cat.productCount}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Fourchette de prix en FCFA */}
      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-neutral-800">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-neutral-300">Prix (FCFA)</h3>
          <span className="text-[11px] font-mono font-tabular text-slate-400 dark:text-neutral-500">
            ≤ {formatXOF(sliderMaxValue)}
          </span>
        </div>

        <input
          type="range"
          min={priceBounds.min}
          max={priceBounds.max}
          step={1000}
          value={sliderMaxValue}
          onChange={(e) => {
            const val = Number(e.target.value);
            setMaxPrice(val >= priceBounds.max ? '' : String(val));
          }}
          className="w-full accent-slate-900 dark:accent-teal-500 cursor-pointer"
          aria-label="Prix maximum en FCFA"
        />

        <div className="grid grid-cols-2 gap-2">
          <label className="block text-[11px] text-slate-500 dark:text-neutral-400">
            Min
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={500}
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              placeholder="0"
              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs font-mono font-tabular text-slate-900 dark:text-neutral-100"
            />
          </label>
          <label className="block text-[11px] text-slate-500 dark:text-neutral-400">
            Max
            <input
              type="number"
              inputMode="numeric"
              min={0}
              step={500}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder={String(priceBounds.max)}
              className="mt-1 w-full rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 px-2.5 py-1.5 text-xs font-mono font-tabular text-slate-900 dark:text-neutral-100"
            />
          </label>
        </div>

        {priceRangeInvalid && (
          <p className="text-[11px] text-red-700 dark:text-red-400">
            Le prix minimum doit être inférieur au prix maximum.
          </p>
        )}

        <div className="flex flex-wrap gap-1.5 pt-1">
          {PRICE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setMinPrice(preset.min);
                setMaxPrice(preset.max);
              }}
              className={`px-2.5 py-1 rounded border text-[11px] transition-colors ${
                activePresetId === preset.id
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-600 dark:bg-teal-600 font-medium'
                  : 'border-slate-200 dark:border-neutral-700 bg-slate-50 dark:bg-neutral-950 text-slate-700 dark:text-neutral-300 hover:border-slate-400 dark:hover:border-neutral-500'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Disponibilité des fournisseurs (strictement anonymisée) */}
      <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-neutral-800">
        <h3 className="text-xs font-semibold text-slate-700 dark:text-neutral-300">Disponibilité fournisseurs</h3>

        <div className="space-y-1.5 text-xs">
          <button
            type="button"
            onClick={() => setAvailabilityFilter('ALL')}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-md border text-left transition-colors ${
              availabilityFilter === 'ALL'
                ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-600 dark:bg-teal-600 font-medium'
                : 'border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-700 dark:text-neutral-300 hover:border-slate-400 dark:hover:border-neutral-500'
            }`}
          >
            <span>Toutes disponibilités</span>
            <span className={`font-mono font-tabular ${availabilityFilter === 'ALL' ? 'text-white/80' : 'text-slate-400 dark:text-neutral-500'}`}>
              {baseForAvailabilityCounts.length}
            </span>
          </button>

          {(['IN_STOCK', 'LOW_STOCK', 'TO_CONFIRM', 'OUT_OF_STOCK'] as PublicAvailability[]).map(
            (status) => {
              const meta = PUBLIC_AVAILABILITY_META[status];
              const isSelected = availabilityFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  onClick={() => setAvailabilityFilter(status)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-md border text-left transition-colors ${
                    isSelected
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-teal-600 dark:bg-teal-600 font-medium'
                      : 'border-slate-200 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-slate-700 dark:text-neutral-300 hover:border-slate-400 dark:hover:border-neutral-500'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClassName}`} aria-hidden="true" />
                    {meta.label}
                  </span>
                  <span
                    className={`font-mono font-tabular ${
                      isSelected ? 'text-white/80' : 'text-slate-400 dark:text-neutral-500'
                    }`}
                  >
                    {availabilityCounts[status]}
                  </span>
                </button>
              );
            }
          )}
        </div>

        <label className="flex items-center gap-2.5 pt-2 text-xs text-slate-700 dark:text-neutral-300 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyOrderable}
            onChange={(e) => setOnlyOrderable(e.target.checked)}
            className="w-3.5 h-3.5 accent-slate-900 dark:accent-teal-500 rounded"
          />
          <span>Masquer les articles indisponibles</span>
        </label>

        <p className="text-[11px] text-slate-400 dark:text-neutral-500 leading-relaxed">
          Chaque disponibilité est vérifiée auprès de nos partenaires avant tout départ de livreur.
        </p>
      </div>
    </div>
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-neutral-800 pb-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-neutral-100 tracking-tight">Catalogue</h1>
          <p className="text-sm text-slate-500 dark:text-neutral-400">
            Filtrez par univers, budget en FCFA et disponibilité vérifiée auprès de nos partenaires.
          </p>
        </div>
        <p className="text-xs font-mono font-tabular text-slate-500 dark:text-neutral-400 shrink-0">
          {filteredProducts.length} résultat{filteredProducts.length > 1 ? 's' : ''} sur {products.length}
        </p>
      </div>

      {/* Barre recherche + tri + bouton filtres mobile */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-[220px] max-w-md">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un produit ou une marque..."
              className="w-full pl-9 pr-3 py-2.5 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs text-slate-900 dark:text-neutral-100 placeholder:text-slate-400 dark:placeholder:text-neutral-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-2.5 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-slate-800 dark:text-neutral-200 whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filtres{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>
        </div>

        <div className="flex items-center gap-3">
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="hidden sm:inline-flex items-center gap-1 text-xs text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100"
            >
              <X className="w-3.5 h-3.5" />
              Effacer ({activeFilterCount})
            </button>
          )}
          <select
            value={sortBy}
            onChange={(e) => onChangeSort(e.target.value as CatalogSort)}
            className="rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2.5 text-xs text-slate-800 dark:text-neutral-100"
            aria-label="Trier les produits"
          >
            <option value="FEATURED">Sélection vedette</option>
            <option value="NEWEST">Nouveaux arrivages</option>
            <option value="PRICE_ASC">Prix croissant</option>
            <option value="PRICE_DESC">Prix décroissant</option>
          </select>
        </div>
      </div>

      {/* Panneau de filtres mobile dépliable */}
      {mobileFiltersOpen && (
        <div className="lg:hidden bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-5">
          {filterPanel}
        </div>
      )}

      {/* Disposition principale : sidebar filtres + grille 3 colonnes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="hidden lg:block lg:col-span-3 bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-5 lg:sticky lg:top-24">
          {filterPanel}
        </aside>

        <div className="lg:col-span-9">
          {filteredProducts.length === 0 ? (
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-12 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900 dark:text-neutral-100">Aucun article ne correspond à ces critères</p>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Élargissez votre fourchette de prix ou changez le filtre de disponibilité.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-2 px-4 py-2 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-950 text-xs font-medium text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800"
              >
                Réinitialiser tous les filtres
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredProducts.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  onSelect={onSelectProduct}
                  onQuickAdd={onQuickAdd}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
