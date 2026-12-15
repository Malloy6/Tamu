import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  LocateFixed,
  LogOut,
  MapPin,
  Navigation,
  Phone,
  Power,
  RefreshCw,
  Truck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatKES, ORDER_STAGE_META } from '../shared/domain';
import type { LatLngCoords, Order, OrderStatus, RiderProfile } from '../shared/types';
import { cn } from '../utils/cn';
import { DeliveryRouteMap } from './MapsComponents';

const RIDERS_LIST = [
  { id: 'rider-samuel', label: 'Samuel Kamau · KMFG 482J' },
  { id: 'rider-grace', label: 'Grace Wanjiku · KMGE 119L' },
  { id: 'rider-brian', label: 'Brian Ochieng · KMDQ 774M' },
];

export function RiderPortal() {
  const {
    portalSessions,
    clearPortalSession,
    upsertOrderInState,
    showToast,
  } = useApp();
  const session = portalSessions.rider;
  const riderToken = session?.token || null;
  const lockedRiderId = session?.user.role === 'rider' ? session.user.riderId : undefined;

  const [selectedRiderId, setSelectedRiderId] = useState(
    lockedRiderId || RIDERS_LIST[0].id,
  );
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [assignedOrders, setAssignedOrders] = useState<Order[]>([]);
  const [navOrderId, setNavOrderId] = useState<string | null>(null);
  const [updatingLoc, setUpdatingLoc] = useState(false);

  const loadDashboard = useCallback(async (token: string, rId: string) => {
    const res = await fetch(`/api/rider/dashboard?riderId=${encodeURIComponent(rId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 401) {
      clearPortalSession('rider');
      return;
    }
    if (res.ok) {
      const data = await res.json();
      setRider(data.rider);
      const list = (data.orders || []) as Order[];
      setAssignedOrders(list);
      setNavOrderId((prev) => prev || list.find((o) => o.status !== 'delivered')?.id || null);
    }
  }, [clearPortalSession]);

  useEffect(() => {
    if (lockedRiderId) {
      setSelectedRiderId(lockedRiderId);
    }
  }, [lockedRiderId]);

  useEffect(() => {
    if (!riderToken) return;
    void loadDashboard(riderToken, selectedRiderId);
  }, [riderToken, selectedRiderId, loadDashboard]);

  const toggleOnlineStatus = async () => {
    if (!riderToken || !rider) return;
    const res = await fetch('/api/rider/status', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${riderToken}`,
      },
      body: JSON.stringify({ riderId: rider.id, isOnline: !rider.isOnline }),
    });
    if (res.ok) {
      const data = await res.json();
      setRider(data.rider);
      showToast(data.rider.isOnline ? 'You are Online for dispatches' : 'You are now Offline');
    }
  };

  const claimOrder = async (orderId: string) => {
    if (!riderToken) return;
    const res = await fetch(`/api/rider/orders/${orderId}/claim`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${riderToken}`,
      },
      body: JSON.stringify({ riderId: selectedRiderId }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not claim order');
      return;
    }
    upsertOrderInState(data.order);
    await loadDashboard(riderToken, selectedRiderId);
    setNavOrderId(data.order.id);
    showToast(`Claimed ${data.order.orderNumber}`);
  };

  const advanceDelivery = async (orderId: string, nextStatus: OrderStatus) => {
    if (!riderToken) return;
    const res = await fetch(`/api/rider/orders/${orderId}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${riderToken}`,
      },
      body: JSON.stringify({ nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not update delivery');
      return;
    }
    upsertOrderInState(data.order);
    if (data.rider) setRider(data.rider);
    await loadDashboard(riderToken, selectedRiderId);
    showToast(`Delivery marked: ${ORDER_STAGE_META[nextStatus].label}`);
  };

  const pushRiderCoords = async (coords: LatLngCoords) => {
    if (!riderToken) return;
    setUpdatingLoc(true);
    try {
      const res = await fetch('/api/rider/location', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${riderToken}`,
        },
        body: JSON.stringify({
          riderId: selectedRiderId,
          lat: coords.lat,
          lng: coords.lng,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.rider) setRider(data.rider);
        for (const o of (data.updatedOrders || []) as Order[]) {
          upsertOrderInState(o);
        }
        await loadDashboard(riderToken, selectedRiderId);
        showToast('Live GPS coordinates broadcast to customer');
      }
    } finally {
      setUpdatingLoc(false);
    }
  };

  const handleShareGps = (ord: Order) => {
    const dropoff = ord.dropoffCoordinates || { lat: -1.2889, lng: 36.7988 };
    const current = ord.riderCoordinates || ord.pickupCoordinates || { lat: -1.2921, lng: 36.7885 };

    if (!navigator.geolocation) {
      // Step 35% closer toward drop-off if device GPS unavailable
      void pushRiderCoords({
        lat: current.lat + (dropoff.lat - current.lat) * 0.35,
        lng: current.lng + (dropoff.lng - current.lng) * 0.35,
      });
      return;
    }

    setUpdatingLoc(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void pushRiderCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        // Fallback: step 35% closer toward drop-off along corridor
        void pushRiderCoords({
          lat: current.lat + (dropoff.lat - current.lat) * 0.35,
          lng: current.lng + (dropoff.lng - current.lng) * 0.35,
        });
      },
      { enableHighAccuracy: true, timeout: 6000 },
    );
  };

  const activeDeliveries = assignedOrders.filter(
    (o) => o.status !== 'delivered' && o.status !== 'rejected',
  );
  const completedDeliveries = assignedOrders.filter((o) => o.status === 'delivered');

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Rider Header & Earnings */}
      <div className="bg-[#141413] text-[#FAF9F6] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#E5A00D] text-[#141413] flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs text-[#A8A49C]">
                {rider?.plateNumber || 'Courier'} · {rider?.isOnline ? 'Online & Dispatchable' : 'Offline'} · {session?.user.email}
              </p>
              <h2 className="font-display text-xl font-bold">
                {rider?.name || session?.user.name || 'Courier'} · {rider?.zone || 'Nairobi'}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={toggleOnlineStatus}
              className={cn(
                'px-3.5 py-2 min-h-[44px] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer',
                rider?.isOnline
                  ? 'bg-[#15803D] text-white'
                  : 'bg-[#272725] text-[#D6D3CD] border border-[#3F3E3A]',
              )}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{rider?.isOnline ? 'Online' : 'Offline'}</span>
            </button>

            <button
              type="button"
              onClick={() => riderToken && void loadDashboard(riderToken, selectedRiderId)}
              aria-label="Refresh dispatch queue"
              className="px-3 py-2 min-h-[44px] rounded-xl bg-[#272725] border border-[#3F3E3A] text-xs font-semibold text-[#FAF9F6] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#E5A00D]" />
              <span>Refresh</span>
            </button>

            {!lockedRiderId && (
              <select
                aria-label="Select courier profile"
                value={selectedRiderId}
                onChange={(e) => setSelectedRiderId(e.target.value)}
                className="rounded-xl bg-[#272725] border border-[#3F3E3A] px-3.5 py-2 min-h-[44px] text-xs font-semibold text-[#FAF9F6]"
              >
                {RIDERS_LIST.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => {
                clearPortalSession('rider');
                showToast('Signed out of Rider Portal');
              }}
              className="px-3 py-2 min-h-[44px] rounded-xl bg-[#272725] border border-[#3F3E3A] text-xs font-semibold text-[#D6D3CD] hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-4 pt-3 border-t border-[#2D2C29]">
          <div>
            <p className="text-xs text-[#A8A49C]">Today’s Earnings</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-[#E5A00D] tabular-nums">
              {formatKES(rider?.todayEarningsKES || 0)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#A8A49C]">Total Trips</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-bold tabular-nums">
              {rider?.completedDeliveries || 0}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#A8A49C]">Rating</p>
            <p className="mt-1 font-mono text-lg sm:text-2xl font-bold tabular-nums">
              {(rider?.rating || 4.9).toFixed(2)} ★
            </p>
          </div>
        </div>
      </div>

      {/* Active Assigned & Ready Deliveries */}
      <div className="space-y-4">
        <h3 className="font-display text-lg font-bold text-[#141413]">
          Active dispatches & pickups ({activeDeliveries.length})
        </h3>

        {activeDeliveries.length === 0 ? (
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-8 text-center">
            <p className="font-display text-base font-semibold text-[#141413]">
              No active dispatches in queue
            </p>
            <p className="text-xs text-[#615F59] mt-1">
              Orders marked “Order Ready” by kitchens appear here for immediate pickup.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6">
            {activeDeliveries.map((ord) => {
              const showMap = navOrderId === ord.id;
              const isUnclaimed = !ord.riderId;
              return (
                <div
                  key={ord.id}
                  className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-mono text-xs font-semibold text-[#B45309]">
                        {ord.orderNumber} · {ORDER_STAGE_META[ord.status].label}
                      </p>
                      <h4 className="font-display text-lg font-bold text-[#141413] mt-0.5">
                        {ord.restaurantName} → {ord.deliveryAddress.estate}
                      </h4>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#15803D] tabular-nums">
                      +{formatKES(Math.max(120, Math.round(ord.deliveryFeeKES * 0.85)))} payout
                    </span>
                  </div>

                  <div className="bg-[#FAF9F6] border border-[#E6E4DF] rounded-xl p-3.5 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-[#141413] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-[#141413]">
                          Pickup: {ord.restaurantName} ({ord.restaurantEstate})
                        </p>
                        <p className="text-[#5C5A55] mt-1">
                          Drop-off: {ord.customerName} — {ord.deliveryAddress.streetDetails}
                        </p>
                        <p className="text-[#B45309] mt-1">Note: {ord.deliveryInstructions}</p>
                      </div>
                    </div>
                    <div className="flex flex-col justify-between items-start md:items-end gap-2">
                      <p className="font-mono text-[#141413] inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-[#D97706]" />
                        {ord.customerPhone}
                      </p>
                      {ord.payment.method === 'cash_on_delivery' && (
                        <div className="px-2.5 py-1.5 rounded-lg bg-[#FEF3C7] text-xs font-semibold text-[#92400E]">
                          Collect Cash on Delivery: {formatKES(ord.totalKES)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => setNavOrderId(showMap ? null : ord.id)}
                      className="h-11 px-4 rounded-xl border border-[#E6E4DF] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Navigation className="w-4 h-4 text-[#D97706]" />
                      <span>{showMap ? 'Hide Route Map' : 'Open Route Map'}</span>
                    </button>

                    {!isUnclaimed && (
                      <button
                        type="button"
                        disabled={updatingLoc}
                        onClick={() => handleShareGps(ord)}
                        className="h-11 px-4 rounded-xl border border-[#E6E4DF] bg-[#FAF9F6] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <LocateFixed className="w-4 h-4 text-[#15803D]" />
                        <span>{updatingLoc ? 'Syncing GPS...' : 'Share Live GPS'}</span>
                      </button>
                    )}

                    {isUnclaimed ? (
                      <button
                        type="button"
                        onClick={() => claimOrder(ord.id)}
                        className="flex-1 min-w-[180px] h-11 px-4 rounded-xl bg-[#E5A00D] text-[#141413] text-xs font-bold cursor-pointer"
                      >
                        Claim Pickup Order
                      </button>
                    ) : (ord.status === 'order_ready' || ord.status === 'rider_assigned') ? (
                      <button
                        type="button"
                        onClick={() => advanceDelivery(ord.id, 'out_for_delivery')}
                        className="flex-1 min-w-[180px] h-11 px-4 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
                      >
                        Confirm Pickup & Start Trip
                      </button>
                    ) : null}

                    {ord.status === 'out_for_delivery' && (
                      <button
                        type="button"
                        onClick={() => advanceDelivery(ord.id, 'delivered')}
                        className="flex-1 min-w-[180px] h-11 px-4 rounded-xl bg-[#15803D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Complete Delivery</span>
                      </button>
                    )}
                  </div>

                  {showMap && (
                    <div className="pt-2 border-t border-[#F0EDE6] space-y-2">
                      <DeliveryRouteMap
                        pickup={ord.pickupCoordinates || { lat: -1.2921, lng: 36.7885 }}
                        dropoff={
                          ord.dropoffCoordinates ||
                          ord.deliveryAddress.coordinates || { lat: -1.2889, lng: 36.7988 }
                        }
                        riderLocation={ord.riderCoordinates || rider?.currentLocation}
                        pickupLabel={ord.restaurantName}
                        dropoffLabel={ord.deliveryAddress.estate}
                        riderLabel={rider ? `${rider.name} (${rider.plateNumber})` : undefined}
                        heightClassName="h-[260px]"
                        showExternalNav={true}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Delivery History & Earnings Summary */}
      <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-base font-bold text-[#141413] flex items-center gap-2">
            <Wallet className="w-4 h-4 text-[#D97706]" />
            <span>Completed deliveries & payouts ({completedDeliveries.length})</span>
          </h3>
          <span className="font-mono text-xs text-[#615F59] tabular-nums">
            Lifetime: {formatKES(rider?.totalEarningsKES || 0)}
          </span>
        </div>

        {completedDeliveries.length === 0 ? (
          <p className="text-xs text-[#615F59]">No completed trips recorded in this session yet.</p>
        ) : (
          <div className="divide-y divide-[#F0EDE6]">
            {completedDeliveries.map((ord) => (
              <div key={ord.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-semibold text-[#141413]">{ord.orderNumber}</span>
                  <span className="text-[#615F59] ml-2">
                    {ord.restaurantEstate} → {ord.deliveryAddress.estate}
                  </span>
                </div>
                <span className="font-mono font-semibold text-[#15803D] tabular-nums">
                  +{formatKES(Math.max(120, Math.round(ord.deliveryFeeKES * 0.85)))}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
