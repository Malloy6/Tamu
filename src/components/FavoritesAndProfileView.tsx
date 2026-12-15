import React, { useState } from 'react';
import {
  Bell,
  HelpCircle,
  LogIn,
  LogOut,
  MapPin,
  Plus,
  ShieldCheck,
  Smartphone,
  Store,
  Trash2,
  Truck,
  User,
} from 'lucide-react';
import { useApp, type PortalTab } from '../context/AppContext';
import { formatKES, normalizeKenyanPhone } from '../shared/domain';
import type { LatLngCoords } from '../shared/types';
import { cn } from '../utils/cn';
import { MenuItemCard, RestaurantCard } from './Cards';
import { PreciseLocationPicker } from './MapsComponents';

export function FavoritesView() {
  const {
    restaurants,
    menuItems,
    favoriteRestaurantIds,
    favoriteMenuItemIds,
    setActiveSection,
  } = useApp();

  const favRestaurants = restaurants.filter((r) => favoriteRestaurantIds.includes(r.id));
  const favItems = menuItems.filter((m) => favoriteMenuItemIds.includes(m.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-10 pb-24 md:pb-14">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#141413]">
          Saved favorites
        </h1>
        <p className="text-sm text-[#615F59] mt-1">
          Your go-to Nairobi kitchens and most-craved dishes for instant reordering.
        </p>
      </div>

      {favRestaurants.length === 0 && favItems.length === 0 ? (
        <div className="bg-white border border-[#E6E4DF] rounded-2xl p-12 text-center max-w-lg mx-auto">
          <h2 className="font-display text-lg font-semibold text-[#141413]">
            Nothing saved yet
          </h2>
          <p className="mt-1.5 text-sm text-[#615F59]">
            Tap the heart icon on any kitchen or dish to keep it handy here.
          </p>
          <button
            type="button"
            onClick={() => setActiveSection('explore')}
            className="mt-4 px-5 py-2.5 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
          >
            Explore kitchens
          </button>
        </div>
      ) : (
        <>
          {favRestaurants.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#141413]">
                Favorite kitchens ({favRestaurants.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {favRestaurants.map((rest) => (
                  <RestaurantCard key={rest.id} restaurant={rest} />
                ))}
              </div>
            </section>
          )}

          {favItems.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-display text-xl font-bold text-[#141413]">
                Favorite meals ({favItems.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {favItems.map((item) => (
                  <MenuItemCard
                    key={item.id}
                    item={item}
                    restaurantName={
                      restaurants.find((r) => r.id === item.restaurantId)?.name
                    }
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function ProfileView() {
  const {
    authUser,
    authToken,
    setSession,
    setPortalSession,
    savedAddresses,
    addSavedAddress,
    removeSavedAddress,
    setDefaultAddress,
    zones,
    defaultMpesaPhone,
    setDefaultMpesaPhone,
    notifPrefs,
    setNotifPrefs,
    orders,
    setTrackedOrderId,
    setActiveSection,
    setActivePortal,
    showToast,
  } = useApp();

  const [newAddrLabel, setNewAddrLabel] = useState('');
  const [newAddrZoneId, setNewAddrZoneId] = useState(zones[0]?.id || 'z-kilimani');
  const [newAddrStreet, setNewAddrStreet] = useState('');
  const [newAddrCoords, setNewAddrCoords] = useState<LatLngCoords>(
    zones[0]?.coordinates || { lat: -1.2898, lng: 36.7879 },
  );
  const [newAddrPlaceId, setNewAddrPlaceId] = useState<string | undefined>(undefined);
  const [showPinPicker, setShowPinPicker] = useState(false);
  const [mpesaDraft, setMpesaDraft] = useState(defaultMpesaPhone);

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authName, setAuthName] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [authPhone, setAuthPhone] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const openPortal = (portal: PortalTab) => {
    setActivePortal(portal);
    setActiveSection('portals');
  };

  const handleAddAddress = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAddrLabel.trim() || !newAddrStreet.trim()) return;
    const z = zones.find((x) => x.id === newAddrZoneId) || zones[0];
    addSavedAddress({
      label: newAddrLabel.trim(),
      county: z.county,
      town: z.town,
      estate: z.estate,
      streetDetails: newAddrStreet.trim(),
      coordinates: newAddrCoords,
      placeId: newAddrPlaceId,
      isDefault: savedAddresses.length === 0,
    });
    setNewAddrLabel('');
    setNewAddrStreet('');
    setNewAddrPlaceId(undefined);
    setShowPinPicker(false);
    showToast('Delivery address with GPS pin saved');
  };

  const handleSaveMpesa = (e: React.FormEvent) => {
    e.preventDefault();
    const check = normalizeKenyanPhone(mpesaDraft);
    if (!check.valid) {
      showToast(check.error || 'Invalid Kenyan phone number');
      return;
    }
    setDefaultMpesaPhone(check.formatted);
    setMpesaDraft(check.formatted);
    showToast('Default M-Pesa number updated');
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const endpoint = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: authName,
          email: authEmail,
          phone: authPhone,
          password: authPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Authentication failed.');
      const userRole = data.user?.role;
      setAuthPassword('');
      if (userRole === 'restaurant' || userRole === 'rider' || userRole === 'admin') {
        setPortalSession(userRole, { user: data.user, token: data.token });
        setActivePortal(userRole);
        setActiveSection('portals');
        showToast(`Signed in as ${data.user.name}`);
      } else {
        setSession(data.user, data.token);
        showToast(`Signed in as ${data.user.name}`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8 pb-24 md:pb-14">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#141413]">
            Account & preferences
          </h1>
          <p className="text-sm text-[#615F59] mt-1">
            Manage delivery addresses, M-Pesa preferences, notifications, and operator portals.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => openPortal('restaurant')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white border border-[#E6E4DF] text-xs font-semibold text-[#141413] hover:border-[#141413] cursor-pointer"
          >
            <Store className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Restaurant Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => openPortal('rider')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white border border-[#E6E4DF] text-xs font-semibold text-[#141413] hover:border-[#141413] cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Rider Dashboard</span>
          </button>
          <button
            type="button"
            onClick={() => openPortal('admin')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#E5A00D]" />
            <span>Admin Console</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Customer Info, Auth, Payment, Notifications */}
        <div className="lg:col-span-5 space-y-6">
          {/* Customer Profile Card */}
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-xl bg-[#141413] text-[#E5A00D] flex items-center justify-center">
                  <User className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#141413]">
                    {authUser?.name || 'Guest Customer'}
                  </h2>
                  <p className="text-xs text-[#615F59]">
                    {authUser ? `${authUser.email} · ${authUser.phone}` : 'Browsing as guest'}
                  </p>
                </div>
              </div>
              {authToken && (
                <button
                  type="button"
                  onClick={() => {
                    setSession(null, null);
                    showToast('Signed out of customer account');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#E6E4DF] text-xs font-semibold text-[#5C5A55] hover:text-[#141413] inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>

            {/* Sign In / Switch Account Form */}
            <form onSubmit={handleAuthSubmit} className="pt-4 border-t border-[#F0EDE6] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#141413] flex items-center gap-1.5">
                  <LogIn className="w-3.5 h-3.5 text-[#D97706]" />
                  {authMode === 'login' ? 'Sign in to your account' : 'Create new account'}
                </span>
                <button
                  type="button"
                  onClick={() => setAuthMode((m) => (m === 'login' ? 'register' : 'login'))}
                  className="text-xs font-semibold text-[#B45309] cursor-pointer"
                >
                  {authMode === 'login' ? 'Create account' : 'Use existing'}
                </button>
              </div>

              {authError && <p className="text-xs text-[#B91C1C]">{authError}</p>}

              {authMode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Full name"
                    value={authName}
                    onChange={(e) => setAuthName(e.target.value)}
                    className="rounded-lg border border-[#E6E4DF] px-3 py-2 text-xs"
                  />
                  <input
                    type="tel"
                    placeholder="+254 712 345 678"
                    value={authPhone}
                    onChange={(e) => setAuthPhone(e.target.value)}
                    className="rounded-lg border border-[#E6E4DF] px-3 py-2 text-xs font-mono"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="email"
                  placeholder="Email address"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="rounded-lg border border-[#E6E4DF] px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  placeholder="Password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="rounded-lg border border-[#E6E4DF] px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
              >
                {authMode === 'login' ? 'Sign in' : 'Create account'}
              </button>
            </form>
          </div>

          {/* Payment Preferences */}
          <form
            onSubmit={handleSaveMpesa}
            className="bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-3"
          >
            <h2 className="font-display text-base font-bold text-[#141413] flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#D97706]" />
              <span>Payment preferences</span>
            </h2>
            <p className="text-xs text-[#615F59]">
              Default Safaricom M-Pesa number prefilled during checkout.
            </p>
            <div className="flex gap-2">
              <input
                type="tel"
                aria-label="Default M-Pesa phone number"
                value={mpesaDraft}
                onChange={(e) => setMpesaDraft(e.target.value)}
                className="flex-1 rounded-xl border border-[#E6E4DF] px-3.5 py-2 text-sm font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>

          {/* Notifications & Settings */}
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#141413] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#D97706]" />
              <span>Notifications & alerts</span>
            </h2>
            {(
              [
                ['orderUpdates', 'Live kitchen & rider milestones'],
                ['mpesaReceipts', 'Instant M-Pesa STK receipts'],
                ['curatedOffers', 'Weekly Nairobi chef specials'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center justify-between py-2 text-sm text-[#141413] cursor-pointer"
              >
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={notifPrefs[key]}
                  onChange={(e) =>
                    setNotifPrefs({ ...notifPrefs, [key]: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#141413]"
                />
              </label>
            ))}
          </div>
        </div>

        {/* Right Column: Saved Addresses, Order History, Help & Support */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#141413] flex items-center gap-2">
              <MapPin className="w-4 h-4 text-[#D97706]" />
              <span>Saved Kenyan delivery addresses</span>
            </h2>

            <div className="divide-y divide-[#F0EDE6]">
              {savedAddresses.map((addr) => (
                <div key={addr.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#141413]">
                      {addr.label}{' '}
                      {addr.isDefault && (
                        <span className="text-xs font-medium text-[#B45309]">· Default</span>
                      )}
                    </p>
                    <p className="text-xs text-[#615F59]">
                      {addr.estate}, {addr.county} — {addr.streetDetails}
                      {addr.coordinates && (
                        <span className="ml-2 font-mono text-[10px] text-[#8C8881]">
                          ({addr.coordinates.lat.toFixed(4)}, {addr.coordinates.lng.toFixed(4)})
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={() => setDefaultAddress(addr.id)}
                        className="text-xs font-semibold text-[#141413] underline cursor-pointer"
                      >
                        Set default
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeSavedAddress(addr.id)}
                      aria-label={`Remove ${addr.label}`}
                      className="p-2 text-[#8C8881] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddAddress} className="pt-3 border-t border-[#F0EDE6] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#141413]">
                  Add address & exact pin
                </span>
                <button
                  type="button"
                  onClick={() => setShowPinPicker((s) => !s)}
                  className="text-xs font-semibold text-[#B45309] underline cursor-pointer"
                >
                  {showPinPicker ? 'Hide map pin picker' : 'Set GPS / map pin'}
                </button>
              </div>

              {showPinPicker && (
                <PreciseLocationPicker
                  value={newAddrCoords}
                  zones={zones}
                  heightClassName="h-[190px]"
                  onSelect={(sel) => {
                    setNewAddrCoords(sel.coordinates);
                    if (sel.streetDetails) setNewAddrStreet(sel.streetDetails);
                    if (sel.placeId) setNewAddrPlaceId(sel.placeId);
                    if (sel.matchedZone) setNewAddrZoneId(sel.matchedZone.id);
                  }}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  placeholder="Label (e.g. Studio)"
                  value={newAddrLabel}
                  onChange={(e) => setNewAddrLabel(e.target.value)}
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                />
                <select
                  aria-label="Address estate"
                  value={newAddrZoneId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setNewAddrZoneId(id);
                    const z = zones.find((x) => x.id === id);
                    if (z?.coordinates) setNewAddrCoords(z.coordinates);
                  }}
                  className="rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs bg-white"
                >
                  {zones.map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.estate}, {z.county}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Street & Apt"
                    value={newAddrStreet}
                    onChange={(e) => setNewAddrStreet(e.target.value)}
                    className="flex-1 rounded-xl border border-[#E6E4DF] px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    aria-label="Add delivery address"
                    className="px-3 py-2 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Order History */}
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-[#141413]">
              Recent order history
            </h2>
            <div className="divide-y divide-[#F0EDE6]">
              {orders.slice(0, 5).map((ord) => (
                <div key={ord.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#141413]">
                      {ord.orderNumber} · {ord.restaurantName}
                    </p>
                    <p className="text-xs text-[#615F59] tabular-nums">
                      {ord.items.length} item(s) · {formatKES(ord.totalKES)} ·{' '}
                      {new Date(ord.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackedOrderId(ord.id);
                      setActiveSection('orders');
                    }}
                    className="px-3 py-1.5 rounded-lg border border-[#E6E4DF] text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-[#FAF9F6] transition-colors cursor-pointer"
                  >
                    View
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Support & Help */}
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-[#141413] flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#D97706]" />
              <span>Support & help</span>
            </h2>
            <p className="text-xs text-[#5C5A55] leading-relaxed">
              Need assistance with an M-Pesa transaction or active Nairobi delivery? Reach Tamu Dispatch Support 24/7 at{' '}
              <span className="font-mono font-semibold text-[#141413]">+254 700 450 900</span> or{' '}
              <span className="font-semibold text-[#141413]">care@tamu.co.ke</span>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
