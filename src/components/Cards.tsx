import React from 'react';
import { Heart, Plus, Star } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext';
import { formatKES } from '../shared/domain';
import type { MenuItem, Restaurant } from '../shared/types';
import { cn } from '../utils/cn';
import { ResilientFoodImage } from './FoodVisuals';

export function RestaurantCard({ restaurant }: { restaurant: Restaurant }) {
  const {
    setActiveRestaurant,
    favoriteRestaurantIds,
    toggleFavoriteRestaurant,
  } = useApp();
  const isFav = favoriteRestaurantIds.includes(restaurant.id);

  return (
    <motion.article
      whileHover={{ y: -2 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="group bg-white border border-[#E6E4DF] rounded-xl overflow-hidden flex flex-col transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-[#F2EFE9]">
        <button
          type="button"
          onClick={() => setActiveRestaurant(restaurant)}
          className="w-full h-full block text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D97706]"
          aria-label={`View menu for ${restaurant.name}`}
        >
          <ResilientFoodImage
            src={restaurant.imageUrl}
            alt={restaurant.name}
            fallbackTitle={restaurant.name}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          {!restaurant.isOpen && (
            <div className="absolute inset-0 bg-[#141413]/65 flex items-center justify-center">
              <span className="text-xs font-medium tracking-wide text-[#FAF9F6] px-3 py-1.5 rounded-md bg-[#141413]/90">
                Opens tomorrow · 11:00 AM
              </span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleFavoriteRestaurant(restaurant.id)}
          aria-label={
            isFav
              ? `Remove ${restaurant.name} from favorites`
              : `Save ${restaurant.name} to favorites`
          }
          className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 border border-[#E6E4DF] flex items-center justify-center text-[#141413] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <Heart
            className={cn('w-4 h-4', isFav ? 'fill-[#D97706] text-[#D97706]' : 'text-[#141413]')}
            strokeWidth={1.9}
          />
        </button>
      </div>

      <button
        type="button"
        onClick={() => setActiveRestaurant(restaurant)}
        className="p-4 flex-1 flex flex-col justify-between text-left cursor-pointer"
      >
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-[#141413] leading-snug">
              {restaurant.name}
            </h3>
            <span className="inline-flex items-center gap-1 text-sm font-medium text-[#141413] tabular-nums shrink-0">
              <Star className="w-3.5 h-3.5 fill-[#E5A00D] text-[#E5A00D]" />
              {restaurant.rating.toFixed(1)}
            </span>
          </div>

          <p className="mt-1 text-xs text-[#615F59] truncate">
            {restaurant.cuisine} · {restaurant.estate}
          </p>
        </div>

        <div className="mt-3 pt-3 border-t border-[#F0EDE6] flex items-center justify-between gap-2 text-xs text-[#5C5A55] tabular-nums">
          <span className="shrink-0">
            {restaurant.etaMinutes} · {formatKES(restaurant.deliveryFeeKES)} fee
          </span>
          {restaurant.promoLabel ? (
            <span className="font-medium text-[#B45309] truncate text-right">
              {restaurant.promoLabel}
            </span>
          ) : (
            <span className="text-[#615F59] shrink-0">{restaurant.isOpen ? 'Open now' : 'Closed'}</span>
          )}
        </div>
      </button>
    </motion.article>
  );
}

export function MenuItemCard({
  item,
  restaurantName,
}: {
  item: MenuItem;
  restaurantName?: string;
}) {
  const { setActiveProduct, favoriteMenuItemIds, toggleFavoriteMenuItem } = useApp();
  const isFav = favoriteMenuItemIds.includes(item.id);

  return (
    <motion.article
      whileHover={{ y: -2 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="bg-white border border-[#E6E4DF] rounded-xl overflow-hidden flex flex-col transition-shadow hover:shadow-md"
    >
      <div className="relative aspect-[4/3] overflow-hidden bg-[#F2EFE9]">
        <button
          type="button"
          onClick={() => setActiveProduct(item)}
          className="w-full h-full block cursor-pointer"
          aria-label={`Customize and order ${item.name}`}
        >
          <ResilientFoodImage
            src={item.imageUrl}
            alt={item.name}
            fallbackTitle={item.name}
            className="w-full h-full object-cover transition-transform duration-300 hover:scale-[1.03]"
          />
          {!item.isAvailable && (
            <div className="absolute inset-0 bg-[#141413]/65 flex items-center justify-center">
              <span className="text-xs font-medium text-[#FAF9F6] px-3 py-1 rounded bg-[#141413]">
                Sold out today
              </span>
            </div>
          )}
        </button>

        <button
          type="button"
          onClick={() => toggleFavoriteMenuItem(item.id)}
          aria-label={
            isFav ? `Remove ${item.name} from favorites` : `Save ${item.name} to favorites`
          }
          className="absolute top-3 right-3 w-10 h-10 rounded-full bg-white/95 border border-[#E6E4DF] flex items-center justify-center hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <Heart
            className={cn('w-4 h-4', isFav ? 'fill-[#D97706] text-[#D97706]' : 'text-[#141413]')}
            strokeWidth={1.9}
          />
        </button>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          <p className="text-xs text-[#615F59] truncate">
            {restaurantName || 'Curated Kitchen'} · {item.prepTimeMinutes} min prep
          </p>
          <button
            type="button"
            onClick={() => setActiveProduct(item)}
            className="mt-1 text-left cursor-pointer"
          >
            <h3 className="font-display text-base font-semibold text-[#141413] leading-snug hover:text-[#B45309] transition-colors">
              {item.name}
            </h3>
          </button>
          <p className="mt-1.5 text-xs text-[#615F59] line-clamp-2 leading-relaxed">
            {item.description}
          </p>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 tabular-nums">
            <span className="font-mono text-sm font-semibold text-[#141413]">
              {formatKES(item.priceKES)}
            </span>
            {item.originalPriceKES && item.originalPriceKES > item.priceKES && (
              <span className="font-mono text-xs text-[#8C8881] line-through">
                {formatKES(item.originalPriceKES)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={!item.isAvailable}
            onClick={() => setActiveProduct(item)}
            className={cn(
              'inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer',
              item.isAvailable
                ? 'bg-[#141413] text-[#FAF9F6] hover:bg-[#D97706] hover:text-[#141413]'
                : 'bg-[#E6E4DF] text-[#8C8881] cursor-not-allowed',
            )}
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>Select</span>
          </button>
        </div>
      </div>
    </motion.article>
  );
}
