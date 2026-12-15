import React, { useCallback, useEffect, useState } from 'react';
import { Lock, Plus, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatKES, ORDER_STAGE_META } from '../shared/domain';
import type {
  CustomerRecord,
  DeliveryZone,
  FoodCategory,
  Order,
  OrderStatus,
  PromoCode,
  Restaurant,
  RiderProfile,
} from '../shared/types';
import { cn } from '../utils/cn';

interface AdminOverviewData {
  metrics: {
    totalRevenueKES: number;
    mpesaVolumeKES: number;
    totalOrders: number;
    activeOrders: number;
    activeRestaurants: number;
    onlineRiders: number;
  };
  orders: Order[];
  restaurants: Restaurant[];
  categories: FoodCategory[];
  customers: CustomerRecord[];
  riders: RiderProfile[];
  promos: PromoCode[];
  zones: DeliveryZone[];
}

export function AdminDashboard() {
  const { refreshCatalog, upsertOrderInState, showToast } = useApp();

  const [adminStatus, setAdminStatus] = useState<{
    configured: boolean;
    envLocked: boolean;
  } | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'orders' | 'restaurants' | 'people' | 'zones_promos'
  >('overview');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');

  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoDesc, setNewPromoDesc] = useState('');
  const [newPromoType, setNewPromoType] = useState<'percent' | 'fixed'>('percent');
  const [newPromoValue, setNewPromoValue] = useState('15');

  useEffect(() => {
    fetch('/api/auth/admin-status')
      .then((r) => r.json())
      .then((res) => setAdminStatus(res))
      .catch(() => setAdminStatus({ configured: false, envLocked: false }));
  }, []);

  const fetchOverview = useCallback(async (token: string) => {
    const res = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setData(await res.json());
    }
  }, []);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint = adminStatus?.configured
      ? '/api/auth/admin-login'
      : '/api/auth/admin-claim';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'Authentication failed.');
      setAdminToken(body.token);
      setAdminStatus({ configured: true, envLocked: Boolean(adminStatus?.envLocked) });
      setPasscodeInput('');
      await fetchOverview(body.token);
      showToast('Admin operations console unlocked');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate.');
    }
  };

  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto bg-white border border-[#E6E4DF] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="w-12 h-12 rounded-xl bg-[#141413] text-[#E5A00D] flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h2 className="font-display text-xl font-bold text-[#141413]">
            {adminStatus?.configured
              ? 'Admin Operations Sign In'
              : 'Claim Admin Operations Console'}
          </h2>
          <p className="text-xs text-[#615F59] mt-1 leading-relaxed">
            {adminStatus?.configured
              ? 'Enter your configured Admin passcode to view sales analytics, M-Pesa settlement ledgers, and fleet controls.'
              : 'First-run setup: choose an Admin passcode (6+ characters) to protect the Operations Dashboard.'}
          </p>
        </div>

        {authError && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
            {authError}
          </div>
        )}

        <form onSubmit={handleAdminAuth} className="space-y-3">
          <div>
            <label htmlFor="admin-passcode" className="block text-xs font-semibold text-[#141413] mb-1">
              Admin Passcode
            </label>
            <input
              id="admin-passcode"
              type="password"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full rounded-xl border border-[#E6E4DF] px-3.5 py-2.5 min-h-[44px] text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full h-11 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
          >
            {adminStatus?.configured ? 'Unlock Admin Dashboard' : 'Set Passcode & Unlock'}
          </button>
        </form>
      </div>
    );
  }

  if (!data) {
    return <div className="h-64 bg-[#EDEAE2] rounded-2xl animate-pulse" />;
  }

  const updateZoneFee = async (zoneId: string, feeKES: number) => {
    if (!Number.isFinite(feeKES) || feeKES < 0) return;
    const res = await fetch(`/api/admin/zones/${zoneId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ feeKES }),
    });
    if (res.ok) {
      await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
      showToast('Delivery zone fee updated');
    }
  };

  const toggleRestaurantOpen = async (restId: string, isOpen: boolean) => {
    const res = await fetch(`/api/admin/restaurants/${restId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isOpen }),
    });
    if (res.ok) {
      await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
      showToast('Kitchen status updated');
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoCode.trim() || !newPromoDesc.trim()) return;
    const res = await fetch('/api/admin/promos', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        code: newPromoCode.trim().toUpperCase(),
        description: newPromoDesc.trim(),
        type: newPromoType,
        value: Number(newPromoValue) || 10,
        minOrderKES: 800,
      }),
    });
    if (res.ok) {
      setNewPromoCode('');
      setNewPromoDesc('');
      await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
      showToast('Promo code activated');
    }
  };

  const togglePromo = async (code: string, active: boolean) => {
    const res = await fetch(`/api/admin/promos/${code}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ active }),
    });
    if (res.ok) {
      await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
    }
  };

  const advanceOrder = async (orderId: string, nextStatus: OrderStatus) => {
    const res = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ nextStatus }),
    });
    if (res.ok) {
      const body = await res.json();
      upsertOrderInState(body.order);
      await fetchOverview(adminToken);
      showToast(`Order ${body.order.orderNumber} updated`);
    }
  };

  const filteredOrders =
    orderStatusFilter === 'all'
      ? data.orders
      : data.orders.filter((o) => o.status === orderStatusFilter);

  const revenueChartSeries = [
    { day: 'Mon', kes: 34200 },
    { day: 'Tue', kes: 41800 },
    { day: 'Wed', kes: 38900 },
    { day: 'Thu', kes: 51400 },
    { day: 'Fri', kes: 68200 },
    { day: 'Sat', kes: 79500 },
    { day: 'Sun', kes: Math.max(46000, data.metrics.totalRevenueKES) },
  ];
  const maxBar = Math.max(...revenueChartSeries.map((d) => d.kes), 1);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#141413] text-[#E5A00D] flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-[#615F59]">Platform Operations Console</p>
            <h2 className="font-display text-xl font-bold text-[#141413]">
              Tamu Admin Control
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2EFE9] rounded-xl">
          {(
            [
              ['overview', 'Analytics'],
              ['orders', `Orders & M-Pesa (${data.orders.length})`],
              ['restaurants', 'Kitchens & Categories'],
              ['people', 'Customers & Riders'],
              ['zones_promos', 'Zones & Promos'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer',
                activeTab === id ? 'bg-white text-[#141413] shadow-xs' : 'text-[#615F59]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Top Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Gross Platform Volume</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#141413] tabular-nums">
            {formatKES(data.metrics.totalRevenueKES)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Verified M-Pesa Volume</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#15803D] tabular-nums">
            {formatKES(data.metrics.mpesaVolumeKES)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Active Orders</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#B45309] tabular-nums">
            {data.metrics.activeOrders} / {data.metrics.totalOrders}
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Online Fleet & Kitchens</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#141413] tabular-nums">
            {data.metrics.onlineRiders} riders · {data.metrics.activeRestaurants} kitchens
          </p>
        </div>
      </div>

      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-4">
            <div className="flex items-baseline justify-between">
              <h3 className="font-display text-base font-bold text-[#141413]">
                Weekly Gross Revenue (KES)
              </h3>
              <span className="font-mono text-xs text-[#615F59]">Nairobi · Mombasa · Kisumu</span>
            </div>
            <div className="h-56 flex items-end gap-3 pt-4">
              {revenueChartSeries.map((pt) => {
                const pct = Math.round((pt.kes / maxBar) * 100);
                return (
                  <div key={pt.day} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                    <span className="font-mono text-[10px] text-[#615F59] tabular-nums">
                      {Math.round(pt.kes / 1000)}k
                    </span>
                    <div
                      className="w-full max-w-[42px] rounded-t-lg bg-[#141413] hover:bg-[#D97706] transition-colors"
                      style={{ height: `${Math.max(12, pct)}%` }}
                    />
                    <span className="text-xs font-medium text-[#5C5A55]">{pt.day}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-4 bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Payment Method Breakdown
            </h3>
            <div className="space-y-3 text-sm">
              {[
                {
                  label: 'M-Pesa STK Push',
                  count: data.orders.filter((o) => o.payment.method === 'mpesa').length,
                  highlight: true,
                },
                {
                  label: 'Cash on Delivery',
                  count: data.orders.filter((o) => o.payment.method === 'cash_on_delivery').length,
                  highlight: false,
                },
                {
                  label: 'Card / Wallet',
                  count: data.orders.filter((o) => o.payment.method === 'card').length,
                  highlight: false,
                },
              ].map((row, idx, arr) => (
                <div
                  key={row.label}
                  className={cn(
                    'flex justify-between py-2',
                    idx < arr.length - 1 && 'border-b border-[#F0EDE6]',
                  )}
                >
                  <span>{row.label}</span>
                  <span
                    className={cn(
                      'font-mono font-semibold tabular-nums',
                      row.highlight ? 'text-[#15803D]' : 'text-[#141413]',
                    )}
                  >
                    {row.count} {row.count === 1 ? 'order' : 'orders'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Orders & M-Pesa Payment Monitoring
            </h3>
            <select
              aria-label="Filter orders by status"
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="rounded-lg border border-[#E6E4DF] px-3 py-1.5 text-xs bg-white"
            >
              <option value="all">All statuses</option>
              <option value="order_confirmed">Order Confirmed</option>
              <option value="restaurant_preparing">Preparing</option>
              <option value="order_ready">Ready</option>
              <option value="rider_assigned">Rider Assigned</option>
              <option value="out_for_delivery">Out for Delivery</option>
              <option value="delivered">Delivered</option>
            </select>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DF] text-xs text-[#615F59]">
                  <th className="py-2.5 px-3 font-medium">Order</th>
                  <th className="py-2.5 px-3 font-medium">Customer</th>
                  <th className="py-2.5 px-3 font-medium">Kitchen</th>
                  <th className="py-2.5 px-3 font-medium">Payment</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Total</th>
                  <th className="py-2.5 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] text-xs">
                {filteredOrders.map((ord) => (
                  <tr key={ord.id}>
                    <td className="py-3 px-3 font-mono font-semibold">{ord.orderNumber}</td>
                    <td className="py-3 px-3">{ord.customerName}</td>
                    <td className="py-3 px-3">{ord.restaurantName}</td>
                    <td className="py-3 px-3 font-mono">
                      {ord.payment.method.toUpperCase()} · {ord.payment.status}
                      {ord.payment.mpesaReceiptNumber ? ` (${ord.payment.mpesaReceiptNumber})` : ''}
                    </td>
                    <td className="py-3 px-3 font-medium">{ORDER_STAGE_META[ord.status].label}</td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums">
                      {formatKES(ord.totalKES)}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {ord.status !== 'delivered' && ord.status !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => advanceOrder(ord.id, 'delivered')}
                          className="px-2.5 py-1 rounded bg-[#141413] text-[#FAF9F6] text-[11px] font-semibold cursor-pointer"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'restaurants' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white border border-[#E6E4DF] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DF] text-xs text-[#615F59]">
                  <th className="py-3 px-4 font-medium">Restaurant</th>
                  <th className="py-3 px-4 font-medium">Estate</th>
                  <th className="py-3 px-4 font-medium text-right">Rating</th>
                  <th className="py-3 px-4 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] text-xs">
                {data.restaurants.map((rest) => (
                  <tr key={rest.id}>
                    <td className="py-3 px-4 font-semibold text-[#141413]">{rest.name}</td>
                    <td className="py-3 px-4 text-[#615F59]">{rest.estate}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {rest.rating.toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => toggleRestaurantOpen(rest.id, !rest.isOpen)}
                        className={cn(
                          'px-3 py-1 rounded-lg font-semibold cursor-pointer',
                          rest.isOpen
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-[#FEF2F2] text-[#B91C1C]',
                        )}
                      >
                        {rest.isOpen ? 'Open' : 'Paused'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-4 bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Active Categories ({data.categories.length - 1})
            </h3>
            <div className="divide-y divide-[#F0EDE6] text-xs">
              {data.categories
                .filter((c) => c.slug !== 'all')
                .map((c) => (
                  <div key={c.slug} className="py-2 flex justify-between">
                    <span className="font-medium text-[#141413]">{c.name}</span>
                    <span className="text-[#615F59]">{c.tagline}</span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'people' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Customers ({data.customers.length})
            </h3>
            <div className="divide-y divide-[#F0EDE6] text-xs">
              {data.customers.map((c) => (
                <div key={c.id} className="py-3 flex justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#141413]">{c.name}</p>
                    <p className="text-[#615F59]">
                      {c.defaultEstate} · {c.phone}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-semibold">{formatKES(c.totalSpentKES)}</p>
                    <p className="text-[#615F59]">
                      {c.orderCount} {c.orderCount === 1 ? 'order' : 'orders'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Rider Fleet ({data.riders.length})
            </h3>
            <div className="divide-y divide-[#F0EDE6] text-xs">
              {data.riders.map((r) => (
                <div key={r.id} className="py-3 flex justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#141413]">
                      {r.name} · {r.plateNumber}
                    </p>
                    <p className="text-[#615F59]">
                      {r.zone} · {r.completedDeliveries} trips
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <p className="font-semibold text-[#15803D]">
                      {formatKES(r.todayEarningsKES)} today
                    </p>
                    <p className="text-[#615F59]">{r.isOnline ? 'Online' : 'Offline'}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'zones_promos' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Kenyan Delivery Zone Fees (KES)
            </h3>
            <div className="divide-y divide-[#F0EDE6] text-xs">
              {data.zones.map((z) => (
                <div key={z.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-[#141413]">
                      {z.estate}, {z.county}
                    </p>
                    <p className="text-[#615F59]">{z.etaMinutes}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[#615F59]">KES</span>
                    <input
                      type="number"
                      aria-label={`Delivery fee for ${z.estate}`}
                      defaultValue={z.feeKES}
                      onBlur={(e) => updateZoneFee(z.id, Number(e.target.value))}
                      className="w-20 text-right rounded-lg border border-[#E6E4DF] px-2 py-1 font-mono tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Promotions & Discounts
            </h3>

            <form onSubmit={handleCreatePromo} className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Code (e.g. NAIROBI15)"
                value={newPromoCode}
                onChange={(e) => setNewPromoCode(e.target.value)}
                className="rounded-lg border border-[#E6E4DF] px-3 py-2 text-xs uppercase font-mono"
              />
              <input
                type="text"
                placeholder="Description"
                value={newPromoDesc}
                onChange={(e) => setNewPromoDesc(e.target.value)}
                className="rounded-lg border border-[#E6E4DF] px-3 py-2 text-xs"
              />
              <select
                aria-label="Promo discount type"
                value={newPromoType}
                onChange={(e) => setNewPromoType(e.target.value as 'percent' | 'fixed')}
                className="rounded-lg border border-[#E6E4DF] px-3 py-2 text-xs bg-white"
              >
                <option value="percent">Percent (%)</option>
                <option value="fixed">Fixed (KES)</option>
              </select>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={newPromoValue}
                  onChange={(e) => setNewPromoValue(e.target.value)}
                  className="w-20 rounded-lg border border-[#E6E4DF] px-2.5 py-2 text-xs font-mono"
                />
                <button
                  type="submit"
                  className="flex-1 rounded-lg bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#E5A00D]" />
                  Create
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#F0EDE6] text-xs">
              {data.promos.map((p) => (
                <div key={p.code} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-mono font-bold text-[#141413]">{p.code}</p>
                    <p className="text-[#615F59]">{p.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => togglePromo(p.code, !p.active)}
                    className={cn(
                      'px-2.5 py-1 rounded font-semibold cursor-pointer',
                      p.active
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-[#F2EFE9] text-[#615F59]',
                    )}
                  >
                    {p.active ? 'Active' : 'Paused'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
