import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express, { type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  calculateCartTotals,
  canTransitionOrderStatus,
  normalizeKenyanPhone,
  ORDER_STAGE_META,
} from './src/shared/domain.ts';
import type { CartItem, Order, OrderStatus, PaymentMethod } from './src/shared/types.ts';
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

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(optionalAuth);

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
    const { email, password } = req.body as { email?: string; password?: string };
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

  app.post('/api/auth/portal-session', (req, res) => {
    const { role, restaurantId, riderId } = req.body as {
      role?: string;
      restaurantId?: string;
      riderId?: string;
    };
    const state = store.getState();

    if (role === 'restaurant') {
      const rest =
        state.restaurants.find((r) => r.id === restaurantId) || state.restaurants[0];
      const authUser = {
        id: `partner-${rest.id}`,
        name: `${rest.name} Kitchen`,
        email: `kitchen@${rest.slug}.co.ke`,
        phone: '+254 700 220 110',
        role: 'restaurant' as const,
        restaurantId: rest.id,
      };
      res.json({ user: authUser, token: signSessionToken(authUser) });
      return;
    }

    if (role === 'rider') {
      const rider = state.riders.find((r) => r.id === riderId) || state.riders[0];
      const authUser = {
        id: rider.id,
        name: rider.name,
        email: `${rider.id}@riders.tamu.co.ke`,
        phone: rider.phone,
        role: 'rider' as const,
        riderId: rider.id,
      };
      res.json({ user: authUser, token: signSessionToken(authUser) });
      return;
    }

    if (role === 'customer') {
      const cust = state.customers[0];
      const authUser = {
        id: cust.id,
        name: cust.name,
        email: cust.email,
        phone: cust.phone,
        role: 'customer' as const,
      };
      res.json({ user: authUser, token: signSessionToken(authUser) });
      return;
    }

    res.status(403).json({ error: 'Role requires dedicated authentication.' });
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
        },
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
      const { priceKES, isAvailable } = req.body as {
        priceKES?: number;
        isAvailable?: boolean;
      };
      if (typeof priceKES === 'number' && priceKES >= 50) {
        item.priceKES = Math.round(priceKES);
      }
      if (typeof isAvailable === 'boolean') {
        item.isAvailable = isAvailable;
      }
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
      const { restaurantId, name, description, category, priceKES } = req.body as {
        restaurantId?: string;
        name?: string;
        description?: string;
        category?: string;
        priceKES?: number;
      };
      const targetRestId =
        req.authUser?.role === 'restaurant' ? req.authUser.restaurantId : restaurantId;
      const rest = state.restaurants.find((r) => r.id === targetRestId);
      if (!rest) {
        res.status(400).json({ error: 'Valid restaurant is required.' });
        return;
      }
      if (!name?.trim() || !priceKES || priceKES < 50) {
        res.status(400).json({ error: 'Dish name and valid KES price are required.' });
        return;
      }
      const newItem = {
        id: `item-${crypto.randomBytes(4).toString('hex')}`,
        restaurantId: rest.id,
        name: name.trim(),
        description: description?.trim() || 'Freshly prepared chef signature dish.',
        category: (category || rest.categories[0] || 'grilled') as any,
        priceKES: Math.round(priceKES),
        imageUrl: rest.imageUrl,
        isAvailable: true,
        isRecommended: true,
        prepTimeMinutes: 20,
        sizes: [{ id: 'sz-std', name: 'Standard', priceDeltaKES: 0 }],
        addons: [],
        customizations: [],
      };
      state.menuItems.unshift(newItem);
      store.save();
      res.status(201).json({ menuItem: newItem });
    },
  );

  // --- Rider Portal Routes ---
  app.get('/api/rider/dashboard', requireAuth, requireRole('rider', 'admin'), (req: AuthedRequest, res) => {
    const state = store.getState();
    const riderId =
      (req.query.riderId as string) || req.authUser?.riderId || state.riders[0].id;
    const rider = state.riders.find((r) => r.id === riderId) || state.riders[0];
    const assignedOrders = state.orders.filter(
      (o) =>
        o.riderId === rider.id ||
        (o.status === 'order_ready' && !o.riderId),
    );
    res.json({ rider, orders: assignedOrders });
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
      if (nextStatus === 'delivered') {
        order.estimatedArrivalText = 'Delivered';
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
      categories: state.categories,
      customers: state.customers,
      riders: state.riders,
      promos: state.promos,
      zones: state.zones,
    });
  });

  app.patch('/api/admin/zones/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const zone = state.zones.find((z) => z.id === req.params.id);
    if (!zone) {
      res.status(404).json({ error: 'Zone not found.' });
      return;
    }
    const { feeKES } = req.body as { feeKES?: number };
    if (typeof feeKES === 'number' && feeKES >= 0) {
      zone.feeKES = Math.round(feeKES);
    }
    store.save();
    res.json({ zone });
  });

  app.patch('/api/admin/restaurants/:id', requireAuth, requireRole('admin'), (req, res) => {
    const state = store.getState();
    const rest = state.restaurants.find((r) => r.id === req.params.id);
    if (!rest) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }
    const { isOpen, deliveryFeeKES } = req.body as {
      isOpen?: boolean;
      deliveryFeeKES?: number;
    };
    if (typeof isOpen === 'boolean') rest.isOpen = isOpen;
    if (typeof deliveryFeeKES === 'number' && deliveryFeeKES >= 0) {
      rest.deliveryFeeKES = Math.round(deliveryFeeKES);
    }
    store.save();
    res.json({ restaurant: rest });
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
        const rider = state.riders[0];
        order.riderId = rider.id;
        order.riderName = rider.name;
        order.riderPhone = rider.phone;
        order.riderPlate = rider.plateNumber;
      }
    }
    if (nextStatus === 'delivered') {
      order.estimatedArrivalText = 'Delivered';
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
