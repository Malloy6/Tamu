import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { calculateCartTotals } from '../shared/domain';
import type {
  AuthUser,
  CartItem,
  DeliveryZone,
  FoodCategory,
  FoodCategorySlug,
  MenuItem,
  Order,
  PromoCode,
  Restaurant,
  SavedAddress,
} from '../shared/types';

export type AppSection =
  | 'home'
  | 'explore'
  | 'orders'
  | 'favorites'
  | 'profile'
  | 'portals';

export type PortalTab = 'restaurant' | 'rider' | 'admin';

export interface PortalSession {
  user: AuthUser;
  token: string;
}

interface NotificationPreferences {
  orderUpdates: boolean;
  mpesaReceipts: boolean;
  curatedOffers: boolean;
}

interface AppContextValue {
  loading: boolean;
  error: string | null;
  activeSection: AppSection;
  setActiveSection: (s: AppSection) => void;
  activePortal: PortalTab;
  setActivePortal: (p: PortalTab) => void;
  categories: FoodCategory[];
  zones: DeliveryZone[];
  restaurants: Restaurant[];
  menuItems: MenuItem[];
  promos: PromoCode[];
  orders: Order[];
  selectedZone: DeliveryZone;
  setSelectedZoneId: (id: string) => void;
  selectedCategory: FoodCategorySlug;
  setSelectedCategory: (slug: FoodCategorySlug) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  cart: CartItem[];
  cartCount: number;
  promoCodeInput: string;
  setPromoCodeInput: (code: string) => void;
  cartTotals: ReturnType<typeof calculateCartTotals>;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  checkoutOpen: boolean;
  setCheckoutOpen: (open: boolean) => void;
  activeRestaurant: Restaurant | null;
  setActiveRestaurant: (r: Restaurant | null) => void;
  activeProduct: MenuItem | null;
  setActiveProduct: (m: MenuItem | null) => void;
  trackedOrderId: string | null;
  setTrackedOrderId: (id: string | null) => void;
  favoriteRestaurantIds: string[];
  favoriteMenuItemIds: string[];
  toggleFavoriteRestaurant: (id: string) => void;
  toggleFavoriteMenuItem: (id: string) => void;
  addToCart: (item: CartItem) => void;
  updateCartQuantity: (cartItemId: string, delta: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;
  savedAddresses: SavedAddress[];
  addSavedAddress: (addr: Omit<SavedAddress, 'id'>) => void;
  removeSavedAddress: (id: string) => void;
  setDefaultAddress: (id: string) => void;
  defaultMpesaPhone: string;
  setDefaultMpesaPhone: (phone: string) => void;
  notifPrefs: NotificationPreferences;
  setNotifPrefs: (prefs: NotificationPreferences) => void;
  authUser: AuthUser | null;
  authToken: string | null;
  setSession: (user: AuthUser | null, token: string | null) => void;
  portalSessions: Partial<Record<PortalTab, PortalSession>>;
  setPortalSession: (portal: PortalTab, session: PortalSession | null) => void;
  clearPortalSession: (portal: PortalTab) => void;
  refreshCatalog: () => Promise<void>;
  refreshOrders: () => Promise<void>;
  upsertOrderInState: (order: Order) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_ADDRESSES: SavedAddress[] = [
  {
    id: 'addr-1',
    label: 'Home — Kilimani',
    county: 'Nairobi',
    town: 'Nairobi',
    estate: 'Kilimani',
    streetDetails: 'Lenana Rd, Oakwood Suites Apt 4B',
    coordinates: { lat: -1.2889, lng: 36.7988 },
    isDefault: true,
  },
  {
    id: 'addr-2',
    label: 'Office — Westlands',
    county: 'Nairobi',
    town: 'Nairobi',
    estate: 'Westlands',
    streetDetails: 'Woodvale Grove, Delta Corner 6th Floor',
    coordinates: { lat: -1.2647, lng: 36.8019 },
    isDefault: false,
  },
];

function readLocalStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<AppSection>('home');
  const [activePortal, setActivePortal] = useState<PortalTab>('restaurant');

  const [categories, setCategories] = useState<FoodCategory[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [selectedZoneId, setSelectedZoneIdState] = useState<string>(() =>
    readLocalStorage('tamu_zone_id', 'z-kilimani'),
  );
  const [selectedCategory, setSelectedCategory] = useState<FoodCategorySlug>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [cart, setCart] = useState<CartItem[]>(() => readLocalStorage('tamu_cart', []));
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [activeRestaurant, setActiveRestaurant] = useState<Restaurant | null>(null);
  const [activeProduct, setActiveProduct] = useState<MenuItem | null>(null);
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);

  const [favoriteRestaurantIds, setFavoriteRestaurantIds] = useState<string[]>(() =>
    readLocalStorage('tamu_fav_restaurants', ['rest-nyama-ember', 'rest-forno-kileleshwa']),
  );
  const [favoriteMenuItemIds, setFavoriteMenuItemIds] = useState<string[]>(() =>
    readLocalStorage('tamu_fav_items', ['item-nyama-ribs', 'item-smash-double']),
  );
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(() =>
    readLocalStorage('tamu_addresses', DEFAULT_ADDRESSES),
  );
  const [defaultMpesaPhone, setDefaultMpesaPhoneState] = useState<string>(() =>
    readLocalStorage('tamu_mpesa_phone', '+254 712 345 678'),
  );
  const [notifPrefs, setNotifPrefsState] = useState<NotificationPreferences>(() =>
    readLocalStorage('tamu_notif_prefs', {
      orderUpdates: true,
      mpesaReceipts: true,
      curatedOffers: false,
    }),
  );

  // Auth token kept strictly in React memory (never localStorage)
  const [authUser, setAuthUser] = useState<AuthUser | null>({
    id: 'cust-amina',
    name: 'Amina Hassan',
    email: 'amina.hassan@example.co.ke',
    phone: '+254 712 345 678',
    role: 'customer',
  });
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [portalSessions, setPortalSessions] = useState<Partial<Record<PortalTab, PortalSession>>>({});
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    localStorage.setItem('tamu_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('tamu_fav_restaurants', JSON.stringify(favoriteRestaurantIds));
  }, [favoriteRestaurantIds]);

