import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  Loader2,
  LogOut,
  MapPin,
  Package,
  Phone,
  Settings,
  Truck,
  User,
} from 'lucide-react';
import { PAYMENT_METHOD_LABELS, formatDateTime, formatXOF } from '../../../shared/types.ts';
import {
  storefrontApi,
  type CustomerNotification,
  type CustomerOrderSummary,
  type StorefrontCustomer,
  type StorefrontZone,
} from '../../lib/storefrontApi.ts';
import { CustomerAvatar } from './CustomerAvatar.tsx';
import { CustomerSettingsPanel } from './CustomerSettingsPanel.tsx';

export type AccountTab = 'orders' | 'notifications' | 'settings';

export function CustomerAccountView({
  customer,
  zones,
  initialTab = 'orders',
  onCustomerUpdated,
  onUnreadCountChange,
  onTrackOrder,
  onContinueShopping,
  onNotify,
  onLogout,
}: {
  customer: StorefrontCustomer;
  zones: StorefrontZone[];
  initialTab?: AccountTab;
  onCustomerUpdated: (updated: StorefrontCustomer) => void;
  onUnreadCountChange: (count: number) => void;
  onTrackOrder: (ref: string, phone: string) => void;
  onContinueShopping: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
  onLogout: () => void;
}) {
  const [activeTab, setActiveTab] = useState<AccountTab>(initialTab);
  const [orders, setOrders] = useState<CustomerOrderSummary[]>([]);
  const [notifications, setNotifications] = useState<CustomerNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [ordersRes, notifRes] = await Promise.all([
          storefrontApi.getMyOrders(),
          storefrontApi.getNotifications(),
        ]);
        if (!active) return;
        setOrders(ordersRes.orders);
        setNotifications(notifRes.notifications);
        setUnreadCount(notifRes.unreadCount);
        onUnreadCountChange(notifRes.unreadCount);
      } catch (err) {
        if (active) setError((err as Error).message || 'Impossible de charger votre espace client.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleMarkRead = async (ids: string[]) => {
    try {
      const res = await storefrontApi.markNotificationsRead({ ids });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      onUnreadCountChange(res.unreadCount);
    } catch {
      // ignore transient error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await storefrontApi.markNotificationsRead({ markAll: true });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
      onUnreadCountChange(res.unreadCount);
      onNotify('success', 'Toutes les notifications sont marquées comme lues.');
    } catch {
      onNotify('error', 'Action momentanément indisponible.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      {/* En-tête profil avec avatar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-neutral-800 pb-6">
        <div className="flex items-center gap-4">
          <CustomerAvatar
            fullName={customer.fullName}
            avatarDataUrl={customer.avatarDataUrl}
            size="lg"
          />
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-teal-800 dark:text-teal-400">Espace client</p>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-neutral-100 tracking-tight">{customer.fullName}</h1>
            <p className="text-xs text-slate-500 dark:text-neutral-400">{customer.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-slate-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-xs font-medium text-slate-800 dark:text-neutral-200 hover:bg-slate-50 dark:hover:bg-neutral-800 w-fit"
        >
          <LogOut className="w-3.5 h-3.5" />
          Se déconnecter
        </button>
      </div>

      {/* Navigation par onglets : Commandes / Notifications / Paramètres */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 dark:bg-neutral-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'orders'
              ? 'bg-white dark:bg-neutral-950 text-slate-900 dark:text-neutral-100 shadow-xs'
              : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Commandes ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('notifications')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'notifications'
              ? 'bg-white dark:bg-neutral-950 text-slate-900 dark:text-neutral-100 shadow-xs'
              : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
          }`}
        >
          <Bell className="w-3.5 h-3.5" />
          Notifications
          {unreadCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-teal-700 text-white text-[10px] font-mono leading-none">
              {unreadCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'settings'
              ? 'bg-white dark:bg-neutral-950 text-slate-900 dark:text-neutral-100 shadow-xs'
              : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          Paramètres
        </button>
      </div>

      {/* ONGLET 1 : COMMANDES */}
      {activeTab === 'orders' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div className="flex items-start gap-2.5">
              <User className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-slate-500 dark:text-neutral-400">Titulaire</p>
                <p className="font-medium text-slate-900 dark:text-neutral-100 mt-0.5">{customer.fullName}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Phone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-slate-500 dark:text-neutral-400">Téléphone</p>
                <p className="font-mono font-medium text-slate-900 dark:text-neutral-100 mt-0.5">{customer.phone}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-slate-500 dark:text-neutral-400">Commune par défaut</p>
                <p className="font-medium text-slate-900 dark:text-neutral-100 mt-0.5">
                  {customer.commune}
                  {customer.defaultAddressLandmark ? ` — ${customer.defaultAddressLandmark}` : ''}
                </p>
              </div>
            </div>
          </div>

          {loading && (
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-10 text-center text-xs text-slate-500 dark:text-neutral-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
              Chargement de vos commandes...
            </div>
          )}

          {error && (
            <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/70 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {!loading && !error && orders.length === 0 && (
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-10 text-center space-y-3">
              <Package className="w-8 h-8 mx-auto text-slate-300 dark:text-neutral-600" />
              <p className="text-sm font-medium text-slate-900 dark:text-neutral-100">Aucune commande pour le moment</p>
              <p className="text-xs text-slate-500 dark:text-neutral-400">
                Vos commandes apparaîtront ici dès que vous validez votre panier.
              </p>
              <button
                type="button"
                onClick={onContinueShopping}
                className="mt-2 px-4 py-2 rounded-md bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-500"
              >
                Découvrir le catalogue
              </button>
            </div>
          )}

          {!loading && orders.length > 0 && (
            <div className="space-y-4">
              {orders.map((order) => (
                <div key={order.reference} className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-neutral-800 pb-3">
                    <div>
                      <p className="font-mono text-sm font-bold text-slate-900 dark:text-neutral-100">{order.reference}</p>
                      <p className="text-xs text-slate-500 dark:text-neutral-400">
                        {formatDateTime(order.createdAt)} · {order.commune} · {order.parcelCount} colis
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="font-mono font-tabular text-sm font-bold text-slate-900 dark:text-neutral-100">
                        {formatXOF(order.totalCustomerXof)}
                      </p>
                      <p className="text-xs font-medium text-teal-800 dark:text-teal-400">{order.overallStatusLabel}</p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-neutral-300 space-y-1">
                    {order.items.map((item, idx) => (
                      <div key={idx} className="flex justify-between gap-3">
                        <span className="truncate">
                          {item.productName} ({item.variantLabel}) × {item.quantity}
                        </span>
                        <span className="font-mono font-tabular shrink-0 text-slate-900 dark:text-neutral-100">
                          {item.cancelled ? 'Annulé' : formatXOF(item.lineTotalXof)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {order.deliveryConfirmationCode && (
                    <p className="text-xs text-slate-600 dark:text-neutral-300">
                      Code à donner au livreur à la remise du colis :{' '}
                      <strong className="font-mono text-sm text-slate-900 dark:text-neutral-100">
                        {order.deliveryConfirmationCode}
                      </strong>
                    </p>
                  )}

                  <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-neutral-400">
                      {PAYMENT_METHOD_LABELS[order.paymentMethod]} · {order.addressLandmark}
                    </span>
                    <button
                      type="button"
                      onClick={() => onTrackOrder(order.reference, customer.phone)}
                      className="font-medium text-slate-900 dark:text-neutral-100 hover:text-teal-800 dark:hover:text-teal-400 underline underline-offset-2 w-fit"
                    >
                      Suivre ce colis
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ONGLET 2 : NOTIFICATIONS */}
      {activeTab === 'notifications' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-slate-500 dark:text-neutral-400">
              {unreadCount > 0
                ? `${unreadCount} notification${unreadCount > 1 ? 's' : ''} non lue${unreadCount > 1 ? 's' : ''}`
                : 'Toutes vos notifications sont lues.'}
            </p>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 dark:text-teal-400 hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Tout marquer comme lu
              </button>
            )}
          </div>

          {loading ? (
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg p-10 text-center text-xs text-slate-500 dark:text-neutral-400 flex items-center justify-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-teal-700 dark:text-teal-400" />
              Chargement des notifications...
            </div>
          ) : (
            <div className="bg-white dark:bg-neutral-900 border border-slate-200 dark:border-neutral-800 rounded-lg divide-y divide-slate-100 dark:divide-neutral-800">
              {notifications.map((notif) => {
                const Icon =
                  notif.type === 'DELIVERY' ? Truck : notif.type === 'ORDER' ? Package : Bell;
                return (
                  <div
                    key={notif.id}
                    className={`p-5 flex items-start gap-4 transition-colors ${
                      notif.read ? 'bg-white dark:bg-neutral-900' : 'bg-teal-50/40 dark:bg-teal-950/30'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        notif.read
                          ? 'bg-slate-100 dark:bg-neutral-800 text-slate-500 dark:text-neutral-400'
                          : 'bg-teal-100 dark:bg-teal-900/60 text-teal-800 dark:text-teal-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-neutral-100">{notif.title}</p>
                        <span className="text-[11px] font-mono text-slate-400 dark:text-neutral-500">
                          {formatDateTime(notif.createdAt)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-neutral-300 leading-relaxed">{notif.message}</p>
                      <div className="flex flex-wrap items-center gap-4 pt-1.5 text-xs">
                        {notif.orderReference && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!notif.read) handleMarkRead([notif.id]);
                              onTrackOrder(notif.orderReference!, customer.phone);
                            }}
                            className="font-medium text-teal-800 dark:text-teal-400 hover:underline"
                          >
                            Suivre la commande
                          </button>
                        )}
                        {!notif.read && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead([notif.id])}
                            className="text-slate-500 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-neutral-100"
                          >
                            Marquer comme lu
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ONGLET 3 : PARAMÈTRES */}
      {activeTab === 'settings' && (
        <CustomerSettingsPanel
          customer={customer}
          zones={zones}
          onCustomerUpdated={onCustomerUpdated}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
