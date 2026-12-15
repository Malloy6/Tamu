import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  Edit3,
  LogOut,
  Plus,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatKES, ORDER_STAGE_META } from '../shared/domain';
import type { FoodCategorySlug, MenuItem, OrderStatus } from '../shared/types';
import { cn } from '../utils/cn';
import { ImagePickerField } from './ImagePickerField';

const DISH_CATEGORIES: Array<Exclude<FoodCategorySlug, 'all'>> = [
  'burgers',
  'pizza',
  'chicken',
  'grilled',
  'platters',
  'african',
  'snacks',
  'drinks',
  'desserts',
  'healthy',
];

export function RestaurantPortal() {
  const {
    restaurants,
    menuItems,
    orders,
    portalSessions,
    clearPortalSession,
    refreshCatalog,
    upsertOrderInState,
    showToast,
  } = useApp();

  const session = portalSessions.restaurant;
  const partnerToken = session?.token || null;
  const lockedRestId = session?.user.role === 'restaurant' ? session.user.restaurantId : undefined;

  const [selectedRestId, setSelectedRestId] = useState(
    lockedRestId || restaurants[0]?.id || 'rest-nyama-ember',
  );
  const [tab, setTab] = useState<'orders' | 'menu' | 'history'>('orders');

  // Add / Edit Dish State
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [dishName, setDishName] = useState('');
  const [dishPrice, setDishPrice] = useState('1200');
  const [dishCategory, setDishCategory] = useState<Exclude<FoodCategorySlug, 'all'>>('grilled');
  const [dishPrepTime, setDishPrepTime] = useState('20');
  const [dishDesc, setDishDesc] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState(
    '/src/assets/images/dish_nyama_platter_1797331221184.jpg',
  );

  useEffect(() => {
    if (lockedRestId) {
      setSelectedRestId(lockedRestId);
    }
  }, [lockedRestId]);

  const restaurant = useMemo(
    () => restaurants.find((r) => r.id === selectedRestId) || restaurants[0],
    [restaurants, selectedRestId],
  );

  useEffect(() => {
    if (restaurant && !editingItem) {
      setDishImageUrl(restaurant.imageUrl);
      setDishCategory(restaurant.categories[0] || 'grilled');
    }
  }, [restaurant, editingItem]);

  const restaurantOrders = useMemo(
    () => orders.filter((o) => o.restaurantId === selectedRestId),
    [orders, selectedRestId],
  );

  const incomingOrders = useMemo(
    () =>
      restaurantOrders.filter(
        (o) =>
          o.status === 'order_confirmed' ||
          o.status === 'restaurant_preparing' ||
          o.status === 'order_ready' ||
          o.status === 'rider_assigned',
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

  const toggleKitchenOpen = async () => {
    if (!partnerToken || !restaurant) return;
    const res = await fetch('/api/restaurant/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerToken}`,
      },
      body: JSON.stringify({ isOpen: !restaurant.isOpen }),
    });
    if (res.ok) {
      await refreshCatalog();
      showToast(restaurant.isOpen ? 'Kitchen paused for new orders' : 'Kitchen is now Open');
    }
  };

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

  const startEditDish = (item: MenuItem) => {
    setEditingItem(item);
    setDishName(item.name);
    setDishPrice(String(item.priceKES));
    setDishCategory(item.category);
    setDishPrepTime(String(item.prepTimeMinutes));
    setDishDesc(item.description);
    setDishImageUrl(item.imageUrl);
  };

  const resetDishForm = () => {
    setEditingItem(null);
    setDishName('');
    setDishDesc('');
    setDishPrice('1200');
    setDishPrepTime('20');
    if (restaurant) {
      setDishImageUrl(restaurant.imageUrl);
      setDishCategory(restaurant.categories[0] || 'grilled');
    }
  };

  const handleSubmitDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partnerToken || !dishName.trim()) return;

    const payload = {
      restaurantId: selectedRestId,
      name: dishName.trim(),
      description: dishDesc.trim(),
      category: dishCategory,
      priceKES: Number(dishPrice) || 1200,
      prepTimeMinutes: Number(dishPrepTime) || 20,
      imageUrl: dishImageUrl.trim(),
    };

    const url = editingItem
      ? `/api/restaurant/menu/${editingItem.id}`
      : '/api/restaurant/menu';
    const method = editingItem ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${partnerToken}`,
      },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    if (!res.ok) {
      showToast(body.error || 'Could not save dish');
      return;
    }
    resetDishForm();
    await refreshCatalog();
    showToast(editingItem ? 'Menu dish updated' : 'New dish added to kitchen menu');
  };

  const handleDeleteDish = async (itemId: string, name: string) => {
    if (!partnerToken) return;
    const res = await fetch(`/api/restaurant/menu/${itemId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${partnerToken}` },
    });
    if (res.ok) {
      if (editingItem?.id === itemId) resetDishForm();
      await refreshCatalog();
      showToast(`Removed "${name}" from menu`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Partner Header */}
      <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#141413] text-[#E5A00D] flex items-center justify-center">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-[#615F59]">
              Signed in as {session?.user.name || 'Partner'} · {session?.user.email}
            </p>
            <h2 className="font-display text-xl font-bold text-[#141413]">
              {restaurant?.name} · {restaurant?.estate}
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={toggleKitchenOpen}
            className={cn(
              'px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-semibold cursor-pointer',
              restaurant?.isOpen
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : 'bg-[#FEF2F2] text-[#B91C1C]',
            )}
          >
            {restaurant?.isOpen ? 'Kitchen Open' : 'Kitchen Paused'}
          </button>

          {!lockedRestId && (
            <select
              aria-label="Select partner restaurant"
              value={selectedRestId}
              onChange={(e) => {
                setSelectedRestId(e.target.value);
                setEditingItem(null);
              }}
              className="rounded-xl border border-[#E6E4DF] bg-[#FAF9F6] px-3.5 py-2 min-h-[42px] text-xs font-semibold text-[#141413]"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.estate})
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => {
              clearPortalSession('restaurant');
              showToast('Signed out of Restaurant Portal');
            }}
            className="px-3 py-2 min-h-[42px] rounded-xl border border-[#E6E4DF] bg-white text-xs font-semibold text-[#5C5A55] hover:text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>

          <div className="flex items-center gap-1 p-1 bg-[#F2EFE9] rounded-xl">
            {(
              [
                ['orders', `Kitchen Queue (${incomingOrders.length})`],
                ['menu', `Menu (${restaurantMenu.length})`],
                ['history', 'Sales & History'],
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
                    {(ord.status === 'order_ready' || ord.status === 'rider_assigned') && (
                      <div className="w-full p-2.5 rounded-xl bg-[#FAF9F6] border border-[#E6E4DF] text-xs text-[#5C5A55]">
                        Ready for handoff ·{' '}
                        <strong className="text-[#141413]">
                          {ord.riderName
                            ? `${ord.riderName} (${ord.riderPlate})`
                            : 'Awaiting courier pickup'}
                        </strong>
                      </div>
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
            onSubmit={handleSubmitDish}
            className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#141413]">
                {editingItem ? `Edit Dish: ${editingItem.name}` : 'Add New Menu Dish'}
              </h3>
              {editingItem && (
                <button
                  type="button"
                  onClick={resetDishForm}
                  className="text-xs font-semibold text-[#615F59] inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Dish Name
                </label>
                <input
                  type="text"
                  required
                  value={dishName}
                  onChange={(e) => setDishName(e.target.value)}
                  placeholder="e.g. Swahili Coconut Chicken"
                  className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Category
                </label>
                <select
                  aria-label="Dish category"
                  value={dishCategory}
                  onChange={(e) =>
                    setDishCategory(e.target.value as Exclude<FoodCategorySlug, 'all'>)
                  }
                  className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs bg-white capitalize"
                >
                  {DISH_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Price (KES)
                </label>
                <input
                  type="number"
                  required
                  min={50}
                  value={dishPrice}
                  onChange={(e) => setDishPrice(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#141413] mb-1">
                  Prep Time (mins)
                </label>
                <input
                  type="number"
                  min={5}
                  value={dishPrepTime}
                  onChange={(e) => setDishPrepTime(e.target.value)}
                  className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#141413] mb-1">
                Description
              </label>
              <input
                type="text"
                value={dishDesc}
                onChange={(e) => setDishDesc(e.target.value)}
                placeholder="Short culinary note"
                className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
              />
            </div>

            <ImagePickerField
              value={dishImageUrl}
              onChange={setDishImageUrl}
              authToken={partnerToken}
              onError={(msg) => showToast(msg)}
            />

            <div className="flex justify-end">
              <button
                type="submit"
                className="h-10 px-5 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#E5A00D]" />
                <span>{editingItem ? 'Save Dish Changes' : 'Add Dish to Menu'}</span>
              </button>
            </div>
          </form>

          <div className="bg-white border border-[#E6E4DF] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DF] text-xs text-[#615F59]">
                  <th className="py-3 px-4 font-medium">Dish</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Price (KES)</th>
                  <th className="py-3 px-4 font-medium text-right">Availability</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] text-sm">
                {restaurantMenu.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-10 h-10 rounded-lg object-cover border border-[#E6E4DF]"
                        />
                        <div>
                          <p className="font-medium text-[#141413]">{item.name}</p>
                          <p className="text-[11px] text-[#615F59]">{item.prepTimeMinutes} min prep</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#615F59] capitalize">{item.category}</td>
                    <td className="py-3 px-4 text-right font-mono text-xs font-semibold tabular-nums">
                      {formatKES(item.priceKES)}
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
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditDish(item)}
                          aria-label={`Edit ${item.name}`}
                          className="p-2 rounded-lg border border-[#E6E4DF] text-[#141413] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDish(item.id, item.name)}
                          aria-label={`Delete ${item.name}`}
                          className="p-2 rounded-lg border border-[#FECACA] text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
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
