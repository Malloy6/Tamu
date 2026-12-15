import fs from 'node:fs';
import path from 'node:path';
import type {
  CustomerRecord,
  DeliveryZone,
  FoodCategory,
  MenuItem,
  Order,
  PromoCode,
  Restaurant,
  RiderProfile,
} from '../src/shared/types.ts';
import { hashPassword } from './auth.ts';
import {
  initAndLoadPostgres,
  isPostgresConfigured,
  queuePostgresSync,
} from './postgres.ts';

export interface StoredUserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: 'customer' | 'restaurant' | 'rider' | 'admin';
  restaurantId?: string;
  riderId?: string;
}

export interface StoreState {
  categories: FoodCategory[];
  zones: DeliveryZone[];
  restaurants: Restaurant[];
  menuItems: MenuItem[];
  promos: PromoCode[];
  riders: RiderProfile[];
  customers: CustomerRecord[];
  orders: Order[];
  accounts: StoredUserAccount[];
  adminPasscodeHash: string | null;
}

const IMG_HERO = '/src/assets/images/hero_nairobi_feast_1797331222680.jpg';
const IMG_NYAMA = '/src/assets/images/dish_nyama_platter_1797331221184.jpg';
const IMG_BURGER = '/src/assets/images/dish_wagyu_burger_1797331221385.jpg';
const IMG_PIZZA = '/src/assets/images/dish_woodfired_pizza_1797331223362.jpg';
const IMG_CHICKEN = '/src/assets/images/dish_peri_chicken_bowl_1797331221829.jpg';
const IMG_DESSERT = '/src/assets/images/dish_artisanal_dessert_drink_1797331224695.jpg';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'tamu-store.json');

