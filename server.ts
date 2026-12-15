import crypto from 'node:crypto';
import fs from 'node:fs';
import dotenv from 'dotenv';
import express, { type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  calculateCartTotals,
  calculateDistanceKm,
  canTransitionOrderStatus,
  isValidImageUrlOrPath,
  normalizeKenyanPhone,
  ORDER_STAGE_META,
  validatePortalRegistrationInput,
} from './src/shared/domain.ts';
import type {
  CartItem,
  FoodCategorySlug,
  LatLngCoords,
  MenuItem,
  Order,
  OrderStatus,
  PaymentMethod,
  Restaurant,
  RiderProfile,
  UserRole,
} from './src/shared/types.ts';
import {
  hashPassword,
  optionalAuth,
  requireAuth,
  requireRole,
  signSessionToken,
  timingSafeEqualString,
  verifyPassword,
  type AuthedRequest,
} from './server/auth.ts';
import { initiateMpesaStkPush, queryMpesaStkStatus } from './server/mpesa.ts';
import { store } from './server/store.ts';

dotenv.config();

const orderStreams = new Map<string, Set<Response>>();

function broadcastOrderUpdate(order: Order): void {
  const listeners = orderStreams.get(order.id);
  if (!listeners) return;
  const payload = `data: ${JSON.stringify(order)}\n\n`;
  for (const res of listeners) {
    res.write(payload);
  }
}

const UPLOADS_DIR = path.resolve(process.cwd(), '.data', 'uploads');

function sanitizeCoordinates(raw: unknown): LatLngCoords | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as { lat?: unknown; lng?: unknown };
  if (
    typeof candidate.lat === 'number' &&
    typeof candidate.lng === 'number' &&
    Number.isFinite(candidate.lat) &&
    Number.isFinite(candidate.lng) &&
    candidate.lat >= -90 &&
    candidate.lat <= 90 &&
    candidate.lng >= -180 &&
    candidate.lng <= 180
  ) {
    return {
      lat: Number(candidate.lat.toFixed(6)),
      lng: Number(candidate.lng.toFixed(6)),
    };
  }
  return undefined;
}

