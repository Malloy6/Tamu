import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  calculateDistanceKm,
  canAccessPortalRole,
  canTransitionOrderStatus,
  filterAndSortRestaurants,
  findNearestDeliveryZone,
  formatKES,
  isValidImageUrlOrPath,
  normalizeKenyanPhone,
  validatePortalRegistrationInput,
} from './domain.ts';
import type { CartItem, DeliveryZone, PromoCode, Restaurant } from './types.ts';

const SAMPLE_PROMOS: PromoCode[] = [
  {
    code: 'KARIBU10',
    description: '10% off orders above KES 800',
    type: 'percent',
    value: 10,
    minOrderKES: 800,
    active: true,
  },
  {
    code: 'FREEDEL',
    description: 'Free delivery above KES 1,200',
    type: 'free_delivery',
    value: 0,
    minOrderKES: 1200,
    active: true,
  },
];

const SAMPLE_CART: CartItem[] = [
  {
    cartItemId: 'ci-1',
    restaurantId: 'r-1',
    restaurantName: 'Nyama & Ember',
    menuItemId: 'm-1',
    name: 'Charcoal Beef Ribs',
    imageUrl: '',
    basePriceKES: 1400,
    size: { id: 'lg', name: 'Large', priceDeltaKES: 300 },
    selectedCustomizations: { Spice: 'Medium' },
    selectedAddons: [{ id: 'a-1', name: 'Kachumbari', priceKES: 150 }],
    quantity: 2,
    specialInstructions: '',
  },
];

test('formatKES formats Kenyan Shillings cleanly', () => {
  assert.equal(formatKES(1450), 'KES 1,450');
  assert.equal(formatKES(0), 'KES 0');
});

test('normalizeKenyanPhone accepts 07xx, 01xx, +254, and rejects invalid numbers', () => {
  const local = normalizeKenyanPhone('0712 345 678');
  assert.equal(local.valid, true);
  assert.equal(local.msisdn, '254712345678');
  assert.equal(local.formatted, '+254 712 345 678');

  const intl = normalizeKenyanPhone('+254112987654');
  assert.equal(intl.valid, true);
  assert.equal(intl.msisdn, '254112987654');

  const invalid = normalizeKenyanPhone('0812345678');
  assert.equal(invalid.valid, false);
});

test('calculateCartTotals computes size deltas, add-ons, and percentage promo', () => {
  // Unit price = 1400 + 300 + 150 = 1850; x2 = 3700; 10% off = 370; + 180 delivery = 3510
  const result = calculateCartTotals(SAMPLE_CART, 180, 'karibu10', SAMPLE_PROMOS);
  assert.equal(result.subtotalKES, 3700);
  assert.equal(result.discountKES, 370);
  assert.equal(result.deliveryFeeKES, 180);
  assert.equal(result.totalKES, 3510);
});

test('calculateCartTotals waives delivery fee with FREEDEL promo', () => {
  const result = calculateCartTotals(SAMPLE_CART, 200, 'FREEDEL', SAMPLE_PROMOS);
  assert.equal(result.deliveryFeeKES, 0);
  assert.equal(result.discountKES, 200);
  assert.equal(result.totalKES, 3700);
});

test('filterAndSortRestaurants filters by category and sorts by fastest ETA', () => {
  const restaurants: Restaurant[] = [
    {
      id: '1',
      name: 'Nyama & Ember',
      slug: 'nyama',
      cuisine: 'African Grill',
      categories: ['african', 'grilled'],
      rating: 4.9,
      reviewCount: 300,
      etaMinutes: '35-45 min',
      etaSortMinutes: 40,
      deliveryFeeKES: 180,
      isOpen: true,
      estate: 'Kilimani',
      county: 'Nairobi',
      address: 'Argwings Kodhek Rd',
      coordinates: { lat: -1.2898, lng: 36.7879 },
      imageUrl: '',
      description: 'Charcoal ribs',
    },
    {
      id: '2',
      name: 'Savanna Smash',
      slug: 'savanna',
      cuisine: 'Burgers',
      categories: ['burgers'],
      rating: 4.7,
      reviewCount: 200,
      etaMinutes: '20-30 min',
      etaSortMinutes: 25,
      deliveryFeeKES: 150,
      isOpen: true,
      estate: 'Westlands',
      county: 'Nairobi',
      address: 'Woodvale Grove',
      coordinates: { lat: -1.2647, lng: 36.8019 },
      imageUrl: '',
      description: 'Smash burgers',
    },
  ];

  const africanOnly = filterAndSortRestaurants(restaurants, {
    category: 'african',
    searchQuery: '',
  });
  assert.equal(africanOnly.length, 1);
  assert.equal(africanOnly[0].id, '1');

  const fastest = filterAndSortRestaurants(restaurants, {
    category: 'all',
    searchQuery: '',
    sortBy: 'fastest',
  });
  assert.equal(fastest[0].id, '2');
});

