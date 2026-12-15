export type UserRole = 'customer' | 'restaurant' | 'rider' | 'admin';

export type OrderStatus =
  | 'order_confirmed'
  | 'restaurant_preparing'
  | 'order_ready'
  | 'rider_assigned'
  | 'out_for_delivery'
  | 'delivered'
  | 'rejected';

export type PaymentMethod = 'mpesa' | 'cash_on_delivery' | 'card';

export type PaymentStatus = 'pending' | 'stk_pushed' | 'paid' | 'failed' | 'cod_due';

export type FoodCategorySlug =
  | 'all'
  | 'burgers'
  | 'pizza'
  | 'chicken'
  | 'grilled'
  | 'platters'
  | 'african'
  | 'snacks'
  | 'drinks'
  | 'desserts'
  | 'healthy';

export interface FoodCategory {
  slug: FoodCategorySlug;
  name: string;
  tagline: string;
  accentHex: string;
}

export interface LatLngCoords {
  lat: number;
  lng: number;
}

export interface DeliveryZone {
  id: string;
  county: string;
  town: string;
  estate: string;
  feeKES: number;
  etaMinutes: string;
  coordinates: LatLngCoords;
}

export interface DishSize {
  id: string;
  name: string;
  priceDeltaKES: number;
}

export interface DishAddon {
  id: string;
  name: string;
  priceKES: number;
}

export interface DishCustomizationOption {
  id: string;
  label: string;
  choices: string[];
  required: boolean;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: Exclude<FoodCategorySlug, 'all'>;
  priceKES: number;
  imageUrl: string;
  isAvailable: boolean;
  isBestSeller?: boolean;
  isRecommended?: boolean;
  isSpecialOffer?: boolean;
  originalPriceKES?: number;
  prepTimeMinutes: number;
  calories?: number;
  sizes: DishSize[];
  addons: DishAddon[];
  customizations: DishCustomizationOption[];
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  cuisine: string;
  categories: Exclude<FoodCategorySlug, 'all'>[];
  rating: number;
  reviewCount: number;
  etaMinutes: string;
  etaSortMinutes: number;
  deliveryFeeKES: number;
  promoLabel?: string;
  isOpen: boolean;
  estate: string;
  county: string;
  address: string;
  coordinates: LatLngCoords;
  imageUrl: string;
  featuredCollection?: string;
  description: string;
}

export interface CartItem {
  cartItemId: string;
  restaurantId: string;
  restaurantName: string;
  menuItemId: string;
  name: string;
  imageUrl: string;
  basePriceKES: number;
  size: DishSize;
  selectedCustomizations: Record<string, string>;
  selectedAddons: DishAddon[];
  quantity: number;
  specialInstructions: string;
}

export interface PromoCode {
  code: string;
  description: string;
  type: 'percent' | 'fixed' | 'free_delivery';
  value: number;
  minOrderKES: number;
  active: boolean;
}

export interface SavedAddress {
  id: string;
  label: string;
  county: string;
  town: string;
  estate: string;
  streetDetails: string;
  coordinates?: LatLngCoords;
  placeId?: string;
  formattedAddress?: string;
  isDefault: boolean;
}

export interface OrderTimelineEvent {
  status: OrderStatus;
  label: string;
  timestamp: string;
  note?: string;
}

export interface OrderPaymentDetails {
  method: PaymentMethod;
  status: PaymentStatus;
  phoneNumber?: string;
  checkoutRequestId?: string;
  merchantRequestId?: string;
  mpesaReceiptNumber?: string;
  amountKES: number;
  verifiedAt?: string;
  mode?: 'daraja_live' | 'daraja_sandbox_simulated';
}

export interface OrderItemSnapshot {
  menuItemId: string;
  name: string;
  quantity: number;
  unitPriceKES: number;
  lineTotalKES: number;
  sizeName: string;
  customizationsSummary: string;
  addonsSummary: string;
  specialInstructions: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  restaurantId: string;
  restaurantName: string;
  restaurantEstate: string;
  riderId?: string;
  riderName?: string;
  riderPhone?: string;
  riderPlate?: string;
  items: OrderItemSnapshot[];
  deliveryAddress: {
    county: string;
    town: string;
    estate: string;
    streetDetails: string;
    coordinates?: LatLngCoords;
    placeId?: string;
  };
  pickupCoordinates?: LatLngCoords;
  dropoffCoordinates?: LatLngCoords;
  riderCoordinates?: LatLngCoords;
  distanceKm?: number;
  deliveryInstructions: string;
  subtotalKES: number;
  deliveryFeeKES: number;
  discountKES: number;
  totalKES: number;
  promoCode?: string;
  status: OrderStatus;
  payment: OrderPaymentDetails;
  estimatedArrivalText: string;
  timeline: OrderTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface RiderProfile {
  id: string;
  name: string;
  phone: string;
  vehicleType: 'Motorbike' | 'Electric Bike';
  plateNumber: string;
  zone: string;
  isOnline: boolean;
  currentLocation?: LatLngCoords;
  completedDeliveries: number;
  todayEarningsKES: number;
  totalEarningsKES: number;
  rating: number;
}

export interface CustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  defaultEstate: string;
  orderCount: number;
  totalSpentKES: number;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  restaurantId?: string;
  riderId?: string;
}
