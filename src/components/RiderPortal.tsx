import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  MapPin,
  Navigation,
  Phone,
  Truck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatKES, ORDER_STAGE_META } from '../shared/domain';
import type { Order, OrderStatus, RiderProfile } from '../shared/types';
import { cn } from '../utils/cn';

const RIDERS_LIST = [
  { id: 'rider-samuel', label: 'Samuel Kamau · KMFG 482J' },
  { id: 'rider-grace', label: 'Grace Wanjiku · KMGE 119L' },
  { id: 'rider-brian', label: 'Brian Ochieng · KMDQ 774M' },
];

export function RiderPortal() {
  const { upsertOrderInState, showToast } = useApp();
  const [selectedRiderId, setSelectedRiderId] = useState(RIDERS_LIST[0].id);
  const [riderToken, setRiderToken] = useState<string | null>(null);
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [assignedOrders, setAssignedOrders] = useState<Order[]>([]);
  const [navOrder, setNavOrder] = useState<Order | null>(null);

  const loadDashboard = useCallback(async (token: string, rId: string) => {
    const res = await fetch(`/api/rider/dashboard?riderId=${encodeURIComponent(rId)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setRider(data.rider);
      setAssignedOrders(data.orders || []);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/auth/portal-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: 'rider', riderId: selectedRiderId }),
      });
      if (res.ok && active) {
        const data = await res.json();
        setRiderToken(data.token);
        await loadDashboard(data.token, selectedRiderId);
      }
    })();
    return () => {
      active = false;
    };
  }, [selectedRiderId, loadDashboard]);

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

  const activeDeliveries = assignedOrders.filter((o) => o.status !== 'delivered');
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
              <p className="text-xs text-[#A8A49C]">Tamu Courier App</p>
              <h2 className="font-display text-xl font-bold">
                {rider?.name || 'Courier'} · {rider?.zone || 'Nairobi'}
              </h2>
            </div>
          </div>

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

      {/* Active Assigned Deliveries */}
      <div className="space-y-4">
        <h3 className="font-display text-lg font-bold text-[#141413]">
          Assigned deliveries ({activeDeliveries.length})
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {activeDeliveries.map((ord) => (
              <div
                key={ord.id}
                className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-4"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-mono text-xs font-semibold text-[#B45309]">
                      {ord.orderNumber} · {ORDER_STAGE_META[ord.status].label}
                    </p>
                    <h4 className="font-display text-lg font-bold text-[#141413] mt-0.5">
                      {ord.restaurantName} → {ord.deliveryAddress.estate}
                    </h4>
                  </div>
                  <span className="font-mono text-sm font-bold text-[#15803D] tabular-nums">
                    +{formatKES(Math.max(120, Math.round(ord.deliveryFeeKES * 0.85)))}
                  </span>
                </div>

                <div className="bg-[#FAF9F6] border border-[#E6E4DF] rounded-xl p-3.5 space-y-2 text-xs">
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
                  <p className="font-mono text-[#141413] inline-flex items-center gap-1.5 pt-1">
                    <Phone className="w-3.5 h-3.5 text-[#D97706]" />
                    {ord.customerPhone}
                  </p>
                </div>

                {ord.payment.method === 'cash_on_delivery' && (
                  <div className="p-2.5 rounded-lg bg-[#FEF3C7] text-xs font-semibold text-[#92400E]">
                    Collect Cash on Delivery: {formatKES(ord.totalKES)}
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNavOrder(navOrder?.id === ord.id ? null : ord)}
                    className="h-11 px-4 rounded-xl border border-[#E6E4DF] text-xs font-semibold text-[#141413] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Navigation className="w-4 h-4 text-[#D97706]" />
                    <span>{navOrder?.id === ord.id ? 'Hide Route' : 'Route Map'}</span>
                  </button>

                  {(ord.status === 'order_ready' || ord.status === 'rider_assigned') && (
                    <button
                      type="button"
                      onClick={() => advanceDelivery(ord.id, 'out_for_delivery')}
                      className="flex-1 h-11 px-4 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
                    >
                      Confirm Pickup & Start Trip
                    </button>
                  )}
                  {ord.status === 'out_for_delivery' && (
                    <button
                      type="button"
                      onClick={() => advanceDelivery(ord.id, 'delivered')}
                      className="flex-1 h-11 px-4 rounded-xl bg-[#15803D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Complete Delivery</span>
                    </button>
                  )}
                </div>

                {navOrder?.id === ord.id && (
                  <div className="rounded-xl bg-[#141413] text-[#FAF9F6] p-4 text-xs space-y-1.5">
                    <p className="font-semibold text-[#E5A00D]">
                      Nairobi Courier Corridor · {ord.restaurantEstate} to {ord.deliveryAddress.estate}
                    </p>
                    <p className="text-[#D6D3CD]">
                      1. Depart {ord.restaurantName} via main arterial road toward {ord.deliveryAddress.estate}.
                    </p>
                    <p className="text-[#D6D3CD]">
                      2. Destination landmark: {ord.deliveryAddress.streetDetails}.
                    </p>
                  </div>
                )}
              </div>
            ))}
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
                <span className={cn('font-mono font-semibold text-[#15803D] tabular-nums')}>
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
