import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Edit3,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatKES, ORDER_STAGE_META } from '../shared/domain';
import type {
  CustomerRecord,
  DeliveryZone,
  FoodCategory,
  FoodCategorySlug,
  MenuItem,
  Order,
  OrderStatus,
  PromoCode,
  Restaurant,
  RiderProfile,
} from '../shared/types';
import { cn } from '../utils/cn';
import { ImagePickerField } from './ImagePickerField';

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
  menuItems: MenuItem[];
  categories: FoodCategory[];
  customers: CustomerRecord[];
  riders: RiderProfile[];
  promos: PromoCode[];
  zones: DeliveryZone[];
}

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

export function AdminDashboard() {
  const {
    portalSessions,
    clearPortalSession,
    refreshCatalog,
    upsertOrderInState,
    showToast,
  } = useApp();

  const adminToken = portalSessions.admin?.token || null;

  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'orders' | 'products' | 'restaurants' | 'people' | 'zones_promos'
  >('overview');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');

  // Product management state
  const [productSearch, setProductSearch] = useState('');
  const [productRestFilter, setProductRestFilter] = useState('all');
  const [editingProduct, setEditingProduct] = useState<MenuItem | null>(null);
  const [showProductForm, setShowProductForm] = useState(false);
  const [prodRestaurantId, setProdRestaurantId] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCategory, setProdCategory] = useState<Exclude<FoodCategorySlug, 'all'>>('grilled');
  const [prodPrice, setProdPrice] = useState('1250');
  const [prodOriginalPrice, setProdOriginalPrice] = useState('');
  const [prodPrepTime, setProdPrepTime] = useState('20');
  const [prodImageUrl, setProdImageUrl] = useState(
    '/src/assets/images/dish_nyama_platter_1797331221184.jpg',
  );
  const [prodBestSeller, setProdBestSeller] = useState(false);
  const [prodRecommended, setProdRecommended] = useState(true);
  const [prodSpecialOffer, setProdSpecialOffer] = useState(false);
  const [prodAvailable, setProdAvailable] = useState(true);

  // Restaurant management state
  const [showRestForm, setShowRestForm] = useState(false);
  const [editingRest, setEditingRest] = useState<Restaurant | null>(null);
  const [restName, setRestName] = useState('');
  const [restCuisine, setRestCuisine] = useState('');
  const [restEstate, setRestEstate] = useState('Kilimani');
  const [restCounty, setRestCounty] = useState('Nairobi');
  const [restAddress, setRestAddress] = useState('');
  const [restFee, setRestFee] = useState('150');
  const [restEta, setRestEta] = useState('25-35 min');
  const [restPromo, setRestPromo] = useState('');
  const [restDesc, setRestDesc] = useState('');
  const [restImageUrl, setRestImageUrl] = useState(
    '/src/assets/images/hero_nairobi_feast_1797331222680.jpg',
  );

  // Rider creation state
  const [newRiderName, setNewRiderName] = useState('');
  const [newRiderPhone, setNewRiderPhone] = useState('+254 712 555 210');
  const [newRiderPlate, setNewRiderPlate] = useState('');
  const [newRiderZone, setNewRiderZone] = useState('Kilimani · Westlands');
  const [newRiderVehicle, setNewRiderVehicle] = useState<'Motorbike' | 'Electric Bike'>('Motorbike');

  // Promo creation state
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoDesc, setNewPromoDesc] = useState('');
  const [newPromoType, setNewPromoType] = useState<'percent' | 'fixed'>('percent');
  const [newPromoValue, setNewPromoValue] = useState('15');

  const fetchOverview = useCallback(async (token: string) => {
    const res = await fetch('/api/admin/overview', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      clearPortalSession('admin');
      return;
    }
    if (res.ok) {
      const payload = (await res.json()) as AdminOverviewData;
      setData(payload);
      setProdRestaurantId((prev) => prev || payload.restaurants[0]?.id || '');
    }
  }, [clearPortalSession]);

  useEffect(() => {
    if (adminToken) {
      void fetchOverview(adminToken);
    }
  }, [adminToken, fetchOverview]);

  const filteredProducts = useMemo(() => {
    if (!data?.menuItems) return [];
    const q = productSearch.trim().toLowerCase();
    return data.menuItems.filter((m) => {
      if (productRestFilter !== 'all' && m.restaurantId !== productRestFilter) return false;
      if (q && !`${m.name} ${m.description} ${m.category}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data?.menuItems, productSearch, productRestFilter]);

  if (!adminToken || !data) {
    return <div className="h-64 bg-[#EDEAE2] rounded-2xl animate-pulse" />;
  }

  const openCreateProduct = () => {
    setEditingProduct(null);
    setProdRestaurantId(data.restaurants[0]?.id || '');
    setProdName('');
    setProdDesc('');
    setProdCategory('grilled');
    setProdPrice('1250');
    setProdOriginalPrice('');
    setProdPrepTime('20');
    setProdImageUrl('/src/assets/images/dish_nyama_platter_1797331221184.jpg');
    setProdBestSeller(false);
    setProdRecommended(true);
    setProdSpecialOffer(false);
    setProdAvailable(true);
    setShowProductForm(true);
  };

  const openEditProduct = (item: MenuItem) => {
    setEditingProduct(item);
    setProdRestaurantId(item.restaurantId);
    setProdName(item.name);
    setProdDesc(item.description);
    setProdCategory(item.category);
    setProdPrice(String(item.priceKES));
    setProdOriginalPrice(item.originalPriceKES ? String(item.originalPriceKES) : '');
    setProdPrepTime(String(item.prepTimeMinutes));
    setProdImageUrl(item.imageUrl);
    setProdBestSeller(Boolean(item.isBestSeller));
    setProdRecommended(Boolean(item.isRecommended));
    setProdSpecialOffer(Boolean(item.isSpecialOffer));
    setProdAvailable(item.isAvailable);
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodRestaurantId) return;
    const payload = {
      restaurantId: prodRestaurantId,
      name: prodName.trim(),
      description: prodDesc.trim(),
      category: prodCategory,
      priceKES: Number(prodPrice) || 500,
      originalPriceKES: prodOriginalPrice ? Number(prodOriginalPrice) : 0,
      prepTimeMinutes: Number(prodPrepTime) || 20,
      imageUrl: prodImageUrl.trim(),
      isBestSeller: prodBestSeller,
      isRecommended: prodRecommended,
      isSpecialOffer: prodSpecialOffer,
      isAvailable: prodAvailable,
    };

    const url = editingProduct
      ? `/api/admin/products/${editingProduct.id}`
      : '/api/admin/products';
    const method = editingProduct ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    if (!res.ok) {
      showToast(body.error || 'Could not save product');
      return;
    }
    setShowProductForm(false);
    setEditingProduct(null);
    await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
    showToast(editingProduct ? 'Product updated' : 'New product published');
  };

  const handleDeleteProduct = async (productId: string, name: string) => {
    const res = await fetch(`/api/admin/products/${productId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
      showToast(`Removed "${name}"`);
    }
  };

  const toggleProductAvailability = async (item: MenuItem) => {
    const res = await fetch(`/api/admin/products/${item.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    if (res.ok) {
      await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
      showToast(item.isAvailable ? 'Marked sold out' : 'Marked available');
    }
  };

  const openCreateRestaurant = () => {
    setEditingRest(null);
    setRestName('');
    setRestCuisine('');
    setRestEstate(data.zones[0]?.estate || 'Kilimani');
    setRestCounty(data.zones[0]?.county || 'Nairobi');
    setRestAddress('');
    setRestFee('150');
    setRestEta('25-35 min');
    setRestPromo('');
    setRestDesc('');
    setRestImageUrl('/src/assets/images/hero_nairobi_feast_1797331222680.jpg');
    setShowRestForm(true);
  };

  const openEditRestaurant = (rest: Restaurant) => {
    setEditingRest(rest);
    setRestName(rest.name);
    setRestCuisine(rest.cuisine);
    setRestEstate(rest.estate);
    setRestCounty(rest.county);
    setRestAddress(rest.address);
    setRestFee(String(rest.deliveryFeeKES));
    setRestEta(rest.etaMinutes);
    setRestPromo(rest.promoLabel || '');
    setRestDesc(rest.description);
    setRestImageUrl(rest.imageUrl);
    setShowRestForm(true);
  };

  const handleSaveRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restName.trim() || !restCuisine.trim()) return;
    const payload = {
      name: restName.trim(),
      cuisine: restCuisine.trim(),
      estate: restEstate.trim(),
      county: restCounty.trim(),
      address: restAddress.trim(),
      deliveryFeeKES: Number(restFee) || 150,
      etaMinutes: restEta.trim() || '25-35 min',
      promoLabel: restPromo.trim(),
      description: restDesc.trim(),
      imageUrl: restImageUrl.trim(),
    };
    const url = editingRest
      ? `/api/admin/restaurants/${editingRest.id}`
      : '/api/admin/restaurants';
    const method = editingRest ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const body = await res.json();
    if (!res.ok) {
      showToast(body.error || 'Could not save kitchen');
      return;
    }
    setShowRestForm(false);
    setEditingRest(null);
    await Promise.all([fetchOverview(adminToken), refreshCatalog()]);
    showToast(editingRest ? 'Kitchen updated' : 'New kitchen added');
  };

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

  const toggleRiderOnline = async (riderId: string, isOnline: boolean) => {
    const res = await fetch(`/api/admin/riders/${riderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isOnline }),
    });
    if (res.ok) {
      await fetchOverview(adminToken);
      showToast(isOnline ? 'Courier set Online' : 'Courier set Offline');
    }
  };

  const handleAddRider = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRiderName.trim() || !newRiderPlate.trim()) return;
    const res = await fetch('/api/admin/riders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: newRiderName.trim(),
        phone: newRiderPhone.trim(),
        plateNumber: newRiderPlate.trim(),
        zone: newRiderZone.trim(),
        vehicleType: newRiderVehicle,
      }),
    });
    if (res.ok) {
      setNewRiderName('');
      setNewRiderPlate('');
      await fetchOverview(adminToken);
      showToast('Courier added to fleet');
    }
  };

  const assignRiderToOrder = async (orderId: string, riderId: string) => {
    if (!riderId) return;
    const res = await fetch(`/api/admin/orders/${orderId}/assign-rider`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ riderId }),
    });
    if (res.ok) {
      const body = await res.json();
      upsertOrderInState(body.order);
      await fetchOverview(adminToken);
      showToast(`Assigned courier to ${body.order.orderNumber}`);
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

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex flex-wrap gap-1.5 p-1 bg-[#F2EFE9] rounded-xl">
            {(
              [
                ['overview', 'Analytics'],
                ['products', `Products (${data.menuItems.length})`],
                ['orders', `Orders & Dispatch (${data.orders.length})`],
                ['restaurants', `Kitchens (${data.restaurants.length})`],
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

          <button
            type="button"
            onClick={() => {
              clearPortalSession('admin');
              showToast('Signed out of Admin Console');
            }}
            className="px-3 py-2 min-h-[38px] rounded-xl border border-[#E6E4DF] bg-white text-xs font-semibold text-[#5C5A55] hover:text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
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

      {activeTab === 'products' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-[#8C8881] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search menu items..."
                  className="w-full rounded-xl border border-[#E6E4DF] pl-9 pr-3 py-2 text-xs"
                />
              </div>
              <select
                aria-label="Filter products by restaurant"
                value={productRestFilter}
                onChange={(e) => setProductRestFilter(e.target.value)}
                className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs bg-white"
              >
                <option value="all">All kitchens</option>
                {data.restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={openCreateProduct}
              className="h-10 px-4 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#E5A00D]" />
              <span>Post New Product</span>
            </button>
          </div>

          {showProductForm && (
            <form
              onSubmit={handleSaveProduct}
              className="bg-white border border-[#141413] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#141413]">
                  {editingProduct ? `Edit Product: ${editingProduct.name}` : 'Post New Product'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowProductForm(false)}
                  aria-label="Close product form"
                  className="p-1.5 rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Kitchen / Restaurant
                  </label>
                  <select
                    value={prodRestaurantId}
                    onChange={(e) => setProdRestaurantId(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs bg-white"
                  >
                    {data.restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.estate})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Product Name
                  </label>
                  <input
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="e.g. Zanzibar Spiced Prawns"
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Category
                  </label>
                  <select
                    value={prodCategory}
                    onChange={(e) =>
                      setProdCategory(e.target.value as Exclude<FoodCategorySlug, 'all'>)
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
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#141413] mb-1">
                    Original Price (KES, optional promo)
                  </label>
                  <input
                    type="number"
                    value={prodOriginalPrice}
                    onChange={(e) => setProdOriginalPrice(e.target.value)}
                    placeholder="Optional strikethrough price"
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
                    value={prodPrepTime}
                    onChange={(e) => setProdPrepTime(e.target.value)}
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
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Describe ingredients, preparation, and sides..."
                  className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
              </div>

              <ImagePickerField
                value={prodImageUrl}
                onChange={setProdImageUrl}
                authToken={adminToken}
                onError={(msg) => showToast(msg)}
              />

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#141413]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodAvailable}
                      onChange={(e) => setProdAvailable(e.target.checked)}
                    />
                    Available
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodBestSeller}
                      onChange={(e) => setProdBestSeller(e.target.checked)}
                    />
                    Best Seller
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodRecommended}
                      onChange={(e) => setProdRecommended(e.target.checked)}
                    />
                    Recommended
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prodSpecialOffer}
                      onChange={(e) => setProdSpecialOffer(e.target.checked)}
                    />
                    Special Offer
                  </label>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowProductForm(false)}
                    className="px-4 py-2 rounded-xl border border-[#E6E4DF] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-[#E5A00D] text-[#141413] text-xs font-bold cursor-pointer"
                  >
                    {editingProduct ? 'Save Changes' : 'Publish Product'}
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="bg-white border border-[#E6E4DF] rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E4DF] text-xs text-[#615F59]">
                  <th className="py-3 px-4 font-medium">Product</th>
                  <th className="py-3 px-4 font-medium">Kitchen</th>
                  <th className="py-3 px-4 font-medium">Category</th>
                  <th className="py-3 px-4 font-medium text-right">Price</th>
                  <th className="py-3 px-4 font-medium text-right">Availability</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6] text-xs">
                {filteredProducts.map((item) => {
                  const restName =
                    data.restaurants.find((r) => r.id === item.restaurantId)?.name || 'Kitchen';
                  return (
                    <tr key={item.id} className="hover:bg-[#FAF9F6]">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-11 h-11 rounded-lg object-cover border border-[#E6E4DF] shrink-0"
                          />
                          <div>
                            <p className="font-semibold text-[#141413]">{item.name}</p>
                            <p className="text-[11px] text-[#615F59] line-clamp-1 max-w-xs">
                              {item.description}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#5C5A55]">{restName}</td>
                      <td className="py-3 px-4 capitalize text-[#615F59]">{item.category}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                        {formatKES(item.priceKES)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleProductAvailability(item)}
                          className={cn(
                            'px-2.5 py-1 rounded-lg font-semibold cursor-pointer',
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
                            onClick={() => openEditProduct(item)}
                            aria-label={`Edit ${item.name}`}
                            className="p-2 rounded-lg border border-[#E6E4DF] text-[#141413] hover:bg-[#141413] hover:text-[#FAF9F6] cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(item.id, item.name)}
                            aria-label={`Delete ${item.name}`}
                            className="p-2 rounded-lg border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Orders, M-Pesa Monitoring & Dispatch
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
                  <th className="py-2.5 px-3 font-medium">Courier Dispatch</th>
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
                    <td className="py-3 px-3">
                      {ord.status !== 'delivered' && ord.status !== 'rejected' ? (
                        <select
                          aria-label={`Assign rider for ${ord.orderNumber}`}
                          value={ord.riderId || ''}
                          onChange={(e) => assignRiderToOrder(ord.id, e.target.value)}
                          className="rounded-lg border border-[#E6E4DF] px-2 py-1 text-[11px] bg-white"
                        >
                          <option value="">Assign courier...</option>
                          {data.riders.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name} ({r.isOnline ? 'Online' : 'Offline'})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[#615F59]">{ord.riderName || '—'}</span>
                      )}
                    </td>
                    <td className="py-3 px-3 font-mono">
                      {ord.payment.method.toUpperCase()} · {ord.payment.status}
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
        <div className="space-y-5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateRestaurant}
              className="h-10 px-4 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#E5A00D]" />
              <span>Add Partner Kitchen</span>
            </button>
          </div>

          {showRestForm && (
            <form
              onSubmit={handleSaveRestaurant}
              className="bg-white border border-[#141413] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-[#141413]">
                  {editingRest ? `Edit Kitchen: ${editingRest.name}` : 'Register Partner Kitchen'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRestForm(false)}
                  className="p-1.5 rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={restName}
                  onChange={(e) => setRestName(e.target.value)}
                  placeholder="Kitchen Name"
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={restCuisine}
                  onChange={(e) => setRestCuisine(e.target.value)}
                  placeholder="Cuisine (e.g. Coastal Grill)"
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  required
                  value={restEstate}
                  onChange={(e) => setRestEstate(e.target.value)}
                  placeholder="Estate (e.g. Kilimani)"
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={restAddress}
                  onChange={(e) => setRestAddress(e.target.value)}
                  placeholder="Street Address"
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  value={restFee}
                  onChange={(e) => setRestFee(e.target.value)}
                  placeholder="Delivery Fee (KES)"
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs font-mono"
                />
                <input
                  type="text"
                  value={restEta}
                  onChange={(e) => setRestEta(e.target.value)}
                  placeholder="ETA (e.g. 25-35 min)"
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                value={restPromo}
                onChange={(e) => setRestPromo(e.target.value)}
                placeholder="Promo badge (optional, e.g. 20% off platters)"
                className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={restDesc}
                onChange={(e) => setRestDesc(e.target.value)}
                placeholder="Kitchen description"
                className="w-full rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
              />
              <ImagePickerField
                label="Kitchen Cover Photo"
                value={restImageUrl}
                onChange={setRestImageUrl}
                authToken={adminToken}
                onError={(msg) => showToast(msg)}
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowRestForm(false)}
                  className="px-4 py-2 rounded-xl border border-[#E6E4DF] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#E5A00D] text-[#141413] text-xs font-bold cursor-pointer"
                >
                  {editingRest ? 'Save Kitchen' : 'Create Kitchen'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 bg-white border border-[#E6E4DF] rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E6E4DF] text-xs text-[#615F59]">
                    <th className="py-3 px-4 font-medium">Restaurant</th>
                    <th className="py-3 px-4 font-medium">Estate</th>
                    <th className="py-3 px-4 font-medium text-right">Fee</th>
                    <th className="py-3 px-4 font-medium text-right">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Edit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6] text-xs">
                  {data.restaurants.map((rest) => (
                    <tr key={rest.id}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={rest.imageUrl}
                            alt={rest.name}
                            className="w-9 h-9 rounded-lg object-cover border border-[#E6E4DF]"
                          />
                          <div>
                            <p className="font-semibold text-[#141413]">{rest.name}</p>
                            <p className="text-[11px] text-[#615F59]">{rest.cuisine}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-[#615F59]">{rest.estate}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatKES(rest.deliveryFeeKES)}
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
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditRestaurant(rest)}
                          aria-label={`Edit ${rest.name}`}
                          className="p-1.5 rounded-lg border border-[#E6E4DF] text-[#141413] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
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

          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#141413]">
              Rider Fleet ({data.riders.length})
            </h3>

            <form onSubmit={handleAddRider} className="grid grid-cols-2 gap-2 text-xs">
              <input
                type="text"
                placeholder="Courier Name"
                value={newRiderName}
                onChange={(e) => setNewRiderName(e.target.value)}
                className="rounded-lg border border-[#E6E4DF] px-2.5 py-2"
              />
              <input
                type="text"
                placeholder="Plate (e.g. KMFG 901A)"
                value={newRiderPlate}
                onChange={(e) => setNewRiderPlate(e.target.value)}
                className="rounded-lg border border-[#E6E4DF] px-2.5 py-2 uppercase font-mono"
              />
              <input
                type="text"
                placeholder="Zone"
                value={newRiderZone}
                onChange={(e) => setNewRiderZone(e.target.value)}
                className="rounded-lg border border-[#E6E4DF] px-2.5 py-2"
              />
              <div className="flex gap-1.5">
                <select
                  aria-label="Vehicle type"
                  value={newRiderVehicle}
                  onChange={(e) =>
                    setNewRiderVehicle(e.target.value as 'Motorbike' | 'Electric Bike')
                  }
                  className="flex-1 rounded-lg border border-[#E6E4DF] px-2 py-2 bg-white"
                >
                  <option value="Motorbike">Motorbike</option>
                  <option value="Electric Bike">Electric Bike</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-[#141413] text-[#FAF9F6] font-semibold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="divide-y divide-[#F0EDE6] text-xs">
              {data.riders.map((r) => (
                <div key={r.id} className="py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-[#141413]">
                      {r.name} · {r.plateNumber}
                    </p>
                    <p className="text-[#615F59]">
                      {r.zone} · {r.completedDeliveries} trips ·{' '}
                      <span className="font-mono text-[#15803D]">
                        {formatKES(r.todayEarningsKES)} today
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleRiderOnline(r.id, !r.isOnline)}
                    className={cn(
                      'px-2.5 py-1 rounded-lg font-semibold cursor-pointer',
                      r.isOnline
                        ? 'bg-[#DCFCE7] text-[#15803D]'
                        : 'bg-[#F2EFE9] text-[#615F59]',
                    )}
                  >
                    {r.isOnline ? 'Online' : 'Offline'}
                  </button>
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
