import React, { useMemo } from 'react';
import { Clock, Heart, MapPin, Star, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { formatKES } from '../shared/domain';
import { cn } from '../utils/cn';
import { MenuItemCard } from './Cards';
import { ResilientFoodImage } from './FoodVisuals';

export function RestaurantModal() {
  const {
    activeRestaurant,
    setActiveRestaurant,
    menuItems,
    favoriteRestaurantIds,
    toggleFavoriteRestaurant,
  } = useApp();

  const restaurantDishes = useMemo(() => {
    if (!activeRestaurant) return [];
    return menuItems.filter((m) => m.restaurantId === activeRestaurant.id);
  }, [activeRestaurant, menuItems]);

  return (
    <AnimatePresence>
      {activeRestaurant && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveRestaurant(null)}
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="restaurant-modal-title"
            initial={{ opacity: 0, y: 36 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 36 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative z-10 w-full max-w-4xl max-h-[90vh] bg-[#FAF9F6] rounded-t-3xl md:rounded-2xl border border-[#E6E4DF] shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header Cover */}
            <div className="relative h-52 sm:h-64 shrink-0 bg-[#141413]">
              <ResilientFoodImage
                src={activeRestaurant.imageUrl}
                alt={activeRestaurant.name}
                fallbackTitle={activeRestaurant.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />

              <div className="absolute top-4 right-4 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleFavoriteRestaurant(activeRestaurant.id)}
                  aria-label="Toggle favorite restaurant"
                  className="w-10 h-10 rounded-full bg-white/95 text-[#141413] flex items-center justify-center cursor-pointer"
                >
                  <Heart
                    className={cn(
                      'w-4 h-4',
                      favoriteRestaurantIds.includes(activeRestaurant.id)
                        ? 'fill-[#D97706] text-[#D97706]'
                        : 'text-[#141413]',
                    )}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveRestaurant(null)}
                  aria-label="Close restaurant menu"
                  className="w-10 h-10 rounded-full bg-white/95 text-[#141413] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="absolute bottom-5 left-6 right-6 text-[#FAF9F6]">
                <p className="text-xs text-[#E5A00D] font-medium">
                  {activeRestaurant.cuisine} · {activeRestaurant.estate}, {activeRestaurant.county}
                </p>
                <h2
                  id="restaurant-modal-title"
                  className="font-display text-2xl sm:text-3xl font-bold mt-1"
                >
                  {activeRestaurant.name}
                </h2>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#E6E4DF] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 fill-[#E5A00D] text-[#E5A00D]" />
                    {activeRestaurant.rating.toFixed(1)} ({activeRestaurant.reviewCount} reviews)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {activeRestaurant.etaMinutes}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {activeRestaurant.address} · {formatKES(activeRestaurant.deliveryFeeKES)} fee
                  </span>
                </div>
              </div>
            </div>

            {/* Menu Body */}
            <div className="p-6 overflow-y-auto space-y-6">
              <p className="text-sm text-[#5C5A55] leading-relaxed">
                {activeRestaurant.description}
              </p>

              <div>
                <h3 className="font-display text-lg font-bold text-[#141413] mb-4">
                  Full menu ({restaurantDishes.length})
                </h3>
                {restaurantDishes.length === 0 ? (
                  <p className="text-sm text-[#615F59]">
                    Kitchen menu is currently being updated.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {restaurantDishes.map((dish) => (
                      <MenuItemCard
                        key={dish.id}
                        item={dish}
                        restaurantName={activeRestaurant.name}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