  useEffect(() => {
    localStorage.setItem('tamu_fav_items', JSON.stringify(favoriteMenuItemIds));
  }, [favoriteMenuItemIds]);

  useEffect(() => {
    localStorage.setItem('tamu_addresses', JSON.stringify(savedAddresses));
  }, [savedAddresses]);

  const setSelectedZoneId = useCallback((id: string) => {
    setSelectedZoneIdState(id);
    localStorage.setItem('tamu_zone_id', JSON.stringify(id));
  }, []);

  const setDefaultMpesaPhone = useCallback((phone: string) => {
    setDefaultMpesaPhoneState(phone);
    localStorage.setItem('tamu_mpesa_phone', JSON.stringify(phone));
  }, []);

  const setNotifPrefs = useCallback((prefs: NotificationPreferences) => {
    setNotifPrefsState(prefs);
    localStorage.setItem('tamu_notif_prefs', JSON.stringify(prefs));
  }, []);

  const setSession = useCallback((user: AuthUser | null, token: string | null) => {
    setAuthUser(user);
    setAuthToken(token);
  }, []);

  const setPortalSession = useCallback((portal: PortalTab, session: PortalSession | null) => {
    setPortalSessions((prev) => {
      if (!session) {
        const next = { ...prev };
        delete next[portal];
        return next;
      }
      return { ...prev, [portal]: session };
    });
  }, []);

