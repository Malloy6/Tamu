import React, { useState } from 'react';
import {
  CakeSlice,
  Croissant,
  CupSoda,
  Drumstick,
  Flame,
  Leaf,
  Pizza,
  Sandwich,
  Soup,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import type { FoodCategorySlug } from '../shared/types';

export function CategoryIcon({
  slug,
  className = 'w-5 h-5',
}: {
  slug: FoodCategorySlug;
  className?: string;
}) {
  switch (slug) {
    case 'burgers':
      return <Sandwich className={className} strokeWidth={1.75} />;
    case 'pizza':
      return <Pizza className={className} strokeWidth={1.75} />;
    case 'chicken':
      return <Drumstick className={className} strokeWidth={1.75} />;
    case 'grilled':
      return <Flame className={className} strokeWidth={1.75} />;
    case 'platters':
      return <UtensilsCrossed className={className} strokeWidth={1.75} />;
    case 'african':
      return <Soup className={className} strokeWidth={1.75} />;
    case 'snacks':
      return <Croissant className={className} strokeWidth={1.75} />;
    case 'drinks':
      return <CupSoda className={className} strokeWidth={1.75} />;
    case 'desserts':
      return <CakeSlice className={className} strokeWidth={1.75} />;
    case 'healthy':
      return <Leaf className={className} strokeWidth={1.75} />;
    default:
      return <Utensils className={className} strokeWidth={1.75} />;
  }
}

export function ResilientFoodImage({
  src,
  alt,
  className = '',
  fallbackTitle,
}: {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#EFECE6] text-[#5C5A55] ${className}`}
        role="img"
        aria-label={alt}
      >
        <UtensilsCrossed className="w-7 h-7 mb-2 text-[#B45309]" strokeWidth={1.5} />
        {fallbackTitle && (
          <span className="text-xs font-medium px-3 text-center line-clamp-2">
            {fallbackTitle}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}