function createSeedState(): StoreState {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();

  const categories: FoodCategory[] = [
    { slug: 'all', name: 'All', tagline: 'Curated kitchens', accentHex: '#141413' },
    { slug: 'african', name: 'African cuisine', tagline: 'Pilau, ugali & stews', accentHex: '#B45309' },
    { slug: 'grilled', name: 'Grilled food', tagline: 'Acacia charcoal choma', accentHex: '#9A3412' },
    { slug: 'platters', name: 'Platters', tagline: 'Built for sharing', accentHex: '#A16207' },
    { slug: 'burgers', name: 'Burgers', tagline: 'Dry-aged smash patties', accentHex: '#92400E' },
    { slug: 'pizza', name: 'Pizza', tagline: '48-hour sourdough', accentHex: '#B91C1C' },
    { slug: 'chicken', name: 'Chicken', tagline: 'Peri-peri & flame glaze', accentHex: '#C2410C' },
    { slug: 'healthy', name: 'Healthy meals', tagline: 'Harvest grain bowls', accentHex: '#15803D' },
    { slug: 'snacks', name: 'Snacks', tagline: 'Samosas, bites & fries', accentHex: '#CA8A04' },
    { slug: 'drinks', name: 'Drinks', tagline: 'Passion spritz & roast', accentHex: '#0F766E' },
    { slug: 'desserts', name: 'Desserts', tagline: 'Kenyan cocoa tarts', accentHex: '#7C2D12' },
  ];

  const zones: DeliveryZone[] = [
    { id: 'z-kilimani', county: 'Nairobi', town: 'Nairobi', estate: 'Kilimani', feeKES: 150, etaMinutes: '25-35 min', coordinates: { lat: -1.2898, lng: 36.7879 } },
    { id: 'z-westlands', county: 'Nairobi', town: 'Nairobi', estate: 'Westlands', feeKES: 180, etaMinutes: '25-40 min', coordinates: { lat: -1.2647, lng: 36.8019 } },
    { id: 'z-lavington', county: 'Nairobi', town: 'Nairobi', estate: 'Lavington', feeKES: 180, etaMinutes: '30-40 min', coordinates: { lat: -1.2797, lng: 36.7663 } },
    { id: 'z-kileleshwa', county: 'Nairobi', town: 'Nairobi', estate: 'Kileleshwa', feeKES: 160, etaMinutes: '25-35 min', coordinates: { lat: -1.2814, lng: 36.7795 } },
    { id: 'z-cbd', county: 'Nairobi', town: 'Nairobi', estate: 'Upper Hill / CBD', feeKES: 120, etaMinutes: '20-30 min', coordinates: { lat: -1.2981, lng: 36.8165 } },
    { id: 'z-karen', county: 'Nairobi', town: 'Nairobi', estate: 'Karen', feeKES: 280, etaMinutes: '35-50 min', coordinates: { lat: -1.3192, lng: 36.7073 } },
    { id: 'z-southc', county: 'Nairobi', town: 'Nairobi', estate: 'South C', feeKES: 200, etaMinutes: '30-45 min', coordinates: { lat: -1.3167, lng: 36.8295 } },
    { id: 'z-nyali', county: 'Mombasa', town: 'Mombasa', estate: 'Nyali', feeKES: 220, etaMinutes: '30-40 min', coordinates: { lat: -4.0273, lng: 39.7155 } },
    { id: 'z-milimani', county: 'Kisumu', town: 'Kisumu', estate: 'Milimani', feeKES: 190, etaMinutes: '25-35 min', coordinates: { lat: -0.1059, lng: 34.7568 } },
  ];

  const restaurants: Restaurant[] = [
    {
      id: 'rest-nyama-ember',
      name: 'Nyama & Ember',
      slug: 'nyama-and-ember',
      cuisine: 'Contemporary Kenyan Grill',
      categories: ['african', 'grilled', 'platters'],
      rating: 4.9,
      reviewCount: 412,
      etaMinutes: '30-40 min',
      etaSortMinutes: 35,
      deliveryFeeKES: 150,
      promoLabel: '20% off platters',
      isOpen: true,
      estate: 'Kilimani',
      county: 'Nairobi',
      address: 'Argwings Kodhek Rd, Kilimani',
      coordinates: { lat: -1.2921, lng: 36.7885 },
      imageUrl: IMG_NYAMA,
      featuredCollection: 'Weekend Nyama Platters',
      description: 'Slow-smoked acacia charcoal beef ribs, coastal pilau, and crisp kachumbari crafted to order.',
    },
    {
      id: 'rest-savanna-smash',
      name: 'Savanna Smash Co.',
      slug: 'savanna-smash',
      cuisine: 'Artisan Burgers & Bites',
      categories: ['burgers', 'snacks', 'drinks'],
      rating: 4.8,
      reviewCount: 329,
      etaMinutes: '20-30 min',
      etaSortMinutes: 25,
      deliveryFeeKES: 180,
      promoLabel: 'Free soda > KES 1,500',
      isOpen: true,
      estate: 'Westlands',
      county: 'Nairobi',
      address: 'Woodvale Grove, Westlands',
      coordinates: { lat: -1.2647, lng: 36.8019 },
      imageUrl: IMG_BURGER,
      featuredCollection: 'Nairobi Late-Night Grill',
      description: 'Pasture-raised Kenyan beef smashed crisp on cast iron with toasted potato brioche and aged cheddar.',
    },
    {
      id: 'rest-forno-kileleshwa',
      name: 'Forno Kileleshwa',
      slug: 'forno-kileleshwa',
      cuisine: 'Wood-Fired Pizza & Pastry',
      categories: ['pizza', 'desserts', 'drinks'],
      rating: 4.8,
      reviewCount: 284,
      etaMinutes: '25-35 min',
      etaSortMinutes: 30,
      deliveryFeeKES: 160,
      isOpen: true,
      estate: 'Kileleshwa',
      county: 'Nairobi',
      address: 'Othaya Rd, Kileleshwa',
      coordinates: { lat: -1.2814, lng: 36.7795 },
      imageUrl: IMG_PIZZA,
      featuredCollection: 'Wood-Fired Icons',
      description: '48-hour cold-fermented sourdough baked in a 450°C brick oven with Naivasha mozzarella and fresh basil.',
    },
    {
      id: 'rest-kuku-flame',
      name: 'Kuku Flame House',
      slug: 'kuku-flame',
      cuisine: 'Peri-Peri Chicken & Bowls',
      categories: ['chicken', 'grilled', 'healthy'],
      rating: 4.7,
      reviewCount: 251,
      etaMinutes: '25-35 min',
      etaSortMinutes: 30,
      deliveryFeeKES: 180,
      promoLabel: 'KES 200 off buckets',
      isOpen: true,
      estate: 'Lavington',
      county: 'Nairobi',
      address: 'James Gichuru Rd, Lavington',
      coordinates: { lat: -1.2797, lng: 36.7663 },
      imageUrl: IMG_CHICKEN,
      featuredCollection: "Chef's Healthy Harvest",
      description: '24-hour citrus & bird’s-eye chili marinated chicken seared over open flames with wholesome sides.',
    },
    {
      id: 'rest-greenhouse-studio',
      name: 'Greenhouse Bowl Studio',
      slug: 'greenhouse-studio',
      cuisine: 'Seasonal Harvest & Cold Press',
      categories: ['healthy', 'drinks', 'chicken'],
      rating: 4.9,
      reviewCount: 198,
      etaMinutes: '20-30 min',
      etaSortMinutes: 25,
      deliveryFeeKES: 180,
      isOpen: true,
      estate: 'Westlands',
      county: 'Nairobi',
      address: 'Riverside Drive, Westlands',
      coordinates: { lat: -1.2708, lng: 36.7982 },
      imageUrl: IMG_CHICKEN,
      featuredCollection: "Chef's Healthy Harvest",
      description: 'High-protein grain bowls, Murang’a Hass avocado salads, and cold-pressed tropical juices.',
    },
    {
      id: 'rest-swahili-coast',
      name: 'Swahili Coast Kitchen',
      slug: 'swahili-coast-kitchen',
      cuisine: 'Coastal Kenyan & Biryani',
      categories: ['african', 'platters', 'snacks', 'drinks'],
      rating: 4.8,
      reviewCount: 365,
      etaMinutes: '30-45 min',
      etaSortMinutes: 38,
      deliveryFeeKES: 120,
      promoLabel: 'Signature Saffron Pilau',
      isOpen: true,
      estate: 'Upper Hill / CBD',
      county: 'Nairobi',
      address: 'Hospital Rd, Upper Hill',
      coordinates: { lat: -1.2981, lng: 36.8165 },
      imageUrl: IMG_HERO,
      featuredCollection: 'Weekend Nyama Platters',
      description: 'Fragrant Lamu-spiced pilau, coconut mbaazi, grilled red snapper, and flaky chapati platters.',
    },
    {
      id: 'rest-crumb-cocoa',
      name: 'Artisan Crumb & Cocoa',
      slug: 'artisan-crumb-cocoa',
      cuisine: 'Patisserie & Craft Refreshers',
      categories: ['desserts', 'drinks', 'snacks'],
      rating: 4.9,
      reviewCount: 176,
      etaMinutes: '30-40 min',
      etaSortMinutes: 35,
      deliveryFeeKES: 250,
      isOpen: true,
      estate: 'Karen',
      county: 'Nairobi',
      address: 'Karen Rd, Karen',
      coordinates: { lat: -1.3192, lng: 36.7073 },
      imageUrl: IMG_DESSERT,
      description: 'Single-origin East African dark chocolate tarts, cardamom pastries, and passionfruit botanical spritzes.',
    },
    {
      id: 'rest-boma-charcoal',
      name: 'Boma Charcoal Grill',
      slug: 'boma-charcoal-grill',
      cuisine: 'Traditional Choma & Platters',
      categories: ['grilled', 'platters', 'african', 'chicken'],
      rating: 4.6,
      reviewCount: 142,
      etaMinutes: '40-50 min',
      etaSortMinutes: 45,
      deliveryFeeKES: 200,
      isOpen: false,
      estate: 'South C',
      county: 'Nairobi',
      address: 'Muhoho Ave, South C',
      coordinates: { lat: -1.3167, lng: 36.8295 },
      imageUrl: IMG_NYAMA,
      description: 'Weekend-style mbuzi choma, ugali, sukuma wiki, and sharing platters straight from the boma pit.',
    },
  ];

  const menuItems: MenuItem[] = [
    {
      id: 'item-nyama-ribs',
      restaurantId: 'rest-nyama-ember',
      name: 'Acacia Charcoal Beef Short Ribs',
      description: 'Slow-smoked bone-in short ribs glazed with tamarind herb jus, roasted baby potatoes, and fresh kachumbari.',
      category: 'grilled',
      priceKES: 1650,
      imageUrl: IMG_NYAMA,
      isAvailable: true,
      isBestSeller: true,
      isRecommended: true,
      prepTimeMinutes: 25,
      calories: 780,
      sizes: [
        { id: 'sz-reg', name: 'Half Kilo (400g)', priceDeltaKES: 0 },
        { id: 'sz-lg', name: 'Full Kilo (800g)', priceDeltaKES: 1150 },
      ],
      addons: [
        { id: 'ad-ugali', name: 'White Maize Ugali', priceKES: 150 },
        { id: 'ad-pilau', name: 'Spiced Saffron Pilau', priceKES: 350 },
        { id: 'ad-kachumbari', name: 'Extra Avocado Kachumbari', priceKES: 200 },
      ],
      customizations: [
        { id: 'cust-chilli', label: 'Pili-Pili Heat', choices: ['Mild', 'Medium', 'Hot Safari'], required: true },
        { id: 'cust-cut', label: 'Preparation', choices: ['On the Bone', 'Sliced Strips'], required: true },
      ],
    },
    {
      id: 'item-nyama-platter',
      restaurantId: 'rest-nyama-ember',
      name: 'The Nairobi Heritage Sharing Platter',
      description: 'Beef short ribs, herb-marinated chicken skewers, roasted potatoes, grilled lime, and two house chapatis for 2–3 guests.',
      category: 'platters',
      priceKES: 3450,
      originalPriceKES: 4100,
      imageUrl: IMG_NYAMA,
      isAvailable: true,
      isBestSeller: true,
      isSpecialOffer: true,
      prepTimeMinutes: 30,
      calories: 1650,
      sizes: [
        { id: 'sz-2', name: 'For 2 Guests', priceDeltaKES: 0 },
        { id: 'sz-4', name: 'Family Feast (4 Guests)', priceDeltaKES: 2200 },
      ],
      addons: [
        { id: 'ad-mukimo', name: 'Green Pea Mukimo', priceKES: 300 },
        { id: 'ad-chapati', name: '2 Extra Flaky Chapatis', priceKES: 220 },
      ],
      customizations: [
        { id: 'cust-sauce', label: 'Dipping Sauce', choices: ['Herb Chimichurri', 'Smoky Tamarind BBQ', 'Both'], required: true },
      ],
    },
    {
      id: 'item-nyama-pilau',
      restaurantId: 'rest-nyama-ember',
      name: 'Mombasa Spiced Beef Pilau',
      description: 'Fragrant basmati rice simmered with cardamom, cloves, caramelized onions, tender beef cubes, and cashew garnish.',
      category: 'african',
      priceKES: 950,
      imageUrl: IMG_HERO,
      isAvailable: true,
      isRecommended: true,
      prepTimeMinutes: 20,
      calories: 640,
      sizes: [
        { id: 'sz-reg', name: 'Standard Bowl', priceDeltaKES: 0 },
        { id: 'sz-lg', name: 'Hearty Portion', priceDeltaKES: 300 },
      ],
      addons: [
        { id: 'ad-banana', name: 'Sweet Ripe Banana', priceKES: 80 },
        { id: 'ad-kachumbari', name: 'Fresh Kachumbari', priceKES: 150 },
      ],
      customizations: [
        { id: 'cust-spice', label: 'Spice Level', choices: ['Classic Aromatic', 'Extra Pili-Pili'], required: true },
      ],
    },
    {
      id: 'item-smash-double',
      restaurantId: 'rest-savanna-smash',
      name: 'Savanna Double Aged Cheddar Smash',
      description: 'Two crispy-edged Highland beef patties, melted mature cheddar, balsamic onions, butter lettuce, and truffle house sauce.',
      category: 'burgers',
      priceKES: 1150,
      imageUrl: IMG_BURGER,
      isAvailable: true,
      isBestSeller: true,
      isRecommended: true,
      prepTimeMinutes: 15,
      calories: 820,
      sizes: [
        { id: 'sz-single', name: 'Double Patty', priceDeltaKES: 0 },
        { id: 'sz-triple', name: 'Triple Patty + Fries', priceDeltaKES: 450 },
      ],
      addons: [
        { id: 'ad-bacon', name: 'Crispy Beef Bacon', priceKES: 250 },
        { id: 'ad-avocado', name: 'Sliced Hass Avocado', priceKES: 180 },
        { id: 'ad-fries', name: 'Rosemary Sea-Salt Fries', priceKES: 320 },
      ],
      customizations: [
        { id: 'cust-cheese', label: 'Cheese Choice', choices: ['Aged Cheddar', 'Smoked Gouda'], required: true },
      ],
    },
    {
      id: 'item-smash-masala-fries',
      restaurantId: 'rest-savanna-smash',
      name: 'Nairobi Masala Crispy Fries',
      description: 'Hand-cut crispy potatoes tossed in warm tomato-garlic masala glaze, fresh coriander, and lime zest.',
      category: 'snacks',
      priceKES: 480,
      imageUrl: IMG_BURGER,
      isAvailable: true,
      prepTimeMinutes: 12,
      calories: 460,
      sizes: [
        { id: 'sz-reg', name: 'Regular Box', priceDeltaKES: 0 },
        { id: 'sz-lg', name: 'Shareable Box', priceDeltaKES: 250 },
      ],
      addons: [
        { id: 'ad-aioli', name: 'Garlic Herb Aioli', priceKES: 100 },
      ],
      customizations: [
        { id: 'cust-heat', label: 'Spice Level', choices: ['Mild Tangy', 'Fiery Kenyan'], required: true },
      ],
    },
    {
      id: 'item-forno-margherita',
      restaurantId: 'rest-forno-kileleshwa',
      name: 'Wood-Fired Burrata Margherita',
      description: 'Blistered 48-hour sourdough crust, San Marzano tomato passata, fresh Naivasha mozzarella, basil, and cold-pressed olive oil.',
      category: 'pizza',
      priceKES: 1350,
      imageUrl: IMG_PIZZA,
      isAvailable: true,
      isBestSeller: true,
      prepTimeMinutes: 18,
      calories: 790,
      sizes: [
        { id: 'sz-10', name: '10" Individual', priceDeltaKES: 0 },
        { id: 'sz-14', name: '14" Shareable', priceDeltaKES: 550 },
      ],
      addons: [
        { id: 'ad-chili-oil', name: 'Calabrian Chili Honey', priceKES: 150 },
        { id: 'ad-rucola', name: 'Wild Rocket & Parmesan', priceKES: 250 },
      ],
      customizations: [
        { id: 'cust-crust', label: 'Crust Style', choices: ['Classic Wood-Fired', 'Extra Crispy'], required: true },
      ],
    },
    {
      id: 'item-forno-nyama-pizza',
      restaurantId: 'rest-forno-kileleshwa',
      name: 'Smoked Beef & Roasted Pepper Pizza',
      description: 'Slow-braised Kenyan brisket, charred red peppers, red onion marmalade, mozzarella, and oregano.',
      category: 'pizza',
      priceKES: 1590,
      originalPriceKES: 1850,
      imageUrl: IMG_PIZZA,
      isAvailable: true,
      isSpecialOffer: true,
      prepTimeMinutes: 20,
      calories: 910,
      sizes: [
        { id: 'sz-10', name: '10" Individual', priceDeltaKES: 0 },
        { id: 'sz-14', name: '14" Shareable', priceDeltaKES: 550 },
      ],
      addons: [
        { id: 'ad-jalapeno', name: 'Pickled Jalapeños', priceKES: 120 },
      ],
      customizations: [
        { id: 'cust-cut', label: 'Slicing', choices: ['6 Slices', '8 Slices'], required: true },
      ],
    },
    {
      id: 'item-kuku-peri-bowl',
      restaurantId: 'rest-kuku-flame',
      name: 'Flame-Grilled Peri-Peri Harvest Bowl',
      description: 'Charred free-range chicken breast over herb pilaf, roasted sweet potato, Hass avocado, pickled cabbage, and citrus tahini.',
      category: 'healthy',
      priceKES: 1250,
      imageUrl: IMG_CHICKEN,
      isAvailable: true,
      isBestSeller: true,
      isRecommended: true,
      prepTimeMinutes: 18,
      calories: 590,
      sizes: [
        { id: 'sz-reg', name: 'Regular Bowl', priceDeltaKES: 0 },
        { id: 'sz-prot', name: 'Double Chicken (+150g)', priceDeltaKES: 400 },
      ],
      addons: [
        { id: 'ad-egg', name: 'Soft-Boiled Farm Egg', priceKES: 120 },
        { id: 'ad-feta', name: 'Crumbled Goat Feta', priceKES: 200 },
      ],
      customizations: [
        { id: 'cust-peri', label: 'Peri-Peri Glaze', choices: ['Lemon & Herb', 'Medium Bird’s Eye', 'Extra Hot'], required: true },
      ],
    },
    {
      id: 'item-kuku-half-chicken',
      restaurantId: 'rest-kuku-flame',
      name: 'Half Flame-Charred Peri Chicken',
      description: '24-hour citrus-basted half chicken finished over open charcoal, served with garlic flatbread and charred lime.',
      category: 'chicken',
      priceKES: 1380,
      imageUrl: IMG_CHICKEN,
      isAvailable: true,
      prepTimeMinutes: 22,
      calories: 710,
      sizes: [
        { id: 'sz-half', name: 'Half Chicken', priceDeltaKES: 0 },
        { id: 'sz-full', name: 'Full Chicken', priceDeltaKES: 950 },
      ],
      addons: [
        { id: 'ad-fries', name: 'Paprika Potato Wedges', priceKES: 300 },
      ],
      customizations: [
        { id: 'cust-baste', label: 'Basting', choices: ['Mild Herb', 'Hot Peri-Peri'], required: true },
      ],
    },
    {
      id: 'item-greenhouse-avocado',
      restaurantId: 'rest-greenhouse-studio',
      name: 'Highland Avocado & Herb Chicken Bowl',
      description: 'Grilled herb chicken, warm quinoa, roasted butternut, Murang’a avocado, toasted sesame, and lemon vinaigrette.',
      category: 'healthy',
      priceKES: 1180,
      imageUrl: IMG_CHICKEN,
      isAvailable: true,
      isRecommended: true,
      prepTimeMinutes: 15,
      calories: 520,
      sizes: [
        { id: 'sz-reg', name: 'Standard Bowl', priceDeltaKES: 0 },
        { id: 'sz-lg', name: 'Large Power Bowl', priceDeltaKES: 350 },
      ],
      addons: [
        { id: 'ad-hummus', name: 'Roasted Beet Hummus', priceKES: 180 },
      ],
      customizations: [
        { id: 'cust-base', label: 'Grain Base', choices: ['Herb Quinoa', 'Brown Basmati', 'Mixed Greens'], required: true },
      ],
    },
    {
      id: 'item-swahili-biryani-platter',
      restaurantId: 'rest-swahili-coast',
      name: 'Lamu Coastal Biryani & Chapati Feast',
      description: 'Slow-braised spiced beef biryani layered with saffron rice, caramelized shallots, mbaazi coconut beans, and warm chapati.',
      category: 'african',
      priceKES: 1450,
      originalPriceKES: 1700,
      imageUrl: IMG_HERO,
      isAvailable: true,
      isSpecialOffer: true,
      isBestSeller: true,
      prepTimeMinutes: 25,
      calories: 880,
      sizes: [
        { id: 'sz-single', name: 'Single Feast', priceDeltaKES: 0 },
        { id: 'sz-duo', name: 'Duo Platter', priceDeltaKES: 1100 },
      ],
      addons: [
        { id: 'ad-samosa', name: '2 Crispy Beef Samosas', priceKES: 260 },
      ],
      customizations: [
        { id: 'cust-meat', label: 'Protein', choices: ['Braised Beef', 'Spiced Chicken'], required: true },
      ],
    },
    {
      id: 'item-crumb-ganache-tart',
      restaurantId: 'rest-crumb-cocoa',
      name: 'East African Dark Chocolate Ganache Tart',
      description: '70% single-origin dark cocoa ganache in a toasted butter-cocoa shell finished with Maldon sea salt flakes.',
      category: 'desserts',
      priceKES: 680,
      imageUrl: IMG_DESSERT,
      isAvailable: true,
      isBestSeller: true,
      prepTimeMinutes: 10,
      calories: 440,
      sizes: [
        { id: 'sz-slice', name: 'Individual Tart', priceDeltaKES: 0 },
        { id: 'sz-box', name: 'Box of 4 Tarts', priceDeltaKES: 1750 },
      ],
      addons: [
        { id: 'ad-cream', name: 'Madagascar Vanilla Crème', priceKES: 150 },
      ],
      customizations: [
        { id: 'cust-temp', label: 'Serving', choices: ['Chilled', 'Lightly Warmed'], required: true },
      ],
    },
    {
      id: 'item-crumb-passion-spritz',
      restaurantId: 'rest-crumb-cocoa',
      name: 'Chilled Passionfruit & Ginger Spritz',
      description: 'Fresh Kenyan purple passionfruit pulp, pressed ginger root, garden mint, and sparkling botanical water.',
      category: 'drinks',
      priceKES: 450,
      imageUrl: IMG_DESSERT,
      isAvailable: true,
      isRecommended: true,
      prepTimeMinutes: 8,
      calories: 140,
      sizes: [
        { id: 'sz-350', name: '350ml Glass Bottle', priceDeltaKES: 0 },
        { id: 'sz-750', name: '750ml Carafe', priceDeltaKES: 350 },
      ],
      addons: [
        { id: 'ad-chia', name: 'Soaked Chia Seeds', priceKES: 90 },
      ],
      customizations: [
        { id: 'cust-sweet', label: 'Sweetness', choices: ['Lightly Sweet', 'Zero Sugar'], required: true },
      ],
    },
  ];

  const promos: PromoCode[] = [
    {
      code: 'KARIBU10',
      description: '10% off orders above KES 800',
      type: 'percent',
      value: 10,
      minOrderKES: 800,
      active: true,
    },
    {
      code: 'NYAMA250',
      description: 'KES 250 off platters & orders above KES 1,800',
      type: 'fixed',
      value: 250,
      minOrderKES: 1800,
      active: true,
    },
    {
      code: 'FREEDEL',
      description: 'Free Nairobi delivery on orders above KES 1,200',
      type: 'free_delivery',
      value: 0,
      minOrderKES: 1200,
      active: true,
    },
  ];

  const riders: RiderProfile[] = [
    {
      id: 'rider-samuel',
      name: 'Samuel Kamau',
      phone: '+254 722 418 920',
      vehicleType: 'Motorbike',
      plateNumber: 'KMFG 482J',
      zone: 'Kilimani · Westlands',
      isOnline: true,
      currentLocation: { lat: -1.2904, lng: 36.7924 },
      completedDeliveries: 248,
      todayEarningsKES: 2850,
      totalEarningsKES: 186400,
      rating: 4.94,
    },
    {
      id: 'rider-grace',
      name: 'Grace Wanjiku',
      phone: '+254 714 892 301',
      vehicleType: 'Electric Bike',
      plateNumber: 'KMGE 119L',
      zone: 'Kileleshwa · Lavington',
      isOnline: true,
      currentLocation: { lat: -1.2818, lng: 36.7782 },
      completedDeliveries: 192,
      todayEarningsKES: 2240,
      totalEarningsKES: 142900,
      rating: 4.97,
    },
    {
      id: 'rider-brian',
      name: 'Brian Ochieng',
      phone: '+254 790 331 540',
      vehicleType: 'Motorbike',
      plateNumber: 'KMDQ 774M',
      zone: 'Upper Hill · CBD',
      isOnline: true,
      currentLocation: { lat: -1.2974, lng: 36.8152 },
      completedDeliveries: 315,
      todayEarningsKES: 3120,
      totalEarningsKES: 231500,
      rating: 4.89,
    },
  ];

  const customers: CustomerRecord[] = [
    {
      id: 'cust-amina',
      name: 'Amina Hassan',
      email: 'amina.hassan@example.co.ke',
      phone: '+254 712 345 678',
      defaultEstate: 'Kilimani',
      orderCount: 14,
      totalSpentKES: 28450,
      createdAt: minsAgo(43200),
    },
    {
      id: 'cust-david',
      name: 'David Kiprop',
      email: 'david.kiprop@example.co.ke',
      phone: '+254 723 891 204',
      defaultEstate: 'Westlands',
      orderCount: 9,
      totalSpentKES: 17900,
      createdAt: minsAgo(28800),
    },
    {
      id: 'cust-faith',
      name: 'Faith Muthoni',
      email: 'faith.muthoni@example.co.ke',
      phone: '+254 798 112 405',
      defaultEstate: 'Lavington',
      orderCount: 6,
      totalSpentKES: 11200,
      createdAt: minsAgo(14400),
    },
  ];

  const orders: Order[] = [
    {
      id: 'ord-1048',
      orderNumber: 'TM-1048',
      customerId: 'cust-amina',
      customerName: 'Amina Hassan',
      customerPhone: '+254 712 345 678',
      restaurantId: 'rest-nyama-ember',
      restaurantName: 'Nyama & Ember',
      restaurantEstate: 'Kilimani',
      riderId: 'rider-samuel',
      riderName: 'Samuel Kamau',
      riderPhone: '+254 722 418 920',
      riderPlate: 'KMFG 482J',
      items: [
        {
          menuItemId: 'item-nyama-ribs',
          name: 'Acacia Charcoal Beef Short Ribs',
          quantity: 1,
          unitPriceKES: 1850,
          lineTotalKES: 1850,
          sizeName: 'Half Kilo (400g)',
          customizationsSummary: 'Medium · On the Bone',
          addonsSummary: 'Extra Avocado Kachumbari',
          specialInstructions: 'Please pack extra lime wedges.',
        },
      ],
      deliveryAddress: {
        county: 'Nairobi',
        town: 'Nairobi',
        estate: 'Kilimani',
        streetDetails: 'Lenana Rd, Oakwood Suites Apt 4B',
        coordinates: { lat: -1.2889, lng: 36.7988 },
      },
      pickupCoordinates: { lat: -1.2921, lng: 36.7885 },
      dropoffCoordinates: { lat: -1.2889, lng: 36.7988 },
      riderCoordinates: { lat: -1.2904, lng: 36.7924 },
      distanceKm: 1.2,
      deliveryInstructions: 'Call on arrival at main gate',
      subtotalKES: 1850,
      deliveryFeeKES: 150,
      discountKES: 185,
      totalKES: 1815,
      promoCode: 'KARIBU10',
      status: 'out_for_delivery',
      payment: {
        method: 'mpesa',
        status: 'paid',
        phoneNumber: '+254 712 345 678',
        mpesaReceiptNumber: 'SKM8H291QP',
        amountKES: 1815,
        verifiedAt: minsAgo(18),
        mode: 'daraja_sandbox_simulated',
      },
      estimatedArrivalText: '12 mins away',
      timeline: [
        { status: 'order_confirmed', label: 'Order Confirmed', timestamp: minsAgo(20) },
        { status: 'restaurant_preparing', label: 'Restaurant Preparing', timestamp: minsAgo(16) },
        { status: 'order_ready', label: 'Order Ready', timestamp: minsAgo(9) },
        { status: 'rider_assigned', label: 'Rider Assigned', timestamp: minsAgo(7) },
        { status: 'out_for_delivery', label: 'Out for Delivery', timestamp: minsAgo(4) },
      ],
      createdAt: minsAgo(20),
      updatedAt: minsAgo(4),
    },
    {
      id: 'ord-1047',
      orderNumber: 'TM-1047',
      customerId: 'cust-david',
      customerName: 'David Kiprop',
      customerPhone: '+254 723 891 204',
      restaurantId: 'rest-nyama-ember',
      restaurantName: 'Nyama & Ember',
      restaurantEstate: 'Kilimani',
      items: [
        {
          menuItemId: 'item-nyama-platter',
          name: 'The Nairobi Heritage Sharing Platter',
          quantity: 1,
          unitPriceKES: 3450,
          lineTotalKES: 3450,
          sizeName: 'For 2 Guests',
          customizationsSummary: 'Both sauces',
          addonsSummary: '',
          specialInstructions: '',
        },
      ],
      deliveryAddress: {
        county: 'Nairobi',
        town: 'Nairobi',
        estate: 'Westlands',
        streetDetails: 'Westgate Rd, Horizon Residences 7A',
        coordinates: { lat: -1.2572, lng: 36.8034 },
      },
      pickupCoordinates: { lat: -1.2921, lng: 36.7885 },
      dropoffCoordinates: { lat: -1.2572, lng: 36.8034 },
      distanceKm: 4.21,
      deliveryInstructions: 'Leave with reception concierge',
      subtotalKES: 3450,
      deliveryFeeKES: 180,
      discountKES: 0,
      totalKES: 3630,
      status: 'order_confirmed',
      payment: {
        method: 'mpesa',
        status: 'paid',
        phoneNumber: '+254 723 891 204',
        mpesaReceiptNumber: 'SKM9L410XZ',
        amountKES: 3630,
        verifiedAt: minsAgo(5),
        mode: 'daraja_sandbox_simulated',
      },
      estimatedArrivalText: '30-40 min',
      timeline: [{ status: 'order_confirmed', label: 'Order Confirmed', timestamp: minsAgo(5) }],
      createdAt: minsAgo(5),
      updatedAt: minsAgo(5),
    },
    {
      id: 'ord-1046',
      orderNumber: 'TM-1046',
      customerId: 'cust-amina',
      customerName: 'Amina Hassan',
      customerPhone: '+254 712 345 678',
      restaurantId: 'rest-forno-kileleshwa',
      restaurantName: 'Forno Kileleshwa',
      restaurantEstate: 'Kileleshwa',
      riderId: 'rider-grace',
      riderName: 'Grace Wanjiku',
      riderPhone: '+254 714 892 301',
      riderPlate: 'KMGE 119L',
      items: [
        {
          menuItemId: 'item-forno-margherita',
          name: 'Wood-Fired Burrata Margherita',
          quantity: 1,
          unitPriceKES: 1350,
          lineTotalKES: 1350,
          sizeName: '10" Individual',
          customizationsSummary: 'Classic Wood-Fired',
          addonsSummary: '',
          specialInstructions: '',
        },
      ],
      deliveryAddress: {
        county: 'Nairobi',
        town: 'Nairobi',
        estate: 'Kilimani',
        streetDetails: 'Lenana Rd, Oakwood Suites Apt 4B',
        coordinates: { lat: -1.2889, lng: 36.7988 },
      },
      pickupCoordinates: { lat: -1.2814, lng: 36.7795 },
      dropoffCoordinates: { lat: -1.2889, lng: 36.7988 },
      riderCoordinates: { lat: -1.2889, lng: 36.7988 },
      distanceKm: 2.3,
      deliveryInstructions: 'Ring bell at gate',
      subtotalKES: 1350,
      deliveryFeeKES: 150,
      discountKES: 0,
      totalKES: 1500,
      status: 'delivered',
      payment: {
        method: 'cash_on_delivery',
        status: 'paid',
        amountKES: 1500,
        verifiedAt: minsAgo(1400),
      },
      estimatedArrivalText: 'Delivered',
      timeline: [
        { status: 'order_confirmed', label: 'Order Confirmed', timestamp: minsAgo(1445) },
        { status: 'restaurant_preparing', label: 'Restaurant Preparing', timestamp: minsAgo(1438) },
        { status: 'order_ready', label: 'Order Ready', timestamp: minsAgo(1420) },
        { status: 'rider_assigned', label: 'Rider Assigned', timestamp: minsAgo(1416) },
        { status: 'out_for_delivery', label: 'Out for Delivery', timestamp: minsAgo(1412) },
        { status: 'delivered', label: 'Delivered', timestamp: minsAgo(1400) },
      ],
      createdAt: minsAgo(1445),
      updatedAt: minsAgo(1400),
    },
  ];

  const accounts: StoredUserAccount[] = [
    {
      id: 'cust-amina',
      name: 'Amina Hassan',
      email: 'amina.hassan@example.co.ke',
      phone: '+254 712 345 678',
      passwordHash: hashPassword('TamuDemo2026!'),
      role: 'customer',
    },
  ];

  return {
    categories,
    zones,
    restaurants,
    menuItems,
    promos,
    riders,
    customers,
    orders,
    accounts,
    adminPasscodeHash: null,
  };
}