  const clearPortalSession = useCallback((portal: PortalTab) => {
    setPortalSessions((prev) => {
      const next = { ...prev };
      delete next[portal];
      return next;
    });
  }, []);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Unable to load menu catalog.');
      const data = await res.json();
      setCategories(data.categories || []);
      setZones(data.zones || []);
      setRestaurants(data.restaurants || []);
      setMenuItems(data.menuItems || []);
      setPromos(data.promos || []);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load catalog.');
    }
  }, []);

  const refreshOrders = useCallback(async () => {
    try {
      const res = await fetch('/api/orders');
      if (!res.ok) return;
      const data = await res.json();
      const list = (data.orders || []) as Order[];
      setOrders(list);
      setTrackedOrderId((prev) => prev || list[0]?.id || null);
    } catch {
      // Non-fatal background refresh
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      await Promise.all([refreshCatalog(), refreshOrders()]);
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [refreshCatalog, refreshOrders]);

  const upsertOrderInState = useCallback((updated: Order) => {
    setOrders((prev) => {
      const idx = prev.findIndex((o) => o.id === updated.id);
      if (idx === -1) return [updated, ...prev];
      const next = [...prev];
      next[idx] = updated;
      return next;
    });
  }, []);

  // Subscribe to SSE stream for the currently tracked active order
  useEffect(() => {
    if (!trackedOrderId) return;
    const source = new EventSource(`/api/orders/${trackedOrderId}/stream`);
    source.onmessage = (event) => {
      try {
        const order = JSON.parse(event.data) as Order;
        upsertOrderInState(order);
      } catch {
        // Ignore malformed frame
      }
    };
    return () => {
      source.close();
    };
  }, [trackedOrderId, upsertOrderInState]);

  const selectedZone = useMemo(() => {
    return (
      zones.find((z) => z.id === selectedZoneId) ||
      zones[0] || {
        id: 'z-kilimani',
        county: 'Nairobi',
        town: 'Nairobi',
        estate: 'Kilimani',
        feeKES: 150,
        etaMinutes: '25-35 min',
        coordinates: { lat: -1.2898, lng: 36.7879 },
      }
    );
  }, [zones, selectedZoneId]);

  const cartTotals = useMemo(
    () => calculateCartTotals(cart, selectedZone.feeKES, promoCodeInput, promos),
    [cart, selectedZone.feeKES, promoCodeInput, promos],
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart],
  );

  const addToCart = useCallback(
    (item: CartItem) => {
      setCart((prev) => {
        if (prev.length > 0 && prev[0].restaurantId !== item.restaurantId) {
          showToast(`Started a new basket from ${item.restaurantName}`);
          return [item];
        }
        const signature = JSON.stringify({
          menuItemId: item.menuItemId,
          sizeId: item.size.id,
          cust: item.selectedCustomizations,
          addons: item.selectedAddons.map((a) => a.id).sort(),
          note: item.specialInstructions.trim(),
        });
        const existingIdx = prev.findIndex((p) => {
          const pSig = JSON.stringify({
            menuItemId: p.menuItemId,
            sizeId: p.size.id,
            cust: p.selectedCustomizations,
            addons: p.selectedAddons.map((a) => a.id).sort(),
            note: p.specialInstructions.trim(),
          });
          return pSig === signature;
        });

        if (existingIdx !== -1) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: next[existingIdx].quantity + item.quantity,
          };
          return next;
        }
        return [...prev, item];
      });
      showToast(`${item.name} added to bag`);
    },
    [showToast],
  );

  const updateCartQuantity = useCallback((cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartItemId === cartItemId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0),
    );
  }, []);

  const removeFromCart = useCallback((cartItemId: string) => {
    setCart((prev) => prev.filter((c) => c.cartItemId !== cartItemId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
    setPromoCodeInput('');
  }, []);

  const toggleFavoriteRestaurant = useCallback(
    (id: string) => {
      setFavoriteRestaurantIds((prev) => {
        const exists = prev.includes(id);
        showToast(exists ? 'Removed from favorite kitchens' : 'Saved to favorite kitchens');
        return exists ? prev.filter((x) => x !== id) : [...prev, id];
      });
    },
    [showToast],
  );

  const toggleFavoriteMenuItem = useCallback(
    (id: string) => {
      setFavoriteMenuItemIds((prev) => {
        const exists = prev.includes(id);
        showToast(exists ? 'Removed from favorite meals' : 'Saved to favorite meals');
        return exists ? prev.filter((x) => x !== id) : [...prev, id];
      });
    },
    [showToast],
  );

  const addSavedAddress = useCallback((addr: Omit<SavedAddress, 'id'>) => {
    setSavedAddresses((prev) => {
      const id = `addr-${Date.now()}`;
      const base = addr.isDefault ? prev.map((a) => ({ ...a, isDefault: false })) : prev;
      return [...base, { ...addr, id }];
    });
  }, []);

  const removeSavedAddress = useCallback((id: string) => {
    setSavedAddresses((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const setDefaultAddress = useCallback((id: string) => {
    setSavedAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
  }, []);

  const value: AppContextValue = {
    loading,
    error,
    activeSection,
    setActiveSection,
    activePortal,
    setActivePortal,
    categories,
    zones,
    restaurants,
    menuItems,
    promos,
    orders,
    selectedZone,
    setSelectedZoneId,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    cart,
    cartCount,
    promoCodeInput,
    setPromoCodeInput,
    cartTotals,
    cartOpen,
    setCartOpen,
    checkoutOpen,
    setCheckoutOpen,
    activeRestaurant,
    setActiveRestaurant,
    activeProduct,
    setActiveProduct,
    trackedOrderId,
    setTrackedOrderId,
    favoriteRestaurantIds,
    favoriteMenuItemIds,
    toggleFavoriteRestaurant,
    toggleFavoriteMenuItem,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    savedAddresses,
    addSavedAddress,
    removeSavedAddress,
    setDefaultAddress,
    defaultMpesaPhone,
    setDefaultMpesaPhone,
    notifPrefs,
    setNotifPrefs,
    authUser,
    authToken,
    setSession,
    portalSessions,
    setPortalSession,
    clearPortalSession,
    refreshCatalog,
    refreshOrders,
    upsertOrderInState,
    toastMessage,
    showToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
