import type {
  CartItem,
  FoodCategorySlug,
  OrderStatus,
  PromoCode,
  Restaurant,
  UserRole,
} from './types.ts';

export function formatKES(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `KES ${safe.toLocaleString('en-KE')}`;
}

export function normalizeKenyanPhone(raw: string): {
  valid: boolean;
  msisdn: string;
  formatted: string;
  error?: string;
} {
  const cleaned = raw.replace(/[\s\-()]/g, '');
  let digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;

  if (/^0[17]\d{8}$/.test(digits)) {
    digits = `254${digits.slice(1)}`;
  } else if (/^[17]\d{8}$/.test(digits)) {
    digits = `254${digits}`;
  }

  if (!/^254(7\d{8}|1\d{8})$/.test(digits)) {
    return {
      valid: false,
      msisdn: '',
      formatted: raw,
      error: 'Enter a valid Kenyan mobile number (e.g. +254 712 345 678 or 0712 345 678).',
    };
  }

  const local = digits.slice(3);
  const formatted = `+254 ${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6, 9)}`;
  return {
    valid: true,
    msisdn: digits,
    formatted,
  };
}

export function isValidKenyanPhone(raw: string): boolean {
  return normalizeKenyanPhone(raw).valid;
}

export function calculateItemUnitPriceKES(item: CartItem): number {
  const addonsSum = item.selectedAddons.reduce((sum, addon) => sum + addon.priceKES, 0);
  return item.basePriceKES + item.size.priceDeltaKES + addonsSum;
}

export function calculateCartTotals(
  items: CartItem[],
  baseDeliveryFeeKES: number,
  promoCodeInput: string,
  promos: PromoCode[],
): {
  subtotalKES: number;
  deliveryFeeKES: number;
  discountKES: number;
  totalKES: number;
  appliedPromo?: PromoCode;
  promoError?: string;
} {
  const subtotalKES = items.reduce(
    (sum, item) => sum + calculateItemUnitPriceKES(item) * item.quantity,
    0,
  );

  if (items.length === 0) {
    return {
      subtotalKES: 0,
      deliveryFeeKES: 0,
      discountKES: 0,
      totalKES: 0,
    };
  }

  let deliveryFeeKES = Math.max(0, Math.round(baseDeliveryFeeKES));
  let discountKES = 0;
  let appliedPromo: PromoCode | undefined;
  let promoError: string | undefined;

  const trimmedCode = promoCodeInput.trim().toUpperCase();
  if (trimmedCode) {
    const match = promos.find((p) => p.code.toUpperCase() === trimmedCode && p.active);
    if (!match) {
      promoError = `Promo code "${trimmedCode}" is not active or valid.`;
    } else if (subtotalKES < match.minOrderKES) {
      promoError = `Minimum order of ${formatKES(match.minOrderKES)} required for ${match.code}.`;
    } else {
      appliedPromo = match;
      if (match.type === 'percent') {
        discountKES = Math.round((subtotalKES * match.value) / 100);
      } else if (match.type === 'fixed') {
        discountKES = Math.min(subtotalKES, match.value);
      } else if (match.type === 'free_delivery') {
        discountKES = deliveryFeeKES;
        deliveryFeeKES = 0;
      }
    }
  }

  const totalKES = Math.max(
    0,
    subtotalKES + deliveryFeeKES - (appliedPromo?.type === 'free_delivery' ? 0 : discountKES),
  );

  return {
    subtotalKES,
    deliveryFeeKES,
    discountKES,
    totalKES,
    appliedPromo,
    promoError,
  };
}

export type RestaurantSortOption = 'recommended' | 'rating' | 'fastest' | 'lowest_fee';

export function filterAndSortRestaurants(
  restaurants: Restaurant[],
  options: {
    category: FoodCategorySlug;
    searchQuery: string;
    onlyOpen?: boolean;
    estateFilter?: string;
    sortBy?: RestaurantSortOption;
  },
): Restaurant[] {
  const query = options.searchQuery.trim().toLowerCase();
  const estateFilter = options.estateFilter?.trim().toLowerCase();

  const filtered = restaurants.filter((rest) => {
    if (options.onlyOpen && !rest.isOpen) return false;
    if (options.category !== 'all' && !rest.categories.includes(options.category)) {
      return false;
    }
    if (estateFilter && estateFilter !== 'all' && rest.estate.toLowerCase() !== estateFilter) {
      return false;
    }
    if (query) {
      const haystack = [
        rest.name,
        rest.cuisine,
        rest.estate,
        rest.description,
        ...rest.categories,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  switch (options.sortBy) {
    case 'rating':
      sorted.sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount);
      break;
    case 'fastest':
      sorted.sort((a, b) => a.etaSortMinutes - b.etaSortMinutes);
      break;
    case 'lowest_fee':
      sorted.sort((a, b) => a.deliveryFeeKES - b.deliveryFeeKES);
      break;
    case 'recommended':
    default:
      sorted.sort(
        (a, b) =>
          Number(b.isOpen) - Number(a.isOpen) ||
          b.rating * Math.log10(b.reviewCount + 10) - a.rating * Math.log10(a.reviewCount + 10),
      );
      break;
  }

  return sorted;
}

const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  order_confirmed: ['restaurant_preparing', 'rejected'],
  restaurant_preparing: ['order_ready', 'rejected'],
  order_ready: ['rider_assigned', 'out_for_delivery'],
  rider_assigned: ['out_for_delivery'],
  out_for_delivery: ['delivered'],
  delivered: [],
  rejected: [],
};

export function canTransitionOrderStatus(
  current: OrderStatus,
  next: OrderStatus,
  actorRole: UserRole,
): boolean {
  if (actorRole === 'admin') {
    return current !== next && current !== 'delivered' && current !== 'rejected';
  }
  const allowed = ORDER_TRANSITIONS[current] ?? [];
  if (!allowed.includes(next)) return false;

  if (actorRole === 'restaurant') {
    return next === 'restaurant_preparing' || next === 'order_ready' || next === 'rejected';
  }
  if (actorRole === 'rider') {
    return next === 'rider_assigned' || next === 'out_for_delivery' || next === 'delivered';
  }
  return false;
}

export const ORDER_STAGE_META: Record<
  OrderStatus,
  { label: string; description: string; stepIndex: number }
> = {
  order_confirmed: {
    label: 'Order Confirmed',
    description: 'Your order is confirmed and sent to the kitchen.',
    stepIndex: 0,
  },
  restaurant_preparing: {
    label: 'Restaurant Preparing',
    description: 'Chefs are grilling and plating your meal fresh.',
    stepIndex: 1,
  },
  order_ready: {
    label: 'Order Ready',
    description: 'Packed and sealed for rider pickup.',
    stepIndex: 2,
  },
  rider_assigned: {
    label: 'Rider Assigned',
    description: 'A Tamu courier is heading to the restaurant.',
    stepIndex: 3,
  },
  out_for_delivery: {
    label: 'Out for Delivery',
    description: 'Your meal is on the way to your estate.',
    stepIndex: 4,
  },
  delivered: {
    label: 'Delivered',
    description: 'Delivered safely. Enjoy your meal!',
    stepIndex: 5,
  },
  rejected: {
    label: 'Order Cancelled',
    description: 'This order could not be fulfilled by the kitchen.',
    stepIndex: -1,
  },
};
