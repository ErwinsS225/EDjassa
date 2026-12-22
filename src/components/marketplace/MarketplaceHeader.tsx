import { Bell, ShoppingBag, User } from 'lucide-react';
import { CustomerAvatar } from './CustomerAvatar.tsx';

export type StorefrontRoute =
  | 'home'
  | 'catalog'
  | 'product'
  | 'checkout'
  | 'track'
  | 'login'
  | 'register'
  | 'account';

export function MarketplaceHeader({
  platformName,
  activeRoute,
  cartCount,
  customerName,
  customerAvatarUrl = null,
  unreadNotifications = 0,
  onNavigate,
  onOpenNotifications,
  onOpenCart,
}: {
  platformName: string;
  activeRoute: StorefrontRoute;
  cartCount: number;
  customerName: string | null;
  customerAvatarUrl?: string | null;
  unreadNotifications?: number;
  onNavigate: (route: StorefrontRoute) => void;
  onOpenNotifications?: () => void;
  onOpenCart: () => void;
}) {
  const isAuthActive =
    activeRoute === 'login' || activeRoute === 'register' || activeRoute === 'account';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200/80">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1 : Marque seule */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:opacity-80 transition-opacity"
        >
          {platformName || 'BabiSource'}
        </button>

        {/* Zone 2 : Liens concis sur une seule ligne */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              activeRoute === 'home'
                ? 'text-slate-900 underline underline-offset-8 decoration-slate-900'
                : 'hover:text-slate-900'
            }`}
          >
            Accueil
          </button>
          <button
            type="button"
            onClick={() => onNavigate('catalog')}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              activeRoute === 'catalog' || activeRoute === 'product'
                ? 'text-slate-900 underline underline-offset-8 decoration-slate-900'
                : 'hover:text-slate-900'
            }`}
          >
            Catalogue
          </button>
          <button
            type="button"
            onClick={() => onNavigate('track')}
            className={`whitespace-nowrap shrink-0 transition-colors ${
              activeRoute === 'track'
                ? 'text-slate-900 underline underline-offset-8 decoration-slate-900'
                : 'hover:text-slate-900'
            }`}
          >
            Suivi
          </button>
          <button
            type="button"
            onClick={() => onNavigate(customerName ? 'account' : 'login')}
            className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              isAuthActive
                ? 'text-slate-900 underline underline-offset-8 decoration-slate-900'
                : 'hover:text-slate-900'
            }`}
          >
            {customerName ? (
              <CustomerAvatar
                fullName={customerName}
                avatarDataUrl={customerAvatarUrl}
                size="xs"
              />
            ) : (
              <User className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{customerName ? 'Mon compte' : 'Connexion'}</span>
          </button>
        </nav>

        {/* Zone 3 : Notifications client (si connecté) + Panier */}
        <div className="flex items-center gap-2.5 shrink-0">
          {customerName && onOpenNotifications && (
            <button
              type="button"
              onClick={onOpenNotifications}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-md border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors shrink-0"
              aria-label={
                unreadNotifications > 0
                  ? `Notifications (${unreadNotifications} non lue${unreadNotifications > 1 ? 's' : ''})`
                  : 'Notifications'
              }
            >
              <Bell className="w-4 h-4 shrink-0" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-teal-700 text-white text-[10px] font-mono font-tabular font-semibold inline-flex items-center justify-center border border-white">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            aria-label={`Ouvrir le panier (${cartCount} article${cartCount > 1 ? 's' : ''})`}
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span>Panier</span>
            <span className="font-mono font-tabular">({cartCount})</span>
          </button>
        </div>
      </div>

      {/* Navigation mobile compacte */}
      <nav className="md:hidden border-t border-slate-100 px-4 h-10 flex items-center justify-between text-xs font-medium text-slate-600 overflow-x-auto gap-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className={`whitespace-nowrap shrink-0 ${activeRoute === 'home' ? 'text-slate-900 font-semibold' : ''}`}
        >
          Accueil
        </button>
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className={`whitespace-nowrap shrink-0 ${
            activeRoute === 'catalog' || activeRoute === 'product' ? 'text-slate-900 font-semibold' : ''
          }`}
        >
          Catalogue
        </button>
        <button
          type="button"
          onClick={() => onNavigate('track')}
          className={`whitespace-nowrap shrink-0 ${activeRoute === 'track' ? 'text-slate-900 font-semibold' : ''}`}
        >
          Suivi
        </button>
        <button
          type="button"
          onClick={() => onNavigate(customerName ? 'account' : 'login')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${isAuthActive ? 'text-slate-900 font-semibold' : ''}`}
        >
          {customerName ? (
            <>
              <CustomerAvatar
                fullName={customerName}
                avatarDataUrl={customerAvatarUrl}
                size="xs"
              />
              <span>Compte</span>
            </>
          ) : (
            <span>Connexion</span>
          )}
        </button>
      </nav>
    </header>
  );
}
