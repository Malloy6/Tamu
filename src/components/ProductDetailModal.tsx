import React, { useEffect, useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { formatKES } from '../shared/domain';
import type { DishAddon, DishSize } from '../shared/types';
import { cn } from '../utils/cn';
import { ResilientFoodImage } from './FoodVisuals';

export function ProductDetailModal() {
  const {
    activeProduct,
    setActiveProduct,
    restaurants,
    addToCart,
  } = useApp();

  const [selectedSize, setSelectedSize] = useState<DishSize | null>(null);
  const [selectedCustomizations, setSelectedCustomizations] = useState<Record<string, string>>({});
  const [selectedAddons, setSelectedAddons] = useState<DishAddon[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');

  useEffect(() => {
    if (!activeProduct) return;
    setSelectedSize(activeProduct.sizes[0] || { id: 'std', name: 'Standard', priceDeltaKES: 0 });
    const defaults: Record<string, string> = {};
    for (const c of activeProduct.customizations) {
      if (c.choices.length > 0) defaults[c.label] = c.choices[0];
    }
    setSelectedCustomizations(defaults);
    setSelectedAddons([]);
    setQuantity(1);
    setSpecialInstructions('');
  }, [activeProduct]);

  const restaurant = useMemo(
    () => restaurants.find((r) => r.id === activeProduct?.restaurantId),
    [restaurants, activeProduct],
  );

  const unitPrice = useMemo(() => {
    if (!activeProduct) return 0;
    const sizeDelta = selectedSize?.priceDeltaKES || 0;
    const addonsSum = selectedAddons.reduce((s, a) => s + a.priceKES, 0);
    return activeProduct.priceKES + sizeDelta + addonsSum;
  }, [activeProduct, selectedSize, selectedAddons]);

  const toggleAddon = (addon: DishAddon) => {
    setSelectedAddons((prev) =>
      prev.some((a) => a.id === addon.id)
        ? prev.filter((a) => a.id !== addon.id)
        : [...prev, addon],
    );
  };

  const handleAdd = () => {
    if (!activeProduct || !selectedSize) return;
    addToCart({
      cartItemId: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      restaurantId: activeProduct.restaurantId,
      restaurantName: restaurant?.name || 'Tamu Kitchen',
      menuItemId: activeProduct.id,
      name: activeProduct.name,
      imageUrl: activeProduct.imageUrl,
      basePriceKES: activeProduct.priceKES,
      size: selectedSize,
      selectedCustomizations,
      selectedAddons,
      quantity,
      specialInstructions: specialInstructions.trim(),
    });
    setActiveProduct(null);
  };

  return (
    <AnimatePresence>
      {activeProduct && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveProduct(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="product-modal-title"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 40 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative z-10 w-full max-w-2xl max-h-[92vh] bg-[#FAF9F6] rounded-t-3xl md:rounded-2xl border border-[#E6E4DF] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Mobile Drag Handle */}
            <div className="md:hidden w-10 h-1.5 bg-[#D6D3CD] rounded-full mx-auto my-2.5 shrink-0" />

            <div className="overflow-y-auto flex-1">
              <div className="relative aspect-[16/10] bg-[#EFECE6]">
                <ResilientFoodImage
                  src={activeProduct.imageUrl}
                  alt={activeProduct.name}
                  fallbackTitle={activeProduct.name}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => setActiveProduct(null)}
                  aria-label="Close dish details"
                  className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/95 border border-[#E6E4DF] flex items-center justify-center text-[#141413] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-6">
                <div>
                  <p className="text-xs font-medium text-[#B45309]">
                    {restaurant?.name} · {activeProduct.prepTimeMinutes} min prep
                    {activeProduct.calories ? ` · ${activeProduct.calories} kcal` : ''}
                  </p>
                  <div className="mt-1 flex items-start justify-between gap-4">
                    <h2
                      id="product-modal-title"
                      className="font-display text-2xl font-bold text-[#141413]"
                    >
                      {activeProduct.name}
                    </h2>
                    <span className="font-mono text-lg font-bold text-[#141413] tabular-nums shrink-0">
                      {formatKES(activeProduct.priceKES)}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-[#5C5A55] leading-relaxed">
                    {activeProduct.description}
                  </p>
                </div>

                {/* Sizes */}
                {activeProduct.sizes.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#141413]">Choose portion size</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {activeProduct.sizes.map((sz) => {
                        const active = selectedSize?.id === sz.id;
                        return (
                          <button
                            key={sz.id}
                            type="button"
                            onClick={() => setSelectedSize(sz)}
                            className={cn(
                              'flex items-center justify-between px-4 py-3 min-h-[44px] rounded-xl border text-sm transition-colors cursor-pointer',
                              active
                                ? 'border-[#141413] bg-[#141413] text-[#FAF9F6]'
                                : 'border-[#E6E4DF] bg-white text-[#141413] hover:border-[#141413]/50',
                            )}
                          >
                            <span className="font-medium">{sz.name}</span>
                            <span className="font-mono text-xs tabular-nums">
                              {sz.priceDeltaKES > 0 ? `+${formatKES(sz.priceDeltaKES)}` : 'Included'}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Customizations */}
                {activeProduct.customizations.map((cust) => (
                  <div key={cust.id} className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#141413]">{cust.label}</h3>
                      <span className="text-xs text-[#615F59]">
                        {cust.required ? 'Required' : 'Optional'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {cust.choices.map((choice) => {
                        const active = selectedCustomizations[cust.label] === choice;
                        return (
                          <button
                            key={choice}
                            type="button"
                            onClick={() =>
                              setSelectedCustomizations((prev) => ({
                                ...prev,
                                [cust.label]: choice,
                              }))
                            }
                            className={cn(
                              'px-3.5 py-2 min-h-[40px] rounded-lg border text-xs font-medium transition-colors cursor-pointer',
                              active
                                ? 'border-[#D97706] bg-[#FEF3C7] text-[#141413]'
                                : 'border-[#E6E4DF] bg-white text-[#5C5A55] hover:border-[#141413]/40',
                            )}
                          >
                            {choice}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                {/* Add-ons */}
                {activeProduct.addons.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-[#141413]">
                      Add-ons & extras
                    </h3>
                    <div className="bg-white border border-[#E6E4DF] rounded-xl divide-y divide-[#F0EDE6]">
                      {activeProduct.addons.map((addon) => {
                        const checked = selectedAddons.some((a) => a.id === addon.id);
                        return (
                          <button
                            key={addon.id}
                            type="button"
                            onClick={() => toggleAddon(addon)}
                            className="w-full px-4 py-3 min-h-[48px] flex items-center justify-between text-left hover:bg-[#FAF9F6] cursor-pointer"
                          >
                            <span className="flex items-center gap-3">
                              <span
                                className={cn(
                                  'w-5 h-5 rounded border flex items-center justify-center transition-colors',
                                  checked
                                    ? 'bg-[#141413] border-[#141413] text-[#FAF9F6]'
                                    : 'border-[#C9C5BC] bg-white',
                                )}
                              >
                                {checked && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                              </span>
                              <span className="text-sm font-medium text-[#141413]">
                                {addon.name}
                              </span>
                            </span>
                            <span className="font-mono text-xs text-[#5C5A55] tabular-nums">
                              +{formatKES(addon.priceKES)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Special Instructions */}
                <div className="space-y-2">
                  <label
                    htmlFor="dish-instructions"
                    className="block text-sm font-semibold text-[#141413]"
                  >
                    Kitchen note (optional)
                  </label>
                  <textarea
                    id="dish-instructions"
                    rows={2}
                    value={specialInstructions}
                    onChange={(e) => setSpecialInstructions(e.target.value)}
                    placeholder="E.g. Extra lime wedges, sauce on the side, no onions..."
                    className="w-full rounded-xl border border-[#E6E4DF] bg-white px-3.5 py-2.5 text-sm text-[#141413] placeholder:text-[#8C8881] focus:outline-none focus:border-[#141413]"
                  />
                </div>
              </div>
            </div>

            {/* Sticky Bottom Action Bar */}
            <div className="p-4 sm:px-6 bg-white border-t border-[#E6E4DF] flex items-center justify-between gap-4 shrink-0">
              <div className="inline-flex items-center border border-[#E6E4DF] rounded-xl bg-[#FAF9F6]">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label="Decrease quantity"
                  className="w-11 h-11 flex items-center justify-center text-[#141413] cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  aria-label="Increase quantity"
                  className="w-11 h-11 flex items-center justify-center text-[#141413] cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={!activeProduct.isAvailable}
                onClick={handleAdd}
                className="flex-1 h-12 px-5 rounded-xl bg-[#141413] text-[#FAF9F6] text-sm font-semibold hover:bg-[#272725] active:scale-[0.99] transition-all flex items-center justify-between cursor-pointer disabled:opacity-50"
              >
                <span>Add to bag</span>
                <span className="font-mono tabular-nums text-[#E5A00D]">
                  {formatKES(unitPrice * quantity)}
                </span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
