import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  PackageCheck,
  Phone,
  ReceiptText,
  Store,
  Truck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatKES, ORDER_STAGE_META } from '../shared/domain';
import type { OrderStatus } from '../shared/types';
import { cn } from '../utils/cn';

const STAGES: OrderStatus[] = [
  'order_confirmed',
  'restaurant_preparing',
  'order_ready',
  'rider_assigned',
  'out_for_delivery',
  'delivered',
];

export function OrderTrackingView() {
  const {
    orders,
    trackedOrderId,
    setTrackedOrderId,
    setActiveSection,
    setActivePortal,
  } = useApp();

  const currentOrder = useMemo(
    () => orders.find((o) => o.id === trackedOrderId) || orders[0] || null,
    [orders, trackedOrderId],
  );

  if (!currentOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#EFECE6] text-[#B45309] mx-auto flex items-center justify-center">
          <ReceiptText className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-bold text-[#141413]">No orders yet</h1>
        <p className="text-sm text-[#615F59]">
          Place your first order from Nairobi’s curated restaurants to track preparation and courier delivery live.
        </p>
        <button
          type="button"
          onClick={() => setActiveSection('explore')}
          className="px-5 py-2.5 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
        >
          Browse restaurants
        </button>
      </div>
    );
  }

  const activeStageIndex = ORDER_STAGE_META[currentOrder.status]?.stepIndex ?? 0;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8 pb-24 md:pb-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#141413]">
            Order tracking
          </h1>
          <p className="text-sm text-[#615F59] mt-1">
            Real-time kitchen and courier updates for your active deliveries.
          </p>
        </div>

        {/* Quick link to test advancing status in Restaurant/Rider portals */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActivePortal('restaurant');
              setActiveSection('portals');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-[#E6E4DF] text-xs font-medium text-[#141413] hover:border-[#141413] cursor-pointer"
          >
            <Store className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Kitchen view</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActivePortal('rider');
              setActiveSection('portals');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-[#E6E4DF] text-xs font-medium text-[#141413] hover:border-[#141413] cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Rider view</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Live Tracker */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-[#E6E4DF] rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#F0EDE6]">
              <div>
                <p className="font-mono text-xs font-semibold text-[#B45309]">
                  {currentOrder.orderNumber} · {currentOrder.restaurantName}
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#141413] mt-1">
                  {ORDER_STAGE_META[currentOrder.status]?.label}
                </h2>
                <p className="text-sm text-[#5C5A55] mt-1">
                  {ORDER_STAGE_META[currentOrder.status]?.description}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#615F59]">Estimated arrival</p>
                <p className="font-display text-lg font-bold text-[#141413] inline-flex items-center gap-1.5 mt-0.5">
                  <Clock className="w-4 h-4 text-[#D97706]" />
                  <span>{currentOrder.estimatedArrivalText}</span>
                </p>
              </div>
            </div>

            {/* Route Corridor Visualization */}
            <div className="rounded-xl bg-[#FAF9F6] border border-[#E6E4DF] p-4">
              <div className="flex items-center justify-between text-xs text-[#5C5A55] mb-3">
                <span className="font-semibold text-[#141413]">
                  Pickup: {currentOrder.restaurantEstate}
                </span>
                <span className="font-mono text-[11px]">
                  {currentOrder.riderPlate || 'Assigning courier'}
                </span>
                <span className="font-semibold text-[#141413]">
                  Drop-off: {currentOrder.deliveryAddress.estate}
                </span>
              </div>
              <svg
                viewBox="0 0 600 54"
                className="w-full h-12"
                role="img"
                aria-label="Delivery progress route map"
              >
                <line
                  x1="28"
                  y1="27"
                  x2="572"
                  y2="27"
                  stroke="#E6E4DF"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <line
                  x1="28"
                  y1="27"
                  x2={
                    currentOrder.status === 'rejected'
                      ? 28
                      : 28 + Math.max(0, activeStageIndex / 5) * 544
                  }
                  y2="27"
                  stroke="#D97706"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <circle cx="28" cy="27" r="9" fill="#141413" />
                <circle cx="572" cy="27" r="9" fill={activeStageIndex === 5 ? '#15803D' : '#FFFFFF'} stroke="#141413" strokeWidth="3" />
                {currentOrder.status !== 'rejected' && (
                  <circle
                    cx={28 + Math.max(0, activeStageIndex / 5) * 544}
                    cy="27"
                    r="11"
                    fill="#E5A00D"
                    stroke="#141413"
                    strokeWidth="2.5"
                  />
                )}
              </svg>
            </div>

            {/* 6-Stage Vertical Progress Timeline */}
            <div className="space-y-4">
              {STAGES.map((stage, idx) => {
                const completed = activeStageIndex >= idx;
                const current = currentOrder.status === stage;
                const event = currentOrder.timeline.find((t) => t.status === stage);
                return (
                  <div key={stage} className="flex items-start gap-3.5">
                    <div
                      className={cn(
                        'w-7 h-7 rounded-full flex items-center justify-center shrink-0 mt-0.5 transition-colors',
                        completed
                          ? 'bg-[#141413] text-[#E5A00D]'
                          : 'bg-[#F2EFE9] text-[#8C8881]',
                      )}
                    >
                      {completed ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <span className="font-mono text-xs">{idx + 1}</span>
                      )}
                    </div>
                    <div className="flex-1 flex items-baseline justify-between gap-2 pb-3 border-b border-[#F0EDE6] last:border-b-0">
                      <div>
                        <p
                          className={cn(
                            'text-sm font-semibold',
                            current
                              ? 'text-[#B45309]'
                              : completed
                                ? 'text-[#141413]'
                                : 'text-[#8C8881]',
                          )}
                        >
                          {ORDER_STAGE_META[stage].label}
                        </p>
                        {event?.note && (
                          <p className="text-xs text-[#615F59] mt-0.5">{event.note}</p>
                        )}
                      </div>
                      <span className="font-mono text-xs text-[#615F59] tabular-nums">
                        {event
                          ? new Date(event.timestamp).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Pending'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rider & Delivery Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#141413] flex items-center gap-2">
                <Navigation className="w-4 h-4 text-[#D97706]" />
                <span>Courier details</span>
              </h3>
              {currentOrder.riderName ? (
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-[#141413]">{currentOrder.riderName}</p>
                  <p className="text-xs text-[#615F59] font-mono">
                    Plate: {currentOrder.riderPlate}
                  </p>
                  <p className="text-xs text-[#5C5A55] font-mono inline-flex items-center gap-1.5 pt-1">
                    <Phone className="w-3.5 h-3.5 text-[#D97706]" />
                    {currentOrder.riderPhone}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#615F59]">
                  A nearby Tamu courier will be assigned automatically as soon as the kitchen completes preparation.
                </p>
              )}
            </div>

            <div className="bg-white border border-[#E6E4DF] rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-base font-bold text-[#141413] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#D97706]" />
                <span>Drop-off & payment</span>
              </h3>
              <div className="text-xs text-[#5C5A55] space-y-1">
                <p className="font-semibold text-[#141413]">
                  {currentOrder.deliveryAddress.estate}, {currentOrder.deliveryAddress.county}
                </p>
                <p>{currentOrder.deliveryAddress.streetDetails}</p>
                <p className="pt-1 font-mono text-[#141413]">
                  {currentOrder.payment.method === 'mpesa'
                    ? `M-Pesa · ${currentOrder.payment.status.toUpperCase()}`
                    : currentOrder.payment.method === 'cash_on_delivery'
                      ? 'Cash on Delivery'
                      : 'Card Paid'}{' '}
                  · {formatKES(currentOrder.totalKES)}
                </p>
                {currentOrder.payment.mpesaReceiptNumber && (
                  <p className="font-mono text-[#15803D]">
                    Receipt: {currentOrder.payment.mpesaReceiptNumber}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Order Selector List */}
        <div className="lg:col-span-4 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#141413]">
            All orders ({orders.length})
          </h2>
          <div className="bg-white border border-[#E6E4DF] rounded-2xl divide-y divide-[#F0EDE6]">
            {orders.map((ord) => {
              const selected = ord.id === currentOrder.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setTrackedOrderId(ord.id)}
                  className={cn(
                    'w-full p-4 text-left transition-colors cursor-pointer flex items-start justify-between gap-3',
                    selected ? 'bg-[#FAF9F6]' : 'hover:bg-[#FAF9F6]/60',
                  )}
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-[#B45309]">
                      {ord.orderNumber}
                    </p>
                    <p className="text-sm font-semibold text-[#141413] truncate mt-0.5">
                      {ord.restaurantName}
                    </p>
                    <p className="text-xs text-[#615F59] mt-0.5">
                      {ORDER_STAGE_META[ord.status]?.label}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="font-mono text-xs font-semibold text-[#141413] tabular-nums">
                      {formatKES(ord.totalKES)}
                    </span>
                    <span className="block mt-1">
                      <PackageCheck
                        className={cn(
                          'w-4 h-4 ml-auto',
                          ord.status === 'delivered' ? 'text-[#15803D]' : 'text-[#D97706]',
                        )}
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