class TamuStore {
  private state: StoreState;

  constructor() {
    this.state = this.loadState();
  }

  public async initStorage(): Promise<void> {
    if (!isPostgresConfigured()) return;
    const loaded = await initAndLoadPostgres(this.state);
    if (loaded) {
      this.state = loaded;
      this.persistFileOnly(loaded);
    }
  }

  private loadState(): StoreState {
    const seed = createSeedState();
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as StoreState;
        if (parsed && Array.isArray(parsed.restaurants) && Array.isArray(parsed.orders)) {
          // Backfill coordinates if loading a pre-maps store file
          const zoneById = new Map(seed.zones.map((z) => [z.id, z]));
          const restById = new Map(seed.restaurants.map((r) => [r.id, r]));
          const riderById = new Map(seed.riders.map((r) => [r.id, r]));
          parsed.zones = (parsed.zones || []).map((z) => ({
            ...z,
            coordinates: z.coordinates || zoneById.get(z.id)?.coordinates || { lat: -1.2898, lng: 36.7879 },
          }));
          parsed.restaurants = parsed.restaurants.map((r) => ({
            ...r,
            coordinates: r.coordinates || restById.get(r.id)?.coordinates || { lat: -1.2898, lng: 36.7879 },
          }));
          parsed.riders = (parsed.riders || []).map((r) => ({
            ...r,
            currentLocation: r.currentLocation || riderById.get(r.id)?.currentLocation || { lat: -1.2898, lng: 36.7879 },
          }));
          parsed.orders = parsed.orders.map((o) => {
            const restCoords = parsed.restaurants.find((r) => r.id === o.restaurantId)?.coordinates;
            const zoneCoords = parsed.zones.find((z) => z.estate.toLowerCase() === o.deliveryAddress?.estate?.toLowerCase())?.coordinates;
            return {
              ...o,
              pickupCoordinates: o.pickupCoordinates || restCoords || { lat: -1.2921, lng: 36.7885 },
              dropoffCoordinates: o.dropoffCoordinates || o.deliveryAddress?.coordinates || zoneCoords || { lat: -1.2889, lng: 36.7988 },
              riderCoordinates: o.riderCoordinates || (o.riderId ? parsed.riders.find((r) => r.id === o.riderId)?.currentLocation : undefined),
            };
          });
          return parsed;
        }
      }
    } catch (error) {
      console.warn('Could not load persisted store, initializing fresh state:', error);
    }
    this.persistFileOnly(seed);
    return seed;
  }

  public save(): void {
    this.persistFileOnly(this.state);
    if (isPostgresConfigured()) {
      queuePostgresSync(this.state);
    }
  }

  private persistFileOnly(data: StoreState): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${DATA_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
      fs.renameSync(tmp, DATA_FILE);
    } catch (error) {
      console.error('Failed to persist store:', error);
    }
  }

  public getState(): StoreState {
    return this.state;
  }
}

export const store = new TamuStore();
