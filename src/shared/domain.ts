import type {
  CartItem,
  DeliveryZone,
  FoodCategorySlug,
  LatLngCoords,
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

export function calculateDistanceKm(a: LatLngCoords, b: LatLngCoords): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  const km = 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(km * 100) / 100;
}

export function findNearestDeliveryZone(
  coords: LatLngCoords,
  zones: DeliveryZone[],
): DeliveryZone | null {
  if (!zones.length) return null;
  let best = zones[0];
  let bestDist = calculateDistanceKm(coords, best.coordinates);
  for (let i = 1; i < zones.length; i += 1) {
    const dist = calculateDistanceKm(coords, zones[i].coordinates);
    if (dist < bestDist) {
      bestDist = dist;
      best = zones[i];
    }
  }
  return best;
}

export function isValidImageUrlOrPath(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/api/uploads/')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function canAccessPortalRole(
  userRole: UserRole | undefined,
  portalRole: 'restaurant' | 'rider' | 'admin',
): boolean {
  if (!userRole) return false;
  if (userRole === 'admin') return true;
  return userRole === portalRole;
}

export function validatePortalRegistrationInput(input: {
  role: string;
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
  restaurantId?: string;
  riderId?: string;
  plateNumber?: string;
}): { valid: boolean; error?: string; formattedPhone?: string } {
  if (input.role !== 'restaurant' && input.role !== 'rider') {
    return { valid: false, error: 'Portal registration supports Restaurant or Rider roles.' };
  }
  if (!input.name || input.name.trim().length < 2) {
    return { valid: false, error: 'Full name or staff display name is required.' };
  }
  const email = input.email?.trim().toLowerCase() || '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { valid: false, error: 'Enter a valid email address.' };
  }
  const phoneCheck = normalizeKenyanPhone(input.phone || '');
  if (!phoneCheck.valid) {
    return { valid: false, error: phoneCheck.error || 'Enter a valid Kenyan mobile number.' };
  }
  if (!input.password || input.password.length < 6) {
    return { valid: false, error: 'Password must be at least 6 characters.' };
  }
  if (input.role === 'restaurant' && !input.restaurantId?.trim()) {
    return { valid: false, error: 'Please select the partner kitchen for this staff account.' };
  }
  if (
    input.role === 'rider' &&
    !input.riderId?.trim() &&
    (!input.plateNumber || input.plateNumber.trim().length < 4)
  ) {
    return {
      valid: false,
      error: 'Select an existing courier profile or enter a valid number plate.',
    };
  }
  return { valid: true, formattedPhone: phoneCheck.formatted };
}