async function startServer(): Promise<void> {
  await store.initStorage();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));
  app.use(optionalAuth);

  // --- Safe Static & Authenticated Image Upload Serving ---
  app.get('/api/uploads/:filename', (req, res) => {
    const { filename } = req.params;
    if (!/^[a-f0-9-]+\.(png|jpg|jpeg|webp)$/i.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const targetPath = path.join(UPLOADS_DIR, filename);
    if (!fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  app.post(
    '/api/uploads/image',
    requireAuth,
    requireRole('admin', 'restaurant'),
    (req, res) => {
      const { dataUrl } = req.body as { dataUrl?: string };
      if (typeof dataUrl !== 'string') {
        res.status(400).json({ error: 'Image dataUrl is required.' });
        return;
      }
      const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
        dataUrl.trim(),
      );
      if (!match) {
        res.status(400).json({ error: 'Only PNG, JPEG, or WEBP images are supported.' });
        return;
      }
      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
        res.status(400).json({ error: 'Uploaded image must be under 2 MB.' });
        return;
      }
      if (!fs.existsSync(UPLOADS_DIR)) {
        fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      }
      const safeFilename = `${crypto.randomUUID()}.${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, safeFilename), buffer);
      res.status(201).json({ imageUrl: `/api/uploads/${safeFilename}` });
    },
  );

  // --- Public Catalog & Discovery ---
  app.get('/api/bootstrap', (_req, res) => {
    const state = store.getState();
    res.json({
      categories: state.categories,
      zones: state.zones,
      restaurants: state.restaurants,
      menuItems: state.menuItems,
      promos: state.promos.filter((p) => p.active),
    });
  });

  app.get('/api/restaurants', (_req, res) => {
    res.json({ restaurants: store.getState().restaurants });
  });

  app.get('/api/restaurants/:id', (req, res) => {
    const state = store.getState();
    const restaurant = state.restaurants.find((r) => r.id === req.params.id);
    if (!restaurant) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }
    const items = state.menuItems.filter((m) => m.restaurantId === restaurant.id);
    res.json({ restaurant, menuItems: items });
  });

  // --- Authentication & Role Sessions ---
  app.post('/api/auth/register', (req, res) => {
    const { name, email, phone, password } = req.body as {
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
    };
    if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
      res.status(400).json({ error: 'Name, email, and a password of at least 6 characters are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const state = store.getState();
    if (state.accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    let formattedPhone = '+254 712 000 000';
    if (phone?.trim()) {
      const check = normalizeKenyanPhone(phone);
      if (!check.valid) {
        res.status(400).json({ error: check.error });
        return;
      }
      formattedPhone = check.formatted;
    }

    const id = `cust-${crypto.randomBytes(4).toString('hex')}`;
    const account = {
      id,
      name: name.trim(),
      email: normalizedEmail,
      phone: formattedPhone,
      passwordHash: hashPassword(password),
      role: 'customer' as const,
    };
    state.accounts.push(account);
    state.customers.push({
      id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      defaultEstate: 'Kilimani',
      orderCount: 0,
      totalSpentKES: 0,
      createdAt: new Date().toISOString(),
    });
    store.save();

    const authUser = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      role: 'customer' as const,
    };
    const token = signSessionToken(authUser);
    res.status(201).json({ user: authUser, token });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password, expectedRole } = req.body as {
      email?: string;
      password?: string;
      expectedRole?: UserRole;
    };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const account = store.getState().accounts.find((a) => a.email.toLowerCase() === normalizedEmail);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (expectedRole && account.role !== expectedRole && account.role !== 'admin') {
      res.status(403).json({
        error: `This email belongs to a ${account.role} account. Sign in with a ${expectedRole} account or register one below.`,
      });
      return;
    }
    const authUser = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      role: account.role,
      restaurantId: account.restaurantId,
      riderId: account.riderId,
    };
    const token = signSessionToken(authUser);
    res.json({ user: authUser, token });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: req.authUser });
  });

  app.get('/api/auth/portal-directory', (_req, res) => {
    const state = store.getState();
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    res.json({
      restaurants: state.restaurants.map((r) => ({
        id: r.id,
        name: r.name,
        estate: r.estate,
      })),
      riders: state.riders.map((r) => ({
        id: r.id,
        name: r.name,
        plateNumber: r.plateNumber,
        zone: r.zone,
      })),
      counts: {
        restaurantAccounts: state.accounts.filter((a) => a.role === 'restaurant').length,
        riderAccounts: state.accounts.filter((a) => a.role === 'rider').length,
        adminConfigured: Boolean(envPasscode || state.adminPasscodeHash),
      },
    });
  });

  app.post('/api/auth/register-portal', (req, res) => {
    const {
      role,
      name,
      email,
      phone,
      password,
      restaurantId,
      riderId,
      vehicleType,
      plateNumber,
      zone,
    } = req.body as {
      role?: string;
      name?: string;
      email?: string;
      phone?: string;
      password?: string;
      restaurantId?: string;
      riderId?: string;
      vehicleType?: 'Motorbike' | 'Electric Bike';
      plateNumber?: string;
      zone?: string;
    };

    const validation = validatePortalRegistrationInput({
      role: role || '',
      name,
      email,
      phone,
      password,
      restaurantId,
      riderId,
      plateNumber,
    });
    if (!validation.valid) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const state = store.getState();
    const normalizedEmail = email!.trim().toLowerCase();
    if (state.accounts.some((a) => a.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists. Switch to Sign In.' });
      return;
    }

    if (role === 'restaurant') {
      const rest = state.restaurants.find((r) => r.id === restaurantId);
      if (!rest) {
        res.status(400).json({ error: 'Selected partner kitchen does not exist.' });
        return;
      }
      const id = `partner-${crypto.randomBytes(4).toString('hex')}`;
      const account = {
        id,
        name: name!.trim(),
        email: normalizedEmail,
        phone: validation.formattedPhone!,
        passwordHash: hashPassword(password!),
        role: 'restaurant' as const,
        restaurantId: rest.id,
      };
      state.accounts.push(account);
      store.save();

      const authUser = {
        id: account.id,
        name: account.name,
        email: account.email,
        phone: account.phone,
        role: 'restaurant' as const,
        restaurantId: rest.id,
      };
      res.status(201).json({ user: authUser, token: signSessionToken(authUser) });
      return;
    }

    // role === 'rider'
    let linkedRider = riderId
      ? state.riders.find((r) => r.id === riderId)
      : undefined;
    if (riderId && !linkedRider) {
      res.status(400).json({ error: 'Selected courier profile was not found.' });
      return;
    }
    if (!linkedRider) {
      const newRiderId = `rider-${crypto.randomBytes(4).toString('hex')}`;
      const createdRider: RiderProfile = {
        id: newRiderId,
        name: name!.trim(),
        phone: validation.formattedPhone!,
        vehicleType: vehicleType === 'Electric Bike' ? 'Electric Bike' : 'Motorbike',
        plateNumber: plateNumber!.trim().toUpperCase(),
        isOnline: true,
        zone: zone?.trim() || 'Kilimani · Westlands',
        rating: 4.9,
        completedDeliveries: 0,
        todayEarningsKES: 0,
        totalEarningsKES: 0,
        currentLocation: { lat: -1.2898, lng: 36.7879 },
      };
      state.riders.push(createdRider);
      linkedRider = createdRider;
    }

    const id = `acct-${crypto.randomBytes(4).toString('hex')}`;
    const account = {
      id,
      name: name!.trim(),
      email: normalizedEmail,
      phone: validation.formattedPhone!,
      passwordHash: hashPassword(password!),
      role: 'rider' as const,
      riderId: linkedRider.id,
    };
    state.accounts.push(account);
    store.save();

    const authUser = {
      id: account.id,
      name: account.name,
      email: account.email,
      phone: account.phone,
      role: 'rider' as const,
      riderId: linkedRider.id,
    };
    res.status(201).json({ user: authUser, token: signSessionToken(authUser) });
  });

  // --- Admin Auth (First-Run Claim or ENV Passcode) ---
  app.get('/api/auth/admin-status', (_req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const state = store.getState();
    res.json({
      configured: Boolean(envPasscode || state.adminPasscodeHash),
      envLocked: Boolean(envPasscode),
    });
  });

  app.post('/api/auth/admin-claim', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const state = store.getState();
    if (envPasscode || state.adminPasscodeHash) {
      res.status(409).json({ error: 'Admin passcode is already configured.' });
      return;
    }
    const { passcode } = req.body as { passcode?: string };
    if (!passcode || passcode.trim().length < 6) {
      res.status(400).json({ error: 'Choose an admin passcode with at least 6 characters.' });
      return;
    }
    state.adminPasscodeHash = hashPassword(passcode.trim());
    store.save();

    const authUser = {
      id: 'admin-primary',
      name: 'Tamu Operations Admin',
      email: 'ops@tamu.co.ke',
      phone: '+254 700 000 001',
      role: 'admin' as const,
    };
    res.status(201).json({ user: authUser, token: signSessionToken(authUser) });
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const { passcode } = req.body as { passcode?: string };
    if (!passcode?.trim()) {
      res.status(400).json({ error: 'Admin passcode is required.' });
      return;
    }
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const state = store.getState();
    const valid = envPasscode
      ? timingSafeEqualString(passcode.trim(), envPasscode)
      : state.adminPasscodeHash
        ? verifyPassword(passcode.trim(), state.adminPasscodeHash)
        : false;

    if (!valid) {
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }
    const authUser = {
      id: 'admin-primary',
      name: 'Tamu Operations Admin',
      email: 'ops@tamu.co.ke',
      phone: '+254 700 000 001',
      role: 'admin' as const,
    };
    res.json({ user: authUser, token: signSessionToken(authUser) });
  });

  // --- Orders & Kenyan Checkout ---
  app.get('/api/orders', (req: AuthedRequest, res) => {
    const state = store.getState();
    const customerId = req.query.customerId as string | undefined;
    const list = customerId
      ? state.orders.filter((o) => o.customerId === customerId)
      : state.orders;
    res.json({ orders: list });
  });

  app.get('/api/orders/:id', (req, res) => {
    const order = store.getState().orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order });
  });

  app.get('/api/orders/:id/stream', (req, res) => {
    const order = store.getState().orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(`data: ${JSON.stringify(order)}\n\n`);

    if (!orderStreams.has(order.id)) {
      orderStreams.set(order.id, new Set());
    }
    orderStreams.get(order.id)!.add(res);

    req.on('close', () => {
      orderStreams.get(order.id)?.delete(res);
    });
  });

  app.post('/api/orders', async (req: AuthedRequest, res) => {
    try {
      const {
        customerId,
        customerName,
        customerPhone,
        items,
        deliveryAddress,
        deliveryInstructions,
        paymentMethod,
        mpesaPhone,
        promoCode,
      } = req.body as {
        customerId?: string;
        customerName?: string;
        customerPhone?: string;
        items?: CartItem[];
        deliveryAddress?: {
          county: string;
          town: string;
          estate: string;
          streetDetails: string;
          coordinates?: LatLngCoords;
          placeId?: string;
        };
        deliveryInstructions?: string;
        paymentMethod?: PaymentMethod;
        mpesaPhone?: string;
        promoCode?: string;
      };

      if (!items || !Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'Your cart is empty.' });
        return;
      }
      if (!customerName?.trim() || !deliveryAddress?.estate || !deliveryAddress?.streetDetails?.trim()) {
        res.status(400).json({ error: 'Customer name and delivery address details are required.' });
        return;
      }
      const phoneCheck = normalizeKenyanPhone(customerPhone || mpesaPhone || '');
      if (!phoneCheck.valid) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }

      const state = store.getState();
      const firstRestaurant = state.restaurants.find((r) => r.id === items[0].restaurantId);
      if (!firstRestaurant) {
        res.status(400).json({ error: 'Invalid restaurant selection.' });
        return;
      }

      // Server-side authoritative pricing calculation (never trust client totals)
      const sanitizedCart: CartItem[] = [];
      for (const clientItem of items) {
        const dbItem = state.menuItems.find((m) => m.id === clientItem.menuItemId);
        if (!dbItem || !dbItem.isAvailable) {
          res.status(400).json({ error: `${clientItem.name} is currently unavailable.` });
          return;
        }
        const validSize =
          dbItem.sizes.find((s) => s.id === clientItem.size?.id) || dbItem.sizes[0];
        const validAddons = dbItem.addons.filter((a) =>
          clientItem.selectedAddons?.some((sa) => sa.id === a.id),
        );
        sanitizedCart.push({
          ...clientItem,
          basePriceKES: dbItem.priceKES,
          size: validSize,
          selectedAddons: validAddons,
          quantity: Math.max(1, Math.min(20, Math.round(clientItem.quantity || 1))),
        });
      }

      const zone = state.zones.find(
        (z) => z.estate.toLowerCase() === deliveryAddress.estate.toLowerCase(),
      );
      const baseDeliveryFee = zone ? zone.feeKES : firstRestaurant.deliveryFeeKES;
      const totals = calculateCartTotals(
        sanitizedCart,
        baseDeliveryFee,
        promoCode || '',
        state.promos,
      );

      const orderId = `ord-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`;
      const orderNumber = `TM-${1049 + state.orders.length}`;
      const nowIso = new Date().toISOString();
      const method: PaymentMethod = paymentMethod || 'mpesa';

      let paymentDetails: Order['payment'] = {
        method,
        status: method === 'cash_on_delivery' ? 'cod_due' : 'paid',
        phoneNumber: phoneCheck.formatted,
        amountKES: totals.totalKES,
        verifiedAt: method === 'card' ? nowIso : undefined,
      };

      if (method === 'mpesa') {
        const mpesaTarget = mpesaPhone?.trim() || phoneCheck.formatted;
        const stk = await initiateMpesaStkPush({
          phone: mpesaTarget,
          amountKES: totals.totalKES,
          orderNumber,
        });
        paymentDetails = {
          method: 'mpesa',
          status: 'stk_pushed',
          phoneNumber: phoneCheck.formatted,
          checkoutRequestId: stk.checkoutRequestId,
          merchantRequestId: stk.merchantRequestId,
          amountKES: totals.totalKES,
          mode: stk.mode,
        };
      }

      const dropoffCoordinates =
        sanitizeCoordinates(deliveryAddress.coordinates) ||
        zone?.coordinates ||
        firstRestaurant.coordinates;
      const pickupCoordinates = firstRestaurant.coordinates;
      const distanceKm = calculateDistanceKm(pickupCoordinates, dropoffCoordinates);

      const newOrder: Order = {
        id: orderId,
        orderNumber,
        customerId: req.authUser?.id || customerId || 'cust-amina',
        customerName: customerName.trim(),
        customerPhone: phoneCheck.formatted,
        restaurantId: firstRestaurant.id,
        restaurantName: firstRestaurant.name,
        restaurantEstate: firstRestaurant.estate,
        items: sanitizedCart.map((ci) => {
          const addonsSum = ci.selectedAddons.reduce((s, a) => s + a.priceKES, 0);
          const unit = ci.basePriceKES + ci.size.priceDeltaKES + addonsSum;
          return {
            menuItemId: ci.menuItemId,
            name: ci.name,
            quantity: ci.quantity,
            unitPriceKES: unit,
            lineTotalKES: unit * ci.quantity,
            sizeName: ci.size.name,
            customizationsSummary: Object.values(ci.selectedCustomizations || {}).join(' · '),
            addonsSummary: ci.selectedAddons.map((a) => a.name).join(', '),
            specialInstructions: ci.specialInstructions || '',
          };
        }),
        deliveryAddress: {
          county: deliveryAddress.county || 'Nairobi',
          town: deliveryAddress.town || 'Nairobi',
          estate: deliveryAddress.estate,
          streetDetails: deliveryAddress.streetDetails.trim(),
          coordinates: dropoffCoordinates,
          placeId: typeof deliveryAddress.placeId === 'string' ? deliveryAddress.placeId : undefined,
        },
        pickupCoordinates,
        dropoffCoordinates,
        distanceKm,
        deliveryInstructions: deliveryInstructions?.trim() || 'Call on arrival',
        subtotalKES: totals.subtotalKES,
        deliveryFeeKES: totals.deliveryFeeKES,
        discountKES: totals.discountKES,
        totalKES: totals.totalKES,
        promoCode: totals.appliedPromo?.code,
        status: 'order_confirmed',
        payment: paymentDetails,
        estimatedArrivalText: firstRestaurant.etaMinutes,
        timeline: [
          {
            status: 'order_confirmed',
            label: 'Order Confirmed',
            timestamp: nowIso,
            note:
              method === 'mpesa'
                ? 'Awaiting M-Pesa PIN verification'
                : method === 'cash_on_delivery'
                  ? 'Cash on Delivery selected'
                  : 'Card payment authorized',
          },
        ],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      state.orders.unshift(newOrder);
      store.save();
      res.status(201).json({ order: newOrder });
    } catch (error) {
      res.status(400).json({
        error: error instanceof Error ? error.message : 'Unable to create order.',
      });
    }
  });

  // --- M-Pesa Server-Side Verification & Daraja Callback ---
  app.get('/api/payments/mpesa/status/:checkoutRequestId', async (req, res) => {
    try {
      const state = store.getState();
      const order = state.orders.find(
        (o) => o.payment.checkoutRequestId === req.params.checkoutRequestId,
      );
      if (!order) {
        res.status(404).json({ error: 'Checkout request not found.' });
        return;
      }
      if (order.payment.status === 'paid') {
        res.json({ order, status: 'paid' });
        return;
      }

      const result = await queryMpesaStkStatus(req.params.checkoutRequestId);
      if (result.status === 'paid') {
        order.payment.status = 'paid';
        order.payment.mpesaReceiptNumber =
          result.mpesaReceiptNumber || order.payment.mpesaReceiptNumber;
        order.payment.verifiedAt = new Date().toISOString();
        if (order.timeline[0]) {
          order.timeline[0].note = `M-Pesa verified (${order.payment.mpesaReceiptNumber || 'Daraja'})`;
        }
        order.updatedAt = new Date().toISOString();
        store.save();
        broadcastOrderUpdate(order);
      } else if (result.status === 'failed') {
        order.payment.status = 'failed';
        order.updatedAt = new Date().toISOString();
        store.save();
        broadcastOrderUpdate(order);
      }

      res.json({ order, status: order.payment.status, message: result.resultDesc });
    } catch (error) {
      res.status(500).json({
        error: error instanceof Error ? error.message : 'Failed to verify M-Pesa status.',
      });
    }
  });

  // Safaricom Daraja Webhook Callback (server-to-server)
  app.post('/api/payments/mpesa/callback', (req, res) => {
    const stkCallback = req.body?.Body?.stkCallback as
      | {
          CheckoutRequestID?: string;
          ResultCode?: number;
          CallbackMetadata?: { Item?: Array<{ Name: string; Value?: unknown }> };
        }
      | undefined;

    if (stkCallback?.CheckoutRequestID) {
      const state = store.getState();
      const order = state.orders.find(
        (o) => o.payment.checkoutRequestId === stkCallback.CheckoutRequestID,
      );
      if (order) {
        if (stkCallback.ResultCode === 0) {
          const receiptItem = stkCallback.CallbackMetadata?.Item?.find(
            (i) => i.Name === 'MpesaReceiptNumber',
          );
          order.payment.status = 'paid';
          order.payment.mpesaReceiptNumber = String(receiptItem?.Value || 'DARAJA-OK');
          order.payment.verifiedAt = new Date().toISOString();
          if (order.timeline[0]) {
            order.timeline[0].note = `M-Pesa verified (${order.payment.mpesaReceiptNumber})`;
          }
        } else {
          order.payment.status = 'failed';
        }
        order.updatedAt = new Date().toISOString();
        store.save();
        broadcastOrderUpdate(order);
      }
    }
    res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  });

  // --- Restaurant Operator Portal Routes ---
  app.post(
    '/api/restaurant/orders/:id/status',
    requireAuth,
    requireRole('restaurant', 'admin'),
    (req: AuthedRequest, res) => {
      const { nextStatus } = req.body as { nextStatus?: OrderStatus };
      const state = store.getState();
      const order = state.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (
        req.authUser?.role === 'restaurant' &&
        req.authUser.restaurantId &&
        order.restaurantId !== req.authUser.restaurantId
      ) {
        res.status(403).json({ error: 'Order belongs to another restaurant.' });
        return;
      }
      if (!nextStatus || !canTransitionOrderStatus(order.status, nextStatus, req.authUser!.role)) {
        res.status(400).json({ error: 'Invalid status transition.' });
        return;
      }
      const nowIso = new Date().toISOString();
      order.status = nextStatus;
      order.updatedAt = nowIso;
      order.timeline.push({
        status: nextStatus,
        label: ORDER_STAGE_META[nextStatus].label,
        timestamp: nowIso,
      });

      // Automatically assign an available rider when order becomes ready
      if (nextStatus === 'order_ready' && !order.riderId) {
        const rider = state.riders.find((r) => r.isOnline) || state.riders[0];
        if (rider) {
          order.riderId = rider.id;
          order.riderName = rider.name;
          order.riderPhone = rider.phone;
          order.riderPlate = rider.plateNumber;
          order.riderCoordinates = rider.currentLocation || order.pickupCoordinates;
          order.status = 'rider_assigned';
          order.timeline.push({
            status: 'rider_assigned',
            label: ORDER_STAGE_META.rider_assigned.label,
            timestamp: nowIso,
            note: `${rider.name} (${rider.plateNumber})`,
          });
        }
      }

      store.save();
      broadcastOrderUpdate(order);
      res.json({ order });
    },
  );

  app.patch(
    '/api/restaurant/profile',
    requireAuth,
    requireRole('restaurant', 'admin'),
    (req: AuthedRequest, res) => {
      const state = store.getState();
      const targetRestId =
        req.authUser?.role === 'restaurant'
          ? req.authUser.restaurantId
          : (req.body.restaurantId as string | undefined);
      const rest = state.restaurants.find((r) => r.id === targetRestId);
      if (!rest) {
        res.status(404).json({ error: 'Restaurant not found.' });
        return;
      }
      const { isOpen, etaMinutes, promoLabel, description, address, imageUrl } = req.body as {
        isOpen?: boolean;
        etaMinutes?: string;
        promoLabel?: string;
        description?: string;
        address?: string;
        imageUrl?: string;
      };
      if (typeof isOpen === 'boolean') rest.isOpen = isOpen;
      if (typeof etaMinutes === 'string' && etaMinutes.trim()) rest.etaMinutes = etaMinutes.trim();
      if (typeof promoLabel === 'string') rest.promoLabel = promoLabel.trim() || undefined;
      if (typeof description === 'string' && description.trim()) rest.description = description.trim();
      if (typeof address === 'string' && address.trim()) rest.address = address.trim();
      if (typeof imageUrl === 'string' && isValidImageUrlOrPath(imageUrl)) {
        rest.imageUrl = imageUrl.trim();
      }
      store.save();
      res.json({ restaurant: rest });
    },
  );

  app.patch(
    '/api/restaurant/menu/:itemId',
    requireAuth,
    requireRole('restaurant', 'admin'),
    (req: AuthedRequest, res) => {
      const state = store.getState();
      const item = state.menuItems.find((m) => m.id === req.params.itemId);
      if (!item) {
        res.status(404).json({ error: 'Menu item not found.' });
        return;
      }
      if (
        req.authUser?.role === 'restaurant' &&
        req.authUser.restaurantId &&
        item.restaurantId !== req.authUser.restaurantId
      ) {
        res.status(403).json({ error: 'Item belongs to another restaurant.' });
        return;
      }
      const {
        name,
        description,
        category,
        priceKES,
        originalPriceKES,
        imageUrl,
        isAvailable,
        prepTimeMinutes,
        isBestSeller,
        isRecommended,
        isSpecialOffer,
      } = req.body as Partial<MenuItem>;
      if (typeof name === 'string' && name.trim()) item.name = name.trim();
      if (typeof description === 'string' && description.trim()) item.description = description.trim();
      if (typeof category === 'string' && (category as string) !== 'all') {
        item.category = category as Exclude<FoodCategorySlug, 'all'>;
      }
      if (typeof priceKES === 'number' && priceKES >= 50) {
        item.priceKES = Math.round(priceKES);
      }
      if (typeof originalPriceKES === 'number' && originalPriceKES > 0) {
        item.originalPriceKES = Math.round(originalPriceKES);
      } else if (originalPriceKES === null || originalPriceKES === 0) {
        item.originalPriceKES = undefined;
      }
      if (typeof imageUrl === 'string' && isValidImageUrlOrPath(imageUrl)) {
        item.imageUrl = imageUrl.trim();
      }
      if (typeof isAvailable === 'boolean') item.isAvailable = isAvailable;
      if (typeof prepTimeMinutes === 'number' && prepTimeMinutes >= 5) {
        item.prepTimeMinutes = Math.round(prepTimeMinutes);
      }
      if (typeof isBestSeller === 'boolean') item.isBestSeller = isBestSeller;
      if (typeof isRecommended === 'boolean') item.isRecommended = isRecommended;
      if (typeof isSpecialOffer === 'boolean') item.isSpecialOffer = isSpecialOffer;

      store.save();
      res.json({ menuItem: item });
    },
  );

  app.post(
    '/api/restaurant/menu',
    requireAuth,
    requireRole('restaurant', 'admin'),
    (req: AuthedRequest, res) => {
      const state = store.getState();
      const {
        restaurantId,
        name,
        description,
        category,
        priceKES,
        originalPriceKES,
        imageUrl,
        prepTimeMinutes,
        isBestSeller,
        isRecommended,
        isSpecialOffer,
      } = req.body as {
        restaurantId?: string;
        name?: string;
        description?: string;
        category?: string;
        priceKES?: number;
        originalPriceKES?: number;
        imageUrl?: string;
        prepTimeMinutes?: number;
        isBestSeller?: boolean;
        isRecommended?: boolean;
        isSpecialOffer?: boolean;
      };
      const targetRestId =
        req.authUser?.role === 'restaurant' ? req.authUser.restaurantId : restaurantId;
      const rest = state.restaurants.find((r) => r.id === targetRestId);
      if (!rest) {
        res.status(400).json({ error: 'Valid restaurant is required.' });
        return;
      }
      if (!name?.trim() || !priceKES || priceKES < 50) {
        res.status(400).json({ error: 'Dish name and valid KES price (>= 50) are required.' });
        return;
      }
      const chosenCategory = (
        category && category !== 'all' ? category : rest.categories[0] || 'grilled'
      ) as Exclude<FoodCategorySlug, 'all'>;

      const newItem: MenuItem = {
        id: `item-${crypto.randomBytes(4).toString('hex')}`,
        restaurantId: rest.id,
        name: name.trim(),
        description: description?.trim() || 'Freshly prepared chef signature dish.',
        category: chosenCategory,
        priceKES: Math.round(priceKES),
        originalPriceKES:
          typeof originalPriceKES === 'number' && originalPriceKES > priceKES
            ? Math.round(originalPriceKES)
            : undefined,
        imageUrl: imageUrl && isValidImageUrlOrPath(imageUrl) ? imageUrl.trim() : rest.imageUrl,
        isAvailable: true,
        isBestSeller: Boolean(isBestSeller),
        isRecommended: isRecommended ?? true,
        isSpecialOffer: Boolean(isSpecialOffer),
        prepTimeMinutes: Math.max(5, Math.round(Number(prepTimeMinutes) || 20)),
        sizes: [{ id: 'sz-std', name: 'Standard', priceDeltaKES: 0 }],
        addons: [],
        customizations: [],
      };
      if (!rest.categories.includes(chosenCategory)) {
        rest.categories.push(chosenCategory);
      }
      state.menuItems.unshift(newItem);
      store.save();
      res.status(201).json({ menuItem: newItem });
    },
  );

  app.delete(
    '/api/restaurant/menu/:itemId',
    requireAuth,
    requireRole('restaurant', 'admin'),
    (req: AuthedRequest, res) => {
      const state = store.getState();
      const idx = state.menuItems.findIndex((m) => m.id === req.params.itemId);
      if (idx === -1) {
        res.status(404).json({ error: 'Menu item not found.' });
        return;
      }
      const item = state.menuItems[idx];
      if (
        req.authUser?.role === 'restaurant' &&
        req.authUser.restaurantId &&
        item.restaurantId !== req.authUser.restaurantId
      ) {
        res.status(403).json({ error: 'Item belongs to another restaurant.' });
        return;
      }
      state.menuItems.splice(idx, 1);
      store.save();
      res.json({ deletedId: item.id });
    },
  );

  // --- Rider Portal Routes ---
  app.get('/api/rider/dashboard', requireAuth, requireRole('rider', 'admin'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const riderId =
      req.authUser?.role === 'rider'
        ? req.authUser.riderId
        : (req.query.riderId as string) || state.riders[0]?.id;
    const rider = state.riders.find((r) => r.id === riderId);
    if (!rider) {
      res.status(404).json({ error: 'Courier profile not found.' });
      return;
    }
    const assignedOrders = state.orders.filter(
      (o) =>
        o.riderId === rider.id ||
        (o.status === 'order_ready' && !o.riderId),
    );
    res.json({ rider, orders: assignedOrders });
  });

  app.patch('/api/rider/status', requireAuth, requireRole('rider', 'admin'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const riderId =
      req.authUser?.role === 'rider'
        ? req.authUser.riderId
        : (req.body.riderId as string | undefined) || state.riders[0]?.id;
    const rider = state.riders.find((r) => r.id === riderId);
    if (!rider) {
      res.status(404).json({ error: 'Rider not found.' });
      return;
    }
    if (typeof req.body.isOnline === 'boolean') {
      rider.isOnline = req.body.isOnline;
    }
    store.save();
    res.json({ rider });
  });

  app.post('/api/rider/orders/:id/claim', requireAuth, requireRole('rider', 'admin'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const order = state.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const targetRiderId =
      req.authUser?.role === 'rider'
        ? req.authUser.riderId
        : (req.body.riderId as string | undefined) || state.riders[0]?.id;
    if (order.riderId && order.riderId !== targetRiderId) {
      res.status(409).json({ error: 'Order has already been claimed by another courier.' });
      return;
    }
    const rider = state.riders.find((r) => r.id === targetRiderId);
    if (!rider) {
      res.status(400).json({ error: 'Valid courier profile required.' });
      return;
    }
    const nowIso = new Date().toISOString();
    order.riderId = rider.id;
    order.riderName = rider.name;
    order.riderPhone = rider.phone;
    order.riderPlate = rider.plateNumber;
    order.riderCoordinates = rider.currentLocation || order.pickupCoordinates;
    if (order.status === 'order_ready') {
      order.status = 'rider_assigned';
      order.timeline.push({
        status: 'rider_assigned',
        label: ORDER_STAGE_META.rider_assigned.label,
        timestamp: nowIso,
        note: `Claimed by ${rider.name} (${rider.plateNumber})`,
      });
    }
    order.updatedAt = nowIso;
    store.save();
    broadcastOrderUpdate(order);
    res.json({ order, rider });
  });

  app.post('/api/rider/location', requireAuth, requireRole('rider', 'admin'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const coords = sanitizeCoordinates(req.body);
    if (!coords) {
      res.status(400).json({ error: 'Valid lat and lng coordinates are required.' });
      return;
    }
    const riderId =
      req.authUser?.role === 'rider'
        ? req.authUser.riderId
        : (req.body.riderId as string | undefined) || state.riders[0]?.id;
    const rider = state.riders.find((r) => r.id === riderId);
    if (!rider) {
      res.status(404).json({ error: 'Rider not found.' });
      return;
    }
    rider.currentLocation = coords;
    const updatedOrders: Order[] = [];
    for (const order of state.orders) {
      if (
        order.riderId === rider.id &&
        (order.status === 'rider_assigned' || order.status === 'out_for_delivery')
      ) {
        order.riderCoordinates = coords;
        if (order.dropoffCoordinates) {
          const remainingKm = calculateDistanceKm(coords, order.dropoffCoordinates);
          const estMins = Math.max(2, Math.round(remainingKm * 4 + 2));
          order.estimatedArrivalText = `${estMins} mins away (${remainingKm.toFixed(1)} km)`;
        }
        order.updatedAt = new Date().toISOString();
        updatedOrders.push(order);
        broadcastOrderUpdate(order);
      }
    }
    store.save();
    res.json({ rider, updatedOrders });
  });

  app.post(
    '/api/rider/orders/:id/status',
    requireAuth,
    requireRole('rider', 'admin'),
    (req: AuthedRequest, res) => {
      const { nextStatus } = req.body as { nextStatus?: OrderStatus };
      const state = store.getState();
      const order = state.orders.find((o) => o.id === req.params.id);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (
        req.authUser?.role === 'rider' &&
        order.riderId &&
        order.riderId !== req.authUser.riderId
      ) {
        res.status(403).json({ error: 'This delivery is assigned to another courier.' });
        return;
      }
      if (!nextStatus || !canTransitionOrderStatus(order.status, nextStatus, req.authUser!.role)) {
        res.status(400).json({ error: 'Invalid rider status update.' });
        return;
      }

      const rider =
        state.riders.find((r) => r.id === (req.authUser?.riderId || order.riderId)) ||
        state.riders[0];

      const nowIso = new Date().toISOString();
      if (!order.riderId && rider) {
        order.riderId = rider.id;
        order.riderName = rider.name;
        order.riderPhone = rider.phone;
        order.riderPlate = rider.plateNumber;
      }
      order.status = nextStatus;
      order.updatedAt = nowIso;
      if (nextStatus === 'out_for_delivery') {
        if (order.pickupCoordinates && order.dropoffCoordinates) {
          order.riderCoordinates = {
            lat: Number(((order.pickupCoordinates.lat + order.dropoffCoordinates.lat) / 2).toFixed(6)),
            lng: Number(((order.pickupCoordinates.lng + order.dropoffCoordinates.lng) / 2).toFixed(6)),
          };
        } else {
          order.riderCoordinates = rider?.currentLocation || order.pickupCoordinates;
        }
        order.estimatedArrivalText = '10 mins away';
      }
      if (nextStatus === 'delivered') {
        order.estimatedArrivalText = 'Delivered';
        order.riderCoordinates = order.dropoffCoordinates || order.riderCoordinates;
        if (order.payment.method === 'cash_on_delivery') {
          order.payment.status = 'paid';
          order.payment.verifiedAt = nowIso;
        }
        if (rider) {
          rider.completedDeliveries += 1;
          const payout = Math.max(120, Math.round(order.deliveryFeeKES * 0.85));
          rider.todayEarningsKES += payout;
          rider.totalEarningsKES += payout;
        }
      }
      order.timeline.push({
        status: nextStatus,
        label: ORDER_STAGE_META[nextStatus].label,
        timestamp: nowIso,
      });

      store.save();
      broadcastOrderUpdate(order);
      res.json({ order, rider });
    },
  );

  // --- Admin Operations Routes ---
  app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
    const state = store.getState();
    const paidOrders = state.orders.filter((o) => o.status !== 'rejected');
    const totalRevenueKES = paidOrders.reduce((s, o) => s + o.totalKES, 0);
    const mpesaVolumeKES = paidOrders
      .filter((o) => o.payment.method === 'mpesa' && o.payment.status === 'paid')
      .reduce((s, o) => s + o.totalKES, 0);

    res.json({
      metrics: {
        totalRevenueKES,
        mpesaVolumeKES,
        totalOrders: state.orders.length,
        activeOrders: state.orders.filter(
          (o) => o.status !== 'delivered' && o.status !== 'rejected',
        ).length,
        activeRestaurants: state.restaurants.filter((r) => r.isOpen).length,
        onlineRiders: state.riders.filter((r) => r.isOnline).length,
      },
      orders: state.orders,
      restaurants: state.restaurants,
      menuItems: state.menuItems,
      categories: state.categories,
      customers: state.customers,
      riders: state.riders,
      promos: state.promos,
      zones: state.zones,
    });
  });

  app.post('/api/admin/products', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const {
      restaurantId,
      name,
      description,
      category,
      priceKES,
      originalPriceKES,
      imageUrl,
      prepTimeMinutes,
      isAvailable,
      isBestSeller,
      isRecommended,
      isSpecialOffer,
    } = req.body as Partial<MenuItem>;

    const rest = state.restaurants.find((r) => r.id === restaurantId);
    if (!rest) {
      res.status(400).json({ error: 'Select a valid restaurant.' });
      return;
    }
    if (!name?.trim() || typeof priceKES !== 'number' || priceKES < 50) {
      res.status(400).json({ error: 'Product name and valid KES price (>= 50) are required.' });
      return;
    }
    const chosenCategory = (
      category && (category as string) !== 'all' ? category : rest.categories[0] || 'grilled'
    ) as Exclude<FoodCategorySlug, 'all'>;

    const product: MenuItem = {
      id: `item-${crypto.randomBytes(4).toString('hex')}`,
      restaurantId: rest.id,
      name: name.trim(),
      description: description?.trim() || 'Freshly prepared signature dish.',
      category: chosenCategory,
      priceKES: Math.round(priceKES),
      originalPriceKES:
        typeof originalPriceKES === 'number' && originalPriceKES > priceKES
          ? Math.round(originalPriceKES)
          : undefined,
      imageUrl: imageUrl && isValidImageUrlOrPath(imageUrl) ? imageUrl.trim() : rest.imageUrl,
      isAvailable: isAvailable ?? true,
      isBestSeller: Boolean(isBestSeller),
      isRecommended: isRecommended ?? true,
      isSpecialOffer: Boolean(isSpecialOffer),
      prepTimeMinutes: Math.max(5, Math.round(Number(prepTimeMinutes) || 20)),
      sizes: [{ id: 'sz-std', name: 'Standard', priceDeltaKES: 0 }],
      addons: [],
      customizations: [],
    };
    if (!rest.categories.includes(chosenCategory)) {
      rest.categories.push(chosenCategory);
    }
    state.menuItems.unshift(product);
    store.save();
    res.status(201).json({ product });
  });

  app.patch('/api/admin/products/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const product = state.menuItems.find((m) => m.id === req.params.id);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const {
      restaurantId,
      name,
      description,
      category,
      priceKES,
      originalPriceKES,
      imageUrl,
      prepTimeMinutes,
      isAvailable,
      isBestSeller,
      isRecommended,
      isSpecialOffer,
    } = req.body as Partial<MenuItem>;

    if (restaurantId && state.restaurants.some((r) => r.id === restaurantId)) {
      product.restaurantId = restaurantId;
    }
    if (typeof name === 'string' && name.trim()) product.name = name.trim();
    if (typeof description === 'string' && description.trim()) product.description = description.trim();
    if (typeof category === 'string' && (category as string) !== 'all') {
      product.category = category as Exclude<FoodCategorySlug, 'all'>;
    }
    if (typeof priceKES === 'number' && priceKES >= 50) {
      product.priceKES = Math.round(priceKES);
    }
    if (typeof originalPriceKES === 'number' && originalPriceKES > 0) {
      product.originalPriceKES = Math.round(originalPriceKES);
    } else if (originalPriceKES === 0 || originalPriceKES === null) {
      product.originalPriceKES = undefined;
    }
    if (typeof imageUrl === 'string' && isValidImageUrlOrPath(imageUrl)) {
      product.imageUrl = imageUrl.trim();
    }
    if (typeof prepTimeMinutes === 'number' && prepTimeMinutes >= 5) {
      product.prepTimeMinutes = Math.round(prepTimeMinutes);
    }
    if (typeof isAvailable === 'boolean') product.isAvailable = isAvailable;
    if (typeof isBestSeller === 'boolean') product.isBestSeller = isBestSeller;
    if (typeof isRecommended === 'boolean') product.isRecommended = isRecommended;
    if (typeof isSpecialOffer === 'boolean') product.isSpecialOffer = isSpecialOffer;

    store.save();
    res.json({ product });
  });

  app.delete('/api/admin/products/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const idx = state.menuItems.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const [removed] = state.menuItems.splice(idx, 1);
    store.save();
    res.json({ deletedId: removed.id });
  });

  app.patch('/api/admin/zones/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const zone = state.zones.find((z) => z.id === req.params.id);
    if (!zone) {
      res.status(404).json({ error: 'Zone not found.' });
      return;
    }
    const { feeKES, etaMinutes } = req.body as { feeKES?: number; etaMinutes?: string };
    if (typeof feeKES === 'number' && feeKES >= 0) {
      zone.feeKES = Math.round(feeKES);
    }
    if (typeof etaMinutes === 'string' && etaMinutes.trim()) {
      zone.etaMinutes = etaMinutes.trim();
    }
    store.save();
    res.json({ zone });
  });

  app.post('/api/admin/restaurants', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const {
      name,
      cuisine,
      categories,
      estate,
      county,
      address,
      deliveryFeeKES,
      etaMinutes,
      promoLabel,
      imageUrl,
      description,
      coordinates,
    } = req.body as Partial<Restaurant>;
    if (!name?.trim() || !cuisine?.trim() || !estate?.trim()) {
      res.status(400).json({ error: 'Restaurant name, cuisine, and estate are required.' });
      return;
    }
    const matchedZone = state.zones.find(
      (z) => z.estate.toLowerCase() === estate.trim().toLowerCase(),
    );
    const id = `rest-${crypto.randomBytes(4).toString('hex')}`;
    const slug = name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const restaurant: Restaurant = {
      id,
      name: name.trim(),
      slug: slug || id,
      cuisine: cuisine.trim(),
      categories:
        Array.isArray(categories) && categories.length > 0 ? categories : ['grilled', 'african'],
      rating: 4.8,
      reviewCount: 1,
      etaMinutes: etaMinutes?.trim() || '25-35 min',
      etaSortMinutes: 30,
      deliveryFeeKES: Math.max(0, Math.round(Number(deliveryFeeKES) || 150)),
      promoLabel: promoLabel?.trim() || undefined,
      isOpen: true,
      estate: estate.trim(),
      county: county?.trim() || matchedZone?.county || 'Nairobi',
      address: address?.trim() || `${estate.trim()}, ${county?.trim() || 'Nairobi'}`,
      coordinates:
        sanitizeCoordinates(coordinates) ||
        matchedZone?.coordinates || { lat: -1.2898, lng: 36.7879 },
      imageUrl:
        imageUrl && isValidImageUrlOrPath(imageUrl)
          ? imageUrl.trim()
          : state.restaurants[0]?.imageUrl || '',
      description: description?.trim() || 'Curated Kenyan kitchen partner on Tamu.',
    };
    state.restaurants.unshift(restaurant);
    store.save();
    res.status(201).json({ restaurant });
  });

  app.patch('/api/admin/restaurants/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const rest = state.restaurants.find((r) => r.id === req.params.id);
    if (!rest) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }
    const {
      name,
      cuisine,
      estate,
      county,
      address,
      isOpen,
      deliveryFeeKES,
      etaMinutes,
      promoLabel,
      imageUrl,
      description,
      coordinates,
    } = req.body as Partial<Restaurant>;
    if (typeof name === 'string' && name.trim()) rest.name = name.trim();
    if (typeof cuisine === 'string' && cuisine.trim()) rest.cuisine = cuisine.trim();
    if (typeof estate === 'string' && estate.trim()) rest.estate = estate.trim();
    if (typeof county === 'string' && county.trim()) rest.county = county.trim();
    if (typeof address === 'string' && address.trim()) rest.address = address.trim();
    if (typeof isOpen === 'boolean') rest.isOpen = isOpen;
    if (typeof deliveryFeeKES === 'number' && deliveryFeeKES >= 0) {
      rest.deliveryFeeKES = Math.round(deliveryFeeKES);
    }
    if (typeof etaMinutes === 'string' && etaMinutes.trim()) rest.etaMinutes = etaMinutes.trim();
    if (typeof promoLabel === 'string') rest.promoLabel = promoLabel.trim() || undefined;
    if (typeof description === 'string' && description.trim()) rest.description = description.trim();
    if (typeof imageUrl === 'string' && isValidImageUrlOrPath(imageUrl)) {
      rest.imageUrl = imageUrl.trim();
    }
    const validCoords = sanitizeCoordinates(coordinates);
    if (validCoords) rest.coordinates = validCoords;
    store.save();
    res.json({ restaurant: rest });
  });

  app.patch('/api/admin/riders/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const rider = state.riders.find((r) => r.id === req.params.id);
    if (!rider) {
      res.status(404).json({ error: 'Rider not found.' });
      return;
    }
    const { isOnline, zone, plateNumber, vehicleType } = req.body as {
      isOnline?: boolean;
      zone?: string;
      plateNumber?: string;
      vehicleType?: 'Motorbike' | 'Electric Bike';
    };
    if (typeof isOnline === 'boolean') rider.isOnline = isOnline;
    if (typeof zone === 'string' && zone.trim()) rider.zone = zone.trim();
    if (typeof plateNumber === 'string' && plateNumber.trim()) rider.plateNumber = plateNumber.trim().toUpperCase();
    if (vehicleType === 'Motorbike' || vehicleType === 'Electric Bike') {
      rider.vehicleType = vehicleType;
    }
    store.save();
    res.json({ rider });
  });

  app.post('/api/admin/riders', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const { name, phone, vehicleType, plateNumber, zone } = req.body as {
      name?: string;
      phone?: string;
      vehicleType?: 'Motorbike' | 'Electric Bike';
      plateNumber?: string;
      zone?: string;
    };
    if (!name?.trim() || !plateNumber?.trim()) {
      res.status(400).json({ error: 'Courier name and plate number are required.' });
      return;
    }
    const phoneCheck = normalizeKenyanPhone(phone || '+254 712 000 111');
    const rider = {
      id: `rider-${crypto.randomBytes(3).toString('hex')}`,
      name: name.trim(),
      phone: phoneCheck.valid ? phoneCheck.formatted : '+254 712 000 111',
      vehicleType: vehicleType === 'Electric Bike' ? ('Electric Bike' as const) : ('Motorbike' as const),
      plateNumber: plateNumber.trim().toUpperCase(),
      zone: zone?.trim() || 'Kilimani · Westlands',
      isOnline: true,
      currentLocation: { lat: -1.2898, lng: 36.7879 },
      completedDeliveries: 0,
      todayEarningsKES: 0,
      totalEarningsKES: 0,
      rating: 5.0,
    };
    state.riders.push(rider);
    store.save();
    res.status(201).json({ rider });
  });

  app.post('/api/admin/orders/:id/assign-rider', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const order = state.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const rider = state.riders.find((r) => r.id === req.body.riderId);
    if (!rider) {
      res.status(404).json({ error: 'Rider not found.' });
      return;
    }
    const nowIso = new Date().toISOString();
    order.riderId = rider.id;
    order.riderName = rider.name;
    order.riderPhone = rider.phone;
    order.riderPlate = rider.plateNumber;
    order.riderCoordinates = rider.currentLocation || order.pickupCoordinates;
    if (order.status === 'order_ready' || order.status === 'order_confirmed' || order.status === 'restaurant_preparing') {
      order.status = 'rider_assigned';
      order.timeline.push({
        status: 'rider_assigned',
        label: ORDER_STAGE_META.rider_assigned.label,
        timestamp: nowIso,
        note: `Assigned ${rider.name} (${rider.plateNumber}) by Admin`,
      });
    }
    order.updatedAt = nowIso;
    store.save();
    broadcastOrderUpdate(order);
    res.json({ order });
  });

  app.post('/api/admin/promos', requireAuth, requireRole('admin'), (req, res) => {
    const { code, description, type, value, minOrderKES } = req.body as {
      code?: string;
      description?: string;
      type?: 'percent' | 'fixed' | 'free_delivery';
      value?: number;
      minOrderKES?: number;
    };
    if (!code?.trim() || !description?.trim()) {
      res.status(400).json({ error: 'Promo code and description are required.' });
      return;
    }
    const state = store.getState();
    const upper = code.trim().toUpperCase();
    if (state.promos.some((p) => p.code === upper)) {
      res.status(409).json({ error: 'Promo code already exists.' });
      return;
    }
    const promo = {
      code: upper,
      description: description.trim(),
      type: type || 'percent',
      value: Math.max(0, Math.round(value || 10)),
      minOrderKES: Math.max(0, Math.round(minOrderKES || 500)),
      active: true,
    };
    state.promos.unshift(promo);
    store.save();
    res.status(201).json({ promo });
  });

  app.patch('/api/admin/promos/:code', requireAuth, requireRole('admin'), (req, res) => {
    const promo = store.getState().promos.find((p) => p.code === req.params.code);
    if (!promo) {
      res.status(404).json({ error: 'Promo not found.' });
      return;
    }
    if (typeof req.body.active === 'boolean') {
      promo.active = req.body.active;
    }
    store.save();
    res.json({ promo });
  });

  app.post('/api/admin/orders/:id/status', requireAuth, requireRole('admin'), (req, res) => {
    const { nextStatus } = req.body as { nextStatus?: OrderStatus };
    const state = store.getState();
    const order = state.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!nextStatus || !canTransitionOrderStatus(order.status, nextStatus, 'admin')) {
      res.status(400).json({ error: 'Cannot transition order to selected status.' });
      return;
    }
    const nowIso = new Date().toISOString();
    order.status = nextStatus;
    order.updatedAt = nowIso;
    if (nextStatus === 'rider_assigned' || nextStatus === 'out_for_delivery') {
      if (!order.riderId) {
        const rider = state.riders.find((r) => r.isOnline) || state.riders[0];
        order.riderId = rider.id;
        order.riderName = rider.name;
        order.riderPhone = rider.phone;
        order.riderPlate = rider.plateNumber;
        order.riderCoordinates = rider.currentLocation || order.pickupCoordinates;
      }
    }
    if (nextStatus === 'delivered') {
      order.estimatedArrivalText = 'Delivered';
      order.riderCoordinates = order.dropoffCoordinates || order.riderCoordinates;
    }
    order.timeline.push({
      status: nextStatus,
      label: ORDER_STAGE_META[nextStatus].label,
      timestamp: nowIso,
      note: 'Updated by Operations Admin',
    });
    store.save();
    broadcastOrderUpdate(order);
    res.json({ order });
  });

  // --- Vite Dev / Production Static Mounting ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Tamu server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
