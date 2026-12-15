import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  MapPin,
  Smartphone,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import {
  calculateCartTotals,
  formatKES,
  normalizeKenyanPhone,
} from '../shared/domain';
import type { LatLngCoords, Order, PaymentMethod } from '../shared/types';
import { cn } from '../utils/cn';
import { PreciseLocationPicker } from './MapsComponents';

const DELIVERY_INSTRUCTION_PRESETS = [
  'Call on arrival at main gate',
  'Leave with estate security / askari',
  'Meet rider at apartment reception',
  'Ring doorbell and leave at door',
];

export function CheckoutModal() {
  const {
    checkoutOpen,
    setCheckoutOpen,
    cart,
    zones,
    selectedZone,
    setSelectedZoneId,
    promoCodeInput,
    promos,
    savedAddresses,
    authUser,
    authToken,
    defaultMpesaPhone,
    clearCart,
    upsertOrderInState,
    setTrackedOrderId,
    setActiveSection,
    showToast,
  } = useApp();

  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [customerName, setCustomerName] = useState(authUser?.name || 'Amina Hassan');
  const [customerPhone, setCustomerPhone] = useState(defaultMpesaPhone || '+254 712 345 678');
  const defaultSaved = savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
  const [streetDetails, setStreetDetails] = useState(
    defaultSaved?.streetDetails || 'Lenana Rd, Oakwood Suites Apt 4B',
  );
  const [dropoffCoordinates, setDropoffCoordinates] = useState<LatLngCoords>(
    defaultSaved?.coordinates || selectedZone.coordinates || { lat: -1.2898, lng: 36.7879 },
  );
  const [dropoffPlaceId, setDropoffPlaceId] = useState<string | undefined>(defaultSaved?.placeId);
  const [instructionPreset, setInstructionPreset] = useState(DELIVERY_INSTRUCTION_PRESETS[0]);
  const [customNote, setCustomNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('mpesa');
  const [mpesaPhone, setMpesaPhone] = useState(defaultMpesaPhone || '+254 712 345 678');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [stkPollState, setStkPollState] = useState<'idle' | 'waiting' | 'paid' | 'failed'>('idle');

  useEffect(() => {
    if (checkoutOpen) {
      setStep(1);
      setErrorMsg(null);
      setCreatedOrder(null);
      setStkPollState('idle');
    }
  }, [checkoutOpen]);

  const totals = calculateCartTotals(cart, selectedZone.feeKES, promoCodeInput, promos);

  const validateStep1 = () => {
    if (!customerName.trim() || !streetDetails.trim()) {
      setErrorMsg('Please enter your full name and street/apartment details.');
      return false;
    }
    const phoneCheck = normalizeKenyanPhone(customerPhone);
    if (!phoneCheck.valid) {
      setErrorMsg(phoneCheck.error || 'Enter a valid Kenyan mobile number.');
      return false;
    }
    setCustomerPhone(phoneCheck.formatted);
    setErrorMsg(null);
    return true;
  };

  const validateStep3 = () => {
    if (paymentMethod === 'mpesa') {
      const check = normalizeKenyanPhone(mpesaPhone);
      if (!check.valid) {
        setErrorMsg(check.error || 'Enter a valid Safaricom M-Pesa phone number.');
        return false;
      }
      setMpesaPhone(check.formatted);
    }
    setErrorMsg(null);
    return true;
  };

  const handleConfirmOrder = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const finalInstructions = customNote.trim()
        ? `${instructionPreset} — ${customNote.trim()}`
        : instructionPreset;

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          customerId: authUser?.id || 'cust-amina',
          customerName: customerName.trim(),
          customerPhone,
          items: cart,
          deliveryAddress: {
            county: selectedZone.county,
            town: selectedZone.town,
            estate: selectedZone.estate,
            streetDetails: streetDetails.trim(),
            coordinates: dropoffCoordinates,
            placeId: dropoffPlaceId,
          },
          deliveryInstructions: finalInstructions,
          paymentMethod,
          mpesaPhone,
          promoCode: promoCodeInput,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not place order.');
      }

      const order = data.order as Order;
      setCreatedOrder(order);
      upsertOrderInState(order);
      setTrackedOrderId(order.id);
      clearCart();
      setStep(5);

      if (order.payment.method === 'mpesa' && order.payment.checkoutRequestId) {
        setStkPollState('waiting');
        // Poll server-side verification endpoint (never trust client completion alone)
        const checkoutId = order.payment.checkoutRequestId;
        let attempts = 0;
        const poll = async () => {
          attempts += 1;
          try {
            const verifyRes = await fetch(`/api/payments/mpesa/status/${checkoutId}`);
            const verifyData = await verifyRes.json();
            if (verifyRes.ok && verifyData.status === 'paid') {
              setCreatedOrder(verifyData.order);
              upsertOrderInState(verifyData.order);
              setStkPollState('paid');
              showToast('M-Pesa payment verified');
              return;
            }
            if (verifyData.status === 'failed') {
              setStkPollState('failed');
              return;
            }
          } catch {
            // Retry polling briefly
          }
          if (attempts < 10) {
            setTimeout(poll, 900);
          }
        };
        setTimeout(poll, 1100);
      } else {
        setStkPollState('paid');
        showToast(`Order ${order.orderNumber} confirmed`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const goToTracking = () => {
    setCheckoutOpen(false);
    setActiveSection('orders');
  };

  return (
    <AnimatePresence>
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCheckoutOpen(false)}
            className="fixed inset-0 bg-black/60"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-heading"
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 36 }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className="relative z-10 w-full max-w-xl max-h-[92vh] bg-[#FAF9F6] rounded-t-3xl md:rounded-2xl border border-[#E6E4DF] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-white border-b border-[#E6E4DF] flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[#B45309]">
                  Step {step} of 5
                </p>
                <h2 id="checkout-heading" className="font-display text-lg font-bold text-[#141413]">
                  {step === 1 && 'Confirm delivery location'}
                  {step === 2 && 'Delivery instructions'}
                  {step === 3 && 'Choose payment method'}
                  {step === 4 && 'Review your order'}
                  {step === 5 && 'Order confirmation'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                aria-label="Close checkout"
                className="w-10 h-10 rounded-full hover:bg-[#FAF9F6] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Progress Hairline */}
            <div className="h-1 bg-[#E6E4DF]">
              <div
                className="h-full bg-[#D97706] transition-all duration-300"
                style={{ width: `${(step / 5) * 100}%` }}
              />
            </div>

            {/* Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {errorMsg && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] font-medium"
                >
                  {errorMsg}
                </div>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  {savedAddresses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setStreetDetails(addr.streetDetails);
                            const matched = zones.find(
                              (z) => z.estate.toLowerCase() === addr.estate.toLowerCase(),
                            );
                            if (matched) setSelectedZoneId(matched.id);
                            if (addr.coordinates) setDropoffCoordinates(addr.coordinates);
                            else if (matched?.coordinates) setDropoffCoordinates(matched.coordinates);
                            setDropoffPlaceId(addr.placeId);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-[#E6E4DF] bg-white text-[11px] font-medium text-[#141413] hover:border-[#141413] cursor-pointer"
                        >
                          {addr.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#141413] mb-1.5">
                      Precise Delivery Pin (Search, GPS, or Drag Pin)
                    </label>
                    <PreciseLocationPicker
                      value={dropoffCoordinates}
                      zones={zones}
                      biasCenter={selectedZone.coordinates}
                      onSelect={(sel) => {
                        setDropoffCoordinates(sel.coordinates);
                        if (sel.streetDetails) setStreetDetails(sel.streetDetails);
                        if (sel.placeId) setDropoffPlaceId(sel.placeId);
                        if (sel.matchedZone) setSelectedZoneId(sel.matchedZone.id);
                      }}
                    />
                  </div>

                  <div>
                    <label htmlFor="chk-zone" className="block text-xs font-semibold text-[#141413] mb-1.5">
                      County, Town & Estate
                    </label>
                    <select
                      id="chk-zone"
                      value={selectedZone.id}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setSelectedZoneId(nextId);
                        const nextZone = zones.find((z) => z.id === nextId);
                        if (nextZone?.coordinates) {
                          setDropoffCoordinates(nextZone.coordinates);
                        }
                      }}
                      className="w-full rounded-xl border border-[#E6E4DF] bg-white px-3.5 py-2.5 min-h-[44px] text-sm text-[#141413]"
                    >
                      {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                          {z.county} · {z.town} — {z.estate} ({formatKES(z.feeKES)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="chk-street" className="block text-xs font-semibold text-[#141413] mb-1.5">
                      Street, Building & Apartment
                    </label>
                    <input
                      id="chk-street"
                      type="text"
                      value={streetDetails}
                      onChange={(e) => setStreetDetails(e.target.value)}
                      placeholder="e.g. Argwings Kodhek Rd, Cedar Court B4"
                      className="w-full rounded-xl border border-[#E6E4DF] bg-white px-3.5 py-2.5 min-h-[44px] text-sm text-[#141413]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="chk-name" className="block text-xs font-semibold text-[#141413] mb-1.5">
                        Recipient Name
                      </label>
                      <input
                        id="chk-name"
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full rounded-xl border border-[#E6E4DF] bg-white px-3.5 py-2.5 min-h-[44px] text-sm text-[#141413]"
                      />
                    </div>
                    <div>
                      <label htmlFor="chk-phone" className="block text-xs font-semibold text-[#141413] mb-1.5">
                        Kenyan Mobile (+254)
                      </label>
                      <input
                        id="chk-phone"
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="+254 712 345 678"
                        className="w-full rounded-xl border border-[#E6E4DF] bg-white px-3.5 py-2.5 min-h-[44px] text-sm font-mono text-[#141413]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-4">
                  <p className="text-sm text-[#5C5A55]">
                    Tell your Tamu rider how to hand off your order smoothly in {selectedZone.estate}.
                  </p>
                  <div className="space-y-2">
                    {DELIVERY_INSTRUCTION_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setInstructionPreset(preset)}
                        className={cn(
                          'w-full text-left px-4 py-3 min-h-[44px] rounded-xl border text-sm font-medium transition-colors cursor-pointer',
                          instructionPreset === preset
                            ? 'border-[#141413] bg-[#141413] text-[#FAF9F6]'
                            : 'border-[#E6E4DF] bg-white text-[#141413]',
                        )}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <div>
                    <label htmlFor="chk-note" className="block text-xs font-semibold text-[#141413] mb-1.5">
                      Gate code or landmark note (optional)
                    </label>
                    <input
                      id="chk-note"
                      type="text"
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="e.g. Black steel gate opposite Java House"
                      className="w-full rounded-xl border border-[#E6E4DF] bg-white px-3.5 py-2.5 min-h-[44px] text-sm"
                    />
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod('mpesa')}
                      className={cn(
                        'p-4 rounded-xl border text-left flex items-start gap-3.5 cursor-pointer',
                        paymentMethod === 'mpesa'
                          ? 'border-[#141413] bg-white ring-1 ring-[#141413]'
                          : 'border-[#E6E4DF] bg-white',
                      )}
                    >
                      <span className="w-10 h-10 rounded-lg bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
                        <Smartphone className="w-5 h-5" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#141413]">
                          M-Pesa STK Push (Lipa na M-Pesa)
                        </p>
                        <p className="text-xs text-[#615F59] mt-0.5">
                          Instant Daraja STK prompt sent directly to your Safaricom phone.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('cash_on_delivery')}
                      className={cn(
                        'p-4 rounded-xl border text-left flex items-start gap-3.5 cursor-pointer',
                        paymentMethod === 'cash_on_delivery'
                          ? 'border-[#141413] bg-white ring-1 ring-[#141413]'
                          : 'border-[#E6E4DF] bg-white',
                      )}
                    >
                      <span className="w-10 h-10 rounded-lg bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shrink-0">
                        <Banknote className="w-5 h-5" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#141413]">Cash on Delivery</p>
                        <p className="text-xs text-[#615F59] mt-0.5">
                          Pay the rider in KES cash or till upon handoff at your gate.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentMethod('card')}
                      className={cn(
                        'p-4 rounded-xl border text-left flex items-start gap-3.5 cursor-pointer',
                        paymentMethod === 'card'
                          ? 'border-[#141413] bg-white ring-1 ring-[#141413]'
                          : 'border-[#E6E4DF] bg-white',
                      )}
                    >
                      <span className="w-10 h-10 rounded-lg bg-[#F2EFE9] text-[#141413] flex items-center justify-center shrink-0">
                        <CreditCard className="w-5 h-5" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-[#141413]">
                          Visa / Mastercard (Saved Card)
                        </p>
                        <p className="text-xs text-[#615F59] mt-0.5">
                          Instant authorization ending in •••• 4829.
                        </p>
                      </div>
                    </button>
                  </div>

                  {paymentMethod === 'mpesa' && (
                    <div className="p-4 rounded-xl bg-white border border-[#E6E4DF] space-y-2">
                      <label htmlFor="mpesa-phone" className="block text-xs font-semibold text-[#141413]">
                        M-Pesa Phone Number for STK Push
                      </label>
                      <input
                        id="mpesa-phone"
                        type="tel"
                        value={mpesaPhone}
                        onChange={(e) => setMpesaPhone(e.target.value)}
                        placeholder="+254 712 345 678"
                        className="w-full rounded-xl border border-[#E6E4DF] bg-[#FAF9F6] px-3.5 py-2.5 min-h-[44px] text-sm font-mono text-[#141413]"
                      />
                    </div>
                  )}
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <div className="bg-white border border-[#E6E4DF] rounded-xl p-4 space-y-2 text-sm">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#D97706] mt-0.5 shrink-0" />
                      <div>
                        <p className="font-semibold text-[#141413]">
                          {selectedZone.estate}, {selectedZone.county}
                        </p>
                        <p className="text-xs text-[#615F59]">{streetDetails}</p>
                        <p className="text-xs text-[#615F59] mt-1">
                          Note: {instructionPreset}
                          {customNote ? ` (${customNote})` : ''}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E6E4DF] rounded-xl divide-y divide-[#F0EDE6]">
                    {cart.map((item) => (
                      <div key={item.cartItemId} className="p-3.5 flex justify-between gap-3 text-sm">
                        <div>
                          <p className="font-medium text-[#141413]">
                            {item.quantity}× {item.name}
                          </p>
                          <p className="text-xs text-[#615F59]">{item.size.name}</p>
                        </div>
                        <span className="font-mono font-semibold tabular-nums">
                          {formatKES(
                            (item.basePriceKES +
                              item.size.priceDeltaKES +
                              item.selectedAddons.reduce((s, a) => s + a.priceKES, 0)) *
                              item.quantity,
                          )}
                        </span>
                      </div>
                    ))}
                    <div className="p-4 space-y-1.5 text-sm">
                      <div className="flex justify-between text-[#5C5A55]">
                        <span>Payment</span>
                        <span className="font-medium text-[#141413]">
                          {paymentMethod === 'mpesa'
                            ? `M-Pesa (${mpesaPhone})`
                            : paymentMethod === 'cash_on_delivery'
                              ? 'Cash on Delivery'
                              : 'Visa •••• 4829'}
                        </span>
                      </div>
                      <div className="flex justify-between text-[#5C5A55]">
                        <span>Subtotal</span>
                        <span className="font-mono tabular-nums">{formatKES(totals.subtotalKES)}</span>
                      </div>
                      <div className="flex justify-between text-[#5C5A55]">
                        <span>Delivery ({selectedZone.estate})</span>
                        <span className="font-mono tabular-nums">{formatKES(totals.deliveryFeeKES)}</span>
                      </div>
                      {totals.discountKES > 0 && (
                        <div className="flex justify-between text-[#15803D]">
                          <span>Promo ({totals.appliedPromo?.code})</span>
                          <span className="font-mono tabular-nums">-{formatKES(totals.discountKES)}</span>
                        </div>
                      )}
                      <div className="pt-2 border-t border-[#F0EDE6] flex justify-between font-display text-base font-bold text-[#141413]">
                        <span>Total payable</span>
                        <span className="font-mono tabular-nums">{formatKES(totals.totalKES)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {step === 5 && createdOrder && (
                <div className="py-4 text-center space-y-5">
                  {stkPollState === 'waiting' ? (
                    <>
                      <div className="w-16 h-16 rounded-2xl bg-[#FEF3C7] text-[#B45309] mx-auto flex items-center justify-center">
                        <Loader2 className="w-8 h-8 animate-spin" />
                      </div>
                      <div>
                        <h3 className="font-display text-xl font-bold text-[#141413]">
                          Check your phone for M-Pesa prompt
                        </h3>
                        <p className="mt-1.5 text-sm text-[#5C5A55] max-w-sm mx-auto">
                          An STK Push for <strong className="font-mono">{formatKES(createdOrder.totalKES)}</strong> was sent to{' '}
                          <strong className="font-mono">{createdOrder.payment.phoneNumber}</strong>. Verifying confirmation on our server...
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="w-16 h-16 rounded-2xl bg-[#DCFCE7] text-[#15803D] mx-auto flex items-center justify-center">
                        <CheckCircle2 className="w-8 h-8" />
                      </div>
                      <div>
                        <p className="text-xs font-mono font-semibold text-[#B45309]">
                          Order {createdOrder.orderNumber}
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-bold text-[#141413]">
                          {createdOrder.payment.method === 'cash_on_delivery'
                            ? 'Order confirmed · Pay on delivery'
                            : 'Payment verified & order confirmed'}
                        </h3>
                        {createdOrder.payment.mpesaReceiptNumber && (
                          <p className="mt-1 text-xs font-mono text-[#15803D]">
                            M-Pesa Receipt: {createdOrder.payment.mpesaReceiptNumber}
                          </p>
                        )}
                        <p className="mt-2 text-sm text-[#5C5A55]">
                          {createdOrder.restaurantName} has received your order. Estimated arrival: {createdOrder.estimatedArrivalText}.
                        </p>
                      </div>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={goToTracking}
                    className="w-full h-12 rounded-xl bg-[#141413] text-[#FAF9F6] text-sm font-semibold hover:bg-[#272725] cursor-pointer"
                  >
                    Track live order progress
                  </button>
                </div>
              )}
            </div>

            {/* Footer Controls (Steps 1-4) */}
            {step < 5 && (
              <div className="px-6 py-4 bg-white border-t border-[#E6E4DF] flex items-center justify-between gap-3">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl border border-[#E6E4DF] text-xs font-semibold text-[#141413] cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back</span>
                  </button>
                ) : (
                  <div />
                )}

                {step < 4 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (step === 1 && !validateStep1()) return;
                      if (step === 3 && !validateStep3()) return;
                      setStep((s) => (s + 1) as 2 | 3 | 4);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#141413] text-[#FAF9F6] text-sm font-semibold cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4 text-[#E5A00D]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmOrder}
                    className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#E5A00D] text-[#141413] text-sm font-bold hover:bg-[#D97706] cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    <span>
                      {submitting
                        ? 'Processing...'
                        : `Confirm order · ${formatKES(totals.totalKES)}`}
                    </span>
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
