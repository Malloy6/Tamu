import React, { useState } from 'react';
import { ArrowRight, Minus, Plus, ShoppingBag, Tag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { calculateItemUnitPriceKES, formatKES } from '../shared/domain';
import { ResilientFoodImage } from './FoodVisuals';

export function CartDrawer() {
  const {
    cart,
    cartCount,
    cartOpen,
    setCartOpen,
    setCheckoutOpen,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    promoCodeInput,
    setPromoCodeInput,
    cartTotals,
    selectedZone,
    setActiveSection,
  } = useApp();

  const [draftPromo, setDraftPromo] = useState(promoCodeInput);

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    setPromoCodeInput(draftPromo.trim().toUpperCase());
  };

  const handleCheckout = () => {
    setCartOpen(false);
    setCheckoutOpen(true);
  };

  return (
    <AnimatePresence>
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCartOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Shopping bag"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            className="relative z-10 w-full max-w-md bg-[#FAF9F6] h-full border-l border-[#E6E4DF] shadow-2xl flex flex-col"
          >
            <div className="px-6 py-4 border-b border-[#E6E4DF] bg-white flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#141413]">
                  Your bag ({cartCount})
                </h2>
                {cart.length > 0 && (
                  <p className="text-xs text-[#615F59]">
                    From {cart[0].restaurantName} · Delivering to {selectedZone.estate}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close shopping bag"
                className="w-10 h-10 rounded-full hover:bg-[#FAF9F6] flex items-center justify-center text-[#141413] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {cart.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <div className="w-14 h-14 rounded-2xl bg-[#EFECE6] flex items-center justify-center text-[#B45309] mb-4">
                  <ShoppingBag className="w-7 h-7" strokeWidth={1.6} />
                </div>
                <h3 className="font-display text-lg font-semibold text-[#141413]">
                  Your bag is empty
                </h3>
                <p className="mt-1.5 text-sm text-[#615F59] max-w-xs">
                  Add grilled platters, wood-fired pizzas, or harvest bowls from Nairobi’s top kitchens.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    setActiveSection('explore');
                  }}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
                >
                  Browse kitchens
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={clearCart}
                      className="text-xs font-medium text-[#615F59] hover:text-[#B91C1C] cursor-pointer"
                    >
                      Clear bag
                    </button>
                  </div>

                  {cart.map((item) => {
                    const unit = calculateItemUnitPriceKES(item);
                    const custSummary = Object.values(item.selectedCustomizations).join(' · ');
                    const addonsSummary = item.selectedAddons.map((a) => a.name).join(', ');
                    return (
                      <div
                        key={item.cartItemId}
                        className="bg-white border border-[#E6E4DF] rounded-xl p-3.5 flex gap-3.5"
                      >
                        <div className="w-20 h-20 rounded-lg overflow-hidden bg-[#EFECE6] shrink-0">
                          <ResilientFoodImage
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#141413] leading-snug">
                              {item.name}
                            </h3>
                            <button
                              type="button"
                              onClick={() => removeFromCart(item.cartItemId)}
                              aria-label={`Remove ${item.name}`}
                              className="p-1 text-[#8C8881] hover:text-[#B91C1C] cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <p className="text-xs text-[#615F59] mt-0.5">
                            {item.size.name}
                            {custSummary ? ` · ${custSummary}` : ''}
                          </p>
                          {addonsSummary && (
                            <p className="text-xs text-[#615F59] mt-0.5 truncate">
                              + {addonsSummary}
                            </p>
                          )}
                          {item.specialInstructions && (
                            <p className="text-xs text-[#B45309] mt-0.5 truncate">
                              Note: {item.specialInstructions}
                            </p>
                          )}

                          <div className="mt-3 flex items-center justify-between">
                            <div className="inline-flex items-center border border-[#E6E4DF] rounded-lg">
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.cartItemId, -1)}
                                aria-label={`Decrease quantity of ${item.name}`}
                                className="w-8 h-8 flex items-center justify-center text-[#141413] cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center font-mono text-xs font-semibold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQuantity(item.cartItemId, 1)}
                                aria-label={`Increase quantity of ${item.name}`}
                                className="w-8 h-8 flex items-center justify-center text-[#141413] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="font-mono text-sm font-semibold text-[#141413] tabular-nums">
                              {formatKES(unit * item.quantity)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* Promo Code Input */}
                  <form onSubmit={handleApplyPromo} className="pt-2 space-y-2">
                    <label htmlFor="promo-code-input" className="block text-xs font-semibold text-[#141413]">
                      Promo code (try KARIBU10, NYAMA250, or FREEDEL)
                    </label>
                    <div className="flex gap-2">
                      <div className="flex-1 flex items-center gap-2 bg-white border border-[#E6E4DF] rounded-xl px-3">
                        <Tag className="w-4 h-4 text-[#615F59]" />
                        <input
                          id="promo-code-input"
                          type="text"
                          value={draftPromo}
                          onChange={(e) => setDraftPromo(e.target.value)}
                          placeholder="Enter promo code"
                          className="w-full py-2.5 text-xs uppercase font-mono bg-transparent focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2.5 rounded-xl bg-[#141413] text-[#FAF9F6] text-xs font-semibold hover:bg-[#272725] cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {cartTotals.promoError && (
                      <p className="text-xs text-[#B91C1C]">{cartTotals.promoError}</p>
                    )}
                    {cartTotals.appliedPromo && (
                      <p className="text-xs text-[#15803D] font-medium">
                        Applied {cartTotals.appliedPromo.code}: {cartTotals.appliedPromo.description}
                      </p>
                    )}
                  </form>
                </div>

                {/* Summary & Checkout Footer */}
                <div className="p-6 bg-white border-t border-[#E6E4DF] space-y-4">
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between text-[#5C5A55]">
                      <span>Item subtotal</span>
                      <span className="font-mono tabular-nums">
                        {formatKES(cartTotals.subtotalKES)}
                      </span>
                    </div>
                    <div className="flex justify-between text-[#5C5A55]">
                      <span>Delivery ({selectedZone.estate})</span>
                      <span className="font-mono tabular-nums">
                        {formatKES(cartTotals.deliveryFeeKES)}
                      </span>
                    </div>
                    {cartTotals.discountKES > 0 && (
                      <div className="flex justify-between text-[#15803D] font-medium">
                        <span>Promo discount</span>
                        <span className="font-mono tabular-nums">
                          -{formatKES(cartTotals.discountKES)}
                        </span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-[#F0EDE6] flex justify-between font-display text-base font-bold text-[#141413]">
                      <span>Total payable</span>
                      <span className="font-mono tabular-nums">
                        {formatKES(cartTotals.totalKES)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCheckout}
                    className="w-full h-12 px-5 rounded-xl bg-[#141413] text-[#FAF9F6] text-sm font-semibold hover:bg-[#272725] flex items-center justify-between cursor-pointer"
                  >
                    <span>Proceed to checkout</span>
                    <ArrowRight className="w-4 h-4 text-[#E5A00D]" />
                  </button>
                </div>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
