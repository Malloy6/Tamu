import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  MapPin,
  RotateCcw,
  Search,
  ShieldCheck,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useApp, type PortalTab } from '../context/AppContext';
import { formatKES } from '../shared/domain';
import { cn } from '../utils/cn';
import { MenuItemCard, RestaurantCard } from './Cards';
import { CategoryIcon, ResilientFoodImage } from './FoodVisuals';

const HERO_IMAGE = '/src/assets/images/hero_nairobi_feast_1797331222680.jpg';

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function HomeView() {
  const {
    loading,
    authUser,
    categories,
    zones,
    selectedZone,
    setSelectedZoneId,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    restaurants,
    menuItems,
    orders,
    setActiveSection,
    setActivePortal,
    setActiveRestaurant,
    setActiveProduct,
    addToCart,
    setCartOpen,
  } = useApp();

  const [searchFocused, setSearchFocused] = useState(false);

  const openPortal = (portal: PortalTab) => {
    setActivePortal(portal);
    setActiveSection('portals');
  };

  const restaurantMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of restaurants) map.set(r.id, r.name);
    return map;
  }, [restaurants]);

  const searchSuggestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { rests: [], dishes: [] };
    return {
      rests: restaurants
        .filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.cuisine.toLowerCase().includes(q) ||
            r.estate.toLowerCase().includes(q),
        )
        .slice(0, 3),
      dishes: menuItems
        .filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.category.toLowerCase().includes(q) ||
            m.description.toLowerCase().includes(q),
        )
        .slice(0, 4),
    };
  }, [searchQuery, restaurants, menuItems]);

  const filteredRestaurants = useMemo(() => {
    if (selectedCategory === 'all') return restaurants.slice(0, 6);
    return restaurants.filter((r) => r.categories.includes(selectedCategory));
  }, [restaurants, selectedCategory]);

  const featuredDishes = useMemo(() => {
    const base =
      selectedCategory === 'all'
        ? menuItems
        : menuItems.filter((m) => m.category === selectedCategory);
    return base.slice(0, 6);
  }, [menuItems, selectedCategory]);

  const specialOffers = useMemo(
    () => menuItems.filter((m) => m.isSpecialOffer || (m.originalPriceKES && m.originalPriceKES > m.priceKES)),
    [menuItems],
  );

  const bestSellers = useMemo(
    () => menuItems.filter((m) => m.isBestSeller).slice(0, 3),
    [menuItems],
  );

  const collections = useMemo(() => {
    const names = ['Weekend Nyama Platters', "Chef's Healthy Harvest", 'Nairobi Late-Night Grill'];
    return names.map((title) => ({
      title,
      restaurants: restaurants.filter((r) => r.featuredCollection === title),
    }));
  }, [restaurants]);

  const recentOrders = useMemo(() => orders.slice(0, 3), [orders]);

  const handleReorder = (orderIndex: number) => {
    const order = recentOrders[orderIndex];
    if (!order || order.items.length === 0) return;
    const firstSnap = order.items[0];
    const dbItem = menuItems.find((m) => m.id === firstSnap.menuItemId);
    if (!dbItem) {
      setActiveSection('orders');
      return;
    }
    addToCart({
      cartItemId: `ci-${Date.now()}`,
      restaurantId: order.restaurantId,
      restaurantName: order.restaurantName,
      menuItemId: dbItem.id,
      name: dbItem.name,
      imageUrl: dbItem.imageUrl,
      basePriceKES: dbItem.priceKES,
      size: dbItem.sizes[0] || { id: 'std', name: 'Standard', priceDeltaKES: 0 },
      selectedCustomizations: {},
      selectedAddons: [],
      quantity: 1,
      specialInstructions: firstSnap.specialInstructions || '',
    });
    setCartOpen(true);
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <div className="h-12 w-72 bg-[#EDEAE2] rounded-xl animate-pulse" />
        <div className="h-[340px] w-full bg-[#EDEAE2] rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 bg-[#EDEAE2] rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-10 pb-24 md:pb-14">
      {/* Greeting, Delivery Location Selector & Workspace Portal Bar */}
      <section className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#615F59]">
            {getTimeGreeting()}, {authUser?.name.split(' ')[0] || 'Guest'}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <MapPin className="w-4 h-4 text-[#D97706] shrink-0" strokeWidth={2} />
            <label htmlFor="delivery-zone-select" className="text-sm text-[#615F59]">
              Delivering to
            </label>
            <select
              id="delivery-zone-select"
              value={selectedZone.id}
              onChange={(e) => setSelectedZoneId(e.target.value)}
              className="text-sm font-semibold text-[#141413] bg-white border border-[#E6E4DF] rounded-lg px-3 py-1.5 min-h-[40px] cursor-pointer focus:outline-none focus:border-[#D97706]"
            >
              {zones.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.estate}, {z.county} ({formatKES(z.feeKES)})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Workspace Portals Toolbar (outside Top Bar per contract) */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-[#615F59] mr-1">Operator Portals:</span>
          <button
            type="button"
            onClick={() => openPortal('restaurant')}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-[#E6E4DF] text-xs font-medium text-[#141413] hover:border-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Store className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Restaurant</span>
          </button>
          <button
            type="button"
            onClick={() => openPortal('rider')}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-[#E6E4DF] text-xs font-medium text-[#141413] hover:border-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Rider</span>
          </button>
          <button
            type="button"
            onClick={() => openPortal('admin')}
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-white border border-[#E6E4DF] text-xs font-medium text-[#141413] hover:border-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Admin</span>
          </button>
        </div>
      </section>

      {/* Animated Search Bar */}
      <section className="relative z-20">
        <motion.div
          animate={{ scale: searchFocused ? 1.005 : 1 }}
          transition={{ duration: 0.16 }}
          className={cn(
            'flex items-center gap-3 bg-white border rounded-xl px-4 py-2.5 transition-shadow',
            searchFocused
              ? 'border-[#141413] shadow-md'
              : 'border-[#E6E4DF]',
          )}
        >
          <Search className="w-5 h-5 text-[#615F59] shrink-0" strokeWidth={1.8} />
          <input
            type="search"
            value={searchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search nyama choma, sourdough pizza, Kilimani, smash burger..."
            aria-label="Search restaurants and dishes"
            className="w-full bg-transparent text-sm text-[#141413] placeholder:text-[#8C8881] focus:outline-none min-h-[36px]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="p-1.5 rounded-lg text-[#615F59] hover:text-[#141413] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveSection('explore')}
            className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#141413] text-[#FAF9F6] text-xs font-semibold hover:bg-[#2A2A28] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Explore All</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </motion.div>

        <AnimatePresence>
          {searchFocused && searchQuery.trim().length > 0 && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.15 }}
              className="absolute left-0 right-0 mt-2 bg-white border border-[#E6E4DF] rounded-xl shadow-xl p-4 space-y-4"
            >
              {searchSuggestions.rests.length === 0 && searchSuggestions.dishes.length === 0 ? (
                <p className="text-sm text-[#615F59]">
                  No kitchens or dishes matched “{searchQuery}”.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <p className="text-xs font-semibold text-[#615F59] mb-2">Kitchens</p>
                    <div className="space-y-2">
                      {searchSuggestions.rests.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onMouseDown={() => setActiveRestaurant(r)}
                          className="w-full flex items-center justify-between p-2.5 rounded-lg hover:bg-[#FAF9F6] text-left cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#141413]">{r.name}</p>
                            <p className="text-xs text-[#615F59]">
                              {r.cuisine} · {r.estate}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#615F59]" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#615F59] mb-2">Dishes</p>
                    <div className="space-y-2">
                      {searchSuggestions.dishes.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onMouseDown={() => setActiveProduct(d)}
                          className="w-full flex items-center justify-between p-2.5 rounded-lg hover:bg-[#FAF9F6] text-left cursor-pointer"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#141413]">{d.name}</p>
                            <p className="text-xs text-[#615F59] tabular-nums">
                              {formatKES(d.priceKES)} · {restaurantMap.get(d.restaurantId)}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#615F59]" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* Editorial Promotional Hero Banner */}
      <section className="relative rounded-2xl overflow-hidden border border-[#E6E4DF] bg-[#141413]">
        <div className="aspect-[16/9] md:aspect-[21/9] w-full relative">
          <ResilientFoodImage
            src={HERO_IMAGE}
            alt="Contemporary Nairobi dining feast with charcoal ribs, saffron pilau, and chapati"
            fallbackTitle="Nairobi Culinary Feast"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />

          <div className="absolute inset-0 p-6 sm:p-10 flex flex-col justify-end max-w-2xl">
            <p className="text-xs font-medium text-[#E5A00D]">
              Nairobi · Mombasa · Kisumu · Code KARIBU10 for 10% off
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-4xl lg:text-5xl font-bold text-[#FAF9F6] tracking-tight text-balance leading-[1.12]">
              Kenya’s finest kitchens, delivered warm to your table.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#E6E4DF] max-w-xl leading-relaxed hidden sm:block">
              From smoky Kilimani nyama choma to 48-hour sourdough pizza, checkout effortlessly with instant M-Pesa STK Push.
            </p>
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setActiveSection('explore')}
                className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-[#E5A00D] text-[#141413] text-sm font-semibold hover:bg-[#D97706] active:scale-[0.98] transition-all cursor-pointer"
              >
                <span>Browse Restaurants</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Food Categories (All 10 Requested Categories + All) */}
      <section aria-labelledby="categories-heading" className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h2 id="categories-heading" className="font-display text-xl sm:text-2xl font-bold text-[#141413]">
            Explore by cuisine & craving
          </h2>
          <button
            type="button"
            onClick={() => setActiveSection('explore')}
            className="text-xs font-semibold text-[#B45309] hover:text-[#141413] whitespace-nowrap cursor-pointer"
          >
            View all kitchens
          </button>
        </div>

        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.slug;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={cn(
                  'relative flex items-center gap-2.5 px-4 py-2.5 min-h-[44px] rounded-xl border text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  isSelected
                    ? 'border-[#141413] bg-[#141413] text-[#FAF9F6]'
                    : 'border-[#E6E4DF] bg-white text-[#141413] hover:border-[#141413]/40',
                )}
              >
                <span
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: isSelected ? '#E5A00D' : '#F2EFE9',
                    color: isSelected ? '#141413' : cat.accentHex,
                  }}
                >
                  <CategoryIcon slug={cat.slug} className="w-4 h-4" />
                </span>
                <div>
                  <span className="block text-xs font-semibold leading-tight">{cat.name}</span>
                  <span
                    className={cn(
                      'block text-[11px] leading-tight mt-0.5',
                      isSelected ? 'text-[#D6D3CD]' : 'text-[#615F59]',
                    )}
                  >
                    {cat.tagline}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Popular Restaurants */}
      <section aria-labelledby="popular-restaurants-heading" className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 id="popular-restaurants-heading" className="font-display text-xl sm:text-2xl font-bold text-[#141413]">
              {selectedCategory === 'all'
                ? 'Popular restaurants in Nairobi'
                : `${categories.find((c) => c.slug === selectedCategory)?.name || ''} kitchens`}
            </h2>
            <p className="text-sm text-[#615F59] mt-0.5">
              Vetted local kitchens with transparent estate delivery estimates.
            </p>
          </div>
          {selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="text-xs font-semibold text-[#B45309] hover:text-[#141413] whitespace-nowrap cursor-pointer"
            >
              Reset filter
            </button>
          )}
        </div>

        {filteredRestaurants.length === 0 ? (
          <div className="bg-white border border-[#E6E4DF] rounded-xl p-8 text-center">
            <p className="text-sm font-medium text-[#141413]">
              No restaurants currently listed under this category.
            </p>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="mt-3 px-4 py-2 rounded-lg bg-[#141413] text-[#FAF9F6] text-xs font-semibold cursor-pointer"
            >
              Show all restaurants
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRestaurants.map((rest) => (
              <RestaurantCard key={rest.id} restaurant={rest} />
            ))}
          </div>
        )}
      </section>

      {/* Recommended & Best Sellers */}
      <section aria-labelledby="recommended-heading" className="space-y-5">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <h2 id="recommended-heading" className="font-display text-xl sm:text-2xl font-bold text-[#141413]">
              Recommended & best sellers
            </h2>
            <p className="text-sm text-[#615F59] mt-0.5">
              Customize portions, spice levels, and fresh Kenyan sides.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(featuredDishes.length > 0 ? featuredDishes : bestSellers).map((dish) => (
            <MenuItemCard
              key={dish.id}
              item={dish}
              restaurantName={restaurantMap.get(dish.restaurantId)}
            />
          ))}
        </div>
      </section>

      {/* Special Offers & Curated Collections Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#141413]">
            Special offers this week
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {specialOffers.slice(0, 2).map((offer) => (
              <MenuItemCard
                key={offer.id}
                item={offer}
                restaurantName={restaurantMap.get(offer.restaurantId)}
              />
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#141413]">
            Curated collections
          </h2>
          <div className="bg-white border border-[#E6E4DF] rounded-xl divide-y divide-[#F0EDE6]">
            {collections.map((col) => (
              <div key={col.title} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-[#141413]">
                    {col.title}
                  </h3>
                  <p className="text-xs text-[#615F59] mt-0.5">
                    {col.restaurants.map((r) => r.name).join(' · ') || 'Curated Nairobi kitchens'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (col.restaurants[0]) {
                      setActiveRestaurant(col.restaurants[0]);
                    } else {
                      setActiveSection('explore');
                    }
                  }}
                  className="px-3 py-2 min-h-[40px] rounded-lg border border-[#E6E4DF] text-xs font-semibold text-[#141413] hover:bg-[#141413] hover:text-[#FAF9F6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open
                </button>
              </div>
            ))}
          </div>

          {/* Recently Ordered Meals */}
          {recentOrders.length > 0 && (
            <div className="pt-2 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-[#141413]">
                  Recently ordered
                </h3>
                <button
                  type="button"
                  onClick={() => setActiveSection('orders')}
                  className="text-xs font-semibold text-[#B45309] cursor-pointer"
                >
                  Track orders
                </button>
              </div>
              <div className="bg-white border border-[#E6E4DF] rounded-xl divide-y divide-[#F0EDE6]">
                {recentOrders.slice(0, 2).map((ord, idx) => (
                  <div key={ord.id} className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#141413] truncate">
                        {ord.items[0]?.name}
                      </p>
                      <p className="text-xs text-[#615F59] tabular-nums mt-0.5">
                        {ord.restaurantName} · {formatKES(ord.totalKES)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleReorder(idx)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-lg bg-[#FAF9F6] border border-[#E6E4DF] text-xs font-semibold text-[#141413] hover:border-[#141413] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reorder</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
