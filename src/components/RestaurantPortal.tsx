import React, { useEffect, useMemo, useState } from 'react';
import { Check, ChefHat, Plus, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatKES, ORDER_STAGE_META } from '../shared/domain';
import type { OrderStatus } from '../shared/types';
import { cn } from '../utils/cn';

export function RestaurantPortal() {
  const {
    restaurants,
    menuItems,
    orders,
    refreshCatalog,
    upsertOrderInState,
    showToast,
  } = useApp();

  const [selectedRestId, setSelectedRestId] = useState(
    restaurants[0]?.id || 'rest-nyama-ember',
  );
  const [partnerToken, setPartnerToken] = useState<string | null>(null);
  const [tab, setTab] = useState<'orders' | 'menu' | 'history'>('orders');

  const [newDishName, setNewDishName] = useState('');
  const [newDishPrice, setNewDishPrice] = useState('1200');
  const [newDishDesc, setNewDishDesc] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/auth/portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'restaurant', restaurantId: selectedRestId }),
      });
      if (res.ok && active) {
        const data = await res.json();
        setPartnerToken(data.token);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedRestId]);

  const restaurant = useMemo(
    () => restaurants.find((r) => r.id === selectedRestId) || restaurants[0],
    [restaurants, selectedRestId],
  );

  const restaurantOrders = useMemo(
    () => orders.filter((o) => o.restaurantId === selectedRestId),
    [orders, selectedRestId],
  );

  const incomingOrders = useMemo(
    () =>
      restaurantOrders.filter(
        (o) => o.status === 'order_confirmed' || o.status === 'restaurant_preparing',
      ),
    [restaurantOrders],
  );

  const restaurantMenu = useMemo(
    () => menuItems.filter((m) => m.restaurantId === selectedRestId),
    [menuItems, selectedRestId],
  );

  const totalSalesKES = useMemo(
    () =>
      restaurantOrders
        .filter((o) => o.status !== 'rejected')
        .reduce((sum, o) => sum + o.subtotalKES, 0),
    [restaurantOrders],
  );

  const updateOrderStatus = async (orderId: string, nextStatus: OrderStatus) => {
    if (!partnerToken) return;
    const res = await fetch(`/api/restaurant/orders/${orderId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerToken}`,
      },
      body: JSON.stringify({ nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not update order');
      return;
    }
    upsertOrderInState(data.order);
    const updatedStatus = data.order.status as OrderStatus;
    showToast(`Order ${data.order.orderNumber} updated to ${ORDER_STAGE_META[updatedStatus].label}`);
  };

  const toggleItemAvailability = async (itemId: string, nextAvailable: boolean) => {
    if (!partnerToken) return;
    const res = await fetch(`/api/restaurant/menu/${itemId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerToken}`,
      },
      body: JSON.stringify({ isAvailable: nextAvailable }),
    });
    if (res.ok) {
      await refreshCatalog();
      showToast(nextAvailable ? 'Dish marked available' : 'Dish marked sold out');
    }
  };

  const updateItemPrice = async (itemId: string, priceKES: number) => {
    if (!partnerToken || !Number.isFinite(priceKES) || priceKES < 50) return;
    const res = await fetch(`/api/restaurant/menu/${itemId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerToken}`,
      },
      body: JSON.stringify({ priceKES }),
    });
    if (res.ok) {
      await refreshCatalog();
      showToast('Menu price updated');
    }
  };

  const handleAddDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerToken || !newDishName.trim()) return;
    const res = await fetch('/api/restaurant/menu', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerToken}`,
      },
      body: JSON.stringify({
        restaurantId: selectedRestId,
        name: newDishName.trim(),
        description: newDishDesc.trim(),
        priceKES: Number(newDishPrice) || 1200,
      }),
    });
    if (res.ok) {
      setNewDishName('');
      setNewDishDesc('');
      await refreshCatalog();
      showToast('New dish added to kitchen menu');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Partner Header */}
      <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#141413] text-[#E5A00D] flex items-center justify-center">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-[#615F59]">Restaurant Partner Workspace</p>
            <h2 className="font-display text-xl font-bold text-[#141413]">
              {restaurant?.name} · {restaurant?.estate}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select partner restaurant"
            value={selectedRestId}
            onChange={(e) => setSelectedRestId(e.target.value)}
            className="rounded-xl border border-[#E6E4DF] bg-[#FAF9F6] px-3.5 py-2 min-h-[42px] text-xs font-semibold text-[#141413]"
          >
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.estate})
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-xl">
            {(
              [
                ['orders', `Kitchen Queue (${incomingOrders.length})`],
                ['menu', `Menu (${restaurantMenu.length})`],
                ['history', `Sales & History`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cn(
                  'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer',
                  tab === id ? 'bg-white text-[#141413] shadow-xs' : 'text-[#615F59]',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Active Kitchen Tickets</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#141413] tabular-nums">
            {incomingOrders.length}
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Total Kitchen Orders</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#141413] tabular-nums">
            {restaurantOrders.length}
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Gross Dish Sales</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#141413] tabular-nums">
            {formatKES(totalSalesKES)}
          </p>
        </div>
        <div className="bg-white border border-[#E6E4DF] rounded-xl p-4">
          <p className="text-xs text-[#615F59]">Available Dishes</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#15803D] tabular-nums">
            {restaurantMenu.filter((m) => m.isAvailable).length} / {restaurantMenu.length}
          </p>
        </div>
      </div>

      {tab === 'orders' && (
        <div className="space-y-4">
          {incomingOrders.length === 0 ? (
            <div className="bg-white border border-[#E6E4DF] rounded-2xl p-10 text-center">
              <p className="font-display text-base font-semibold text-[#141413]">
                No pending kitchen tickets right now
              </p>
              <p className="text-xs text-[#615F59] mt-1">
                New customer orders for {restaurant?.name} appear here instantaneously.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {incomingOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-white border border-[#E6E4DF] rounded-2xl p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-mono text-xs font-semibold text-[#B45309]">
                          {ord.orderNumber} · {ORDER_STAGE_META[ord.status].label}
                        </p>
                        <h3 className="font-display text-lg font-bold text-[#141413] mt-0.5">
                          {ord.customerName}
                        </h3>
                        <p className="text-xs text-[#615F59]">
                          {ord.deliveryAddress.estate} · {ord.payment.method.toUpperCase()} ({ord.payment.status})
                        </p>
                      </div>
                      <span className="font-mono text-base font-bold text-[#141413] tabular-nums">
                        {formatKES(ord.subtotalKES)}
                      </span>
                    </div>

                    <div className="border-t border-[#F0EDE6] pt-3 space-y-1.5">
                      {ord.items.map((item, i) => (
                        <div key={i} className="text-sm text-[#141413]">
                          <span className="font-semibold">
                            {item.quantity}× {item.name}
                          </span>{' '}
                          <span className="text-xs text-[#615F59]">({item.sizeName})</span>
                          {item.specialInstructions && (
                            <p className="text-xs text-[#B45309]">Note: {item.specialInstructions}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 pt-2">
                    {ord.status === 'order_confirmed' && (
                      <>
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(ord.id, 'restaurant_preparing')}
                          className="flex-1 h-11 px-4 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4 text-[#E5A00D]" />
                          <span>Accept & Start Preparing</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateOrderStatus(ord.id, 'rejected')}
                          className="h-11 px-3.5 rounded-xl border border-[#FECACA] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-4 h-4" />
                          <span>Reject</span>
                        </button>
                      </>
                    )}
                    {ord.status === 'restaurant_preparing' && (
                      <button
                        type="button"
                        onClick={() => updateOrderStatus(ord.id, 'order_ready')}
                        className="w-full h-11 px-4 rounded-xl bg-[#E5A00D] text-[#141413] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Mark Order Ready & Dispatch Rider</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'menu' && (
        <div className="space-y-6">
          <form
            onSubmit={handleAddDish}
            className="bg-white border border-[#E6E4DF] rounded-2xl p-5 grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold text-[#141413] mb-1">
                New Dish Name
              </label>
              <input
                type="text"
                value={newDishName}
                onChange={(e) => setNewDishName(e.target.value)}
                placeholder="e.g. Swahili Coconut Chicken"
                className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#141413] mb-1">
                Price (KES)
              </label>
              <input
                type="number"
                value={newDishPrice}
                onChange={(e) => setNewDishPrice(e.target.value)}
                className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#141413] mb-1">
                Description
              </label>
              <input
                type="text"
                value={newDishDesc}
                onChange={(e) => setNewDishDesc(e.target.value)}
                placeholder="Short culinary note"
                className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="h-10 px-4 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#E5A00D]" />
              <span>Add Dish</span>
            </button>
          </form>

          <div className="bg-white border border-[#E6E4DF] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DF] text-xs text-[#615F59]">
                  <th className="py-3 px-4 font-medium">Dish</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Price (KES)</th>
                  <th className="py-3 px-4 font-medium text-right">Availability</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] text-sm">
                {restaurantMenu.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4 font-medium text-[#141413]">{item.name}</td>
                    <td className="py-3 px-4 text-xs text-[#615F59] capitalize">{item.category}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-mono text-xs text-[#615F59]">KES</span>
                        <input
                          type="number"
                          aria-label={`Price for ${item.name}`}
                          defaultValue={item.priceKES}
                          onBlur={(e) => updateItemPrice(item.id, Number(e.target.value))}
                          className="w-24 text-right rounded-lg border border-[#E6E4DF] px-2 py-1 font-mono text-xs tabular-nums"
                        />
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => toggleItemAvailability(item.id, !item.isAvailable)}
                        className={cn(
                          'px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer',
                          item.isAvailable
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-[#FEF2F2] text-[#B91C1C]',
                        )}
                      >
                        {item.isAvailable ? 'Available' : 'Sold out'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="bg-white border border-[#E6E4DF] rounded-2xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6E4DF] text-xs text-[#615F59]">
                <th className="py-3 px-4 font-medium">Order</th>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Estate</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6] text-sm">
              {restaurantOrders.map((ord) => (
                <tr key={ord.id}>
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-[#141413]">
                    {ord.orderNumber}
                  </td>
                  <td className="py-3 px-4">{ord.customerName}</td>
                  <td className="py-3 px-4 text-xs text-[#615F59]">{ord.deliveryAddress.estate}</td>
                  <td className="py-3 px-4 text-xs font-medium text-[#141413]">
                    {ORDER_STAGE_META[ord.status].label}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {formatKES(ord.subtotalKES)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