test('canTransitionOrderStatus enforces role-based state transitions', () => {
  assert.equal(
    canTransitionOrderStatus('order_confirmed', 'restaurant_preparing', 'restaurant'),
    true,
  );
  assert.equal(canTransitionOrderStatus('order_confirmed', 'delivered', 'restaurant'), false);
  assert.equal(canTransitionOrderStatus('order_ready', 'out_for_delivery', 'rider'), true);
  assert.equal(canTransitionOrderStatus('out_for_delivery', 'delivered', 'rider'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'order_confirmed', 'admin'), false);
});

test('calculateDistanceKm and findNearestDeliveryZone compute Nairobi distances accurately', () => {
  const kilimani = { lat: -1.2898, lng: 36.7879 };
  const westlands = { lat: -1.2647, lng: 36.8019 };
  const km = calculateDistanceKm(kilimani, westlands);
  assert.ok(km > 2.5 && km < 4.0, `Expected ~3.2km, got ${km}`);

  const zones: DeliveryZone[] = [
    {
      id: 'z-kilimani',
      county: 'Nairobi',
      town: 'Nairobi',
      estate: 'Kilimani',
      feeKES: 150,
      etaMinutes: '25-35 min',
      coordinates: kilimani,
    },
    {
      id: 'z-westlands',
      county: 'Nairobi',
      town: 'Nairobi',
      estate: 'Westlands',
      feeKES: 180,
      etaMinutes: '25-40 min',
      coordinates: westlands,
    },
  ];
  const nearest = findNearestDeliveryZone({ lat: -1.266, lng: 36.801 }, zones);
  assert.equal(nearest?.id, 'z-westlands');
});

test('isValidImageUrlOrPath accepts safe asset, upload, and http(s) URLs only', () => {
  assert.equal(isValidImageUrlOrPath('/api/uploads/dish-1.png'), true);
  assert.equal(isValidImageUrlOrPath('/src/assets/images/hero.jpg'), true);
  assert.equal(isValidImageUrlOrPath('https://images.example.com/food.jpg'), true);
  assert.equal(isValidImageUrlOrPath('javascript:alert(1)'), false);
  assert.equal(isValidImageUrlOrPath(''), false);
});

test('canAccessPortalRole enforces scoped role checks and admin access', () => {
  assert.equal(canAccessPortalRole(undefined, 'restaurant'), false);
  assert.equal(canAccessPortalRole('customer', 'restaurant'), false);
  assert.equal(canAccessPortalRole('restaurant', 'restaurant'), true);
  assert.equal(canAccessPortalRole('restaurant', 'rider'), false);
  assert.equal(canAccessPortalRole('rider', 'rider'), true);
  assert.equal(canAccessPortalRole('admin', 'rider'), true);
  assert.equal(canAccessPortalRole('admin', 'admin'), true);
});

test('validatePortalRegistrationInput validates kitchen and rider onboarding inputs', () => {
  const validKitchen = validatePortalRegistrationInput({
    role: 'restaurant',
    name: 'Chef Wanjiru',
    email: 'wanjiru@nyama.co.ke',
    phone: '0712345678',
    password: 'SecretPassword1',
    restaurantId: 'rest-nyama-ember',
  });
  assert.equal(validKitchen.valid, true);
  assert.equal(validKitchen.formattedPhone, '+254 712 345 678');

  const missingPlate = validatePortalRegistrationInput({
    role: 'rider',
    name: 'Kevin Otieno',
    email: 'kevin@riders.tamu.co.ke',
    phone: '0722111222',
    password: 'SecretPassword1',
  });
  assert.equal(missingPlate.valid, false);

  const validNewRider = validatePortalRegistrationInput({
    role: 'rider',
    name: 'Kevin Otieno',
    email: 'kevin@riders.tamu.co.ke',
    phone: '0722111222',
    password: 'SecretPassword1',
    plateNumber: 'KMFJ 309P',
  });
  assert.equal(validNewRider.valid, true);
});

