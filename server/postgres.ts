import pg from 'pg';
import type { StoreState } from './store.ts';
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
import type { StoredUserAccount } from './store.ts';

const { Pool } = pg;

let pool: pg.Pool | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function getConnectionConfig(): pg.PoolConfig | null {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const useSsl =
      databaseUrl.includes('sslmode=require') ||
      process.env.PGSSLMODE === 'require';
    return {
      connectionString: databaseUrl,
      ssl: useSsl ? { rejectUnauthorized: false } : false,
      max: 5,
      idleTimeoutMillis: 30_000,
    };
  }

  const host = process.env.PGHOST?.trim();
  const user = process.env.PGUSER?.trim();
  const database = process.env.PGDATABASE?.trim();
  if (host && user && database) {
    return {
      host,
      port: Number(process.env.PGPORT || 5432),
      user,
      password: process.env.PGPASSWORD,
      database,
      ssl: process.env.PGSSLMODE === 'require' ? { rejectUnauthorized: false } : false,
      max: 5,
      idleTimeoutMillis: 30_000,
    };
  }

  return null;
}

export function isPostgresConfigured(): boolean {
  return getConnectionConfig() !== null;
}

function getPool(): pg.Pool | null {
  if (pool) return pool;
  const config = getConnectionConfig();
  if (!config) return null;
  pool = new Pool(config);
  pool.on('error', (err) => {
    console.error('PostgreSQL pool error:', err.message);
  });
  return pool;
}

async function ensureSchema(client: pg.PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS tamu_settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tamu_accounts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      restaurant_id TEXT,
      rider_id TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tamu_zones (
      id TEXT PRIMARY KEY,
      county TEXT NOT NULL,
      town TEXT NOT NULL,
      estate TEXT NOT NULL,
      fee_kes INTEGER NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tamu_restaurants (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      cuisine TEXT NOT NULL,
      estate TEXT NOT NULL,
      county TEXT NOT NULL,
      is_open BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tamu_menu_items (
      id TEXT PRIMARY KEY,
      restaurant_id TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price_kes INTEGER NOT NULL,
      is_available BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tamu_riders (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      plate_number TEXT NOT NULL,
      is_online BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS tamu_promos (
      code TEXT PRIMARY KEY,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tamu_customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      data JSONB NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tamu_orders (
      id TEXT PRIMARY KEY,
      order_number TEXT UNIQUE NOT NULL,
      customer_id TEXT NOT NULL,
      restaurant_id TEXT NOT NULL,
      rider_id TEXT,
      status TEXT NOT NULL,
      total_kes INTEGER NOT NULL,
      data JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

async function writeSnapshotInTx(client: pg.PoolClient, state: StoreState): Promise<void> {
  await client.query(
    `INSERT INTO tamu_settings (key, value, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    ['admin_passcode_hash', state.adminPasscodeHash],
  );
  await client.query(
    `INSERT INTO tamu_settings (key, value, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    ['categories_json', JSON.stringify(state.categories)],
  );

  // Sync each relational table cleanly using parameterized queries
  const accountIds = state.accounts.map((a) => a.id);
  await client.query(`DELETE FROM tamu_accounts WHERE NOT (id = ANY($1::text[]))`, [accountIds]);
  for (const a of state.accounts) {
    await client.query(
      `INSERT INTO tamu_accounts (id, name, email, phone, password_hash, role, restaurant_id, rider_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         email = EXCLUDED.email,
         phone = EXCLUDED.phone,
         password_hash = EXCLUDED.password_hash,
         role = EXCLUDED.role,
         restaurant_id = EXCLUDED.restaurant_id,
         rider_id = EXCLUDED.rider_id`,
      [a.id, a.name, a.email, a.phone, a.passwordHash, a.role, a.restaurantId || null, a.riderId || null],
    );
  }

  const zoneIds = state.zones.map((z) => z.id);
  await client.query(`DELETE FROM tamu_zones WHERE NOT (id = ANY($1::text[]))`, [zoneIds]);
  for (const z of state.zones) {
    await client.query(
      `INSERT INTO tamu_zones (id, county, town, estate, fee_kes, data)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)
       ON CONFLICT (id) DO UPDATE SET
         county = EXCLUDED.county,
         town = EXCLUDED.town,
         estate = EXCLUDED.estate,
         fee_kes = EXCLUDED.fee_kes,
         data = EXCLUDED.data`,
      [z.id, z.county, z.town, z.estate, z.feeKES, JSON.stringify(z)],
    );
  }

  const restIds = state.restaurants.map((r) => r.id);
  await client.query(`DELETE FROM tamu_restaurants WHERE NOT (id = ANY($1::text[]))`, [restIds]);
  for (const r of state.restaurants) {
    await client.query(
      `INSERT INTO tamu_restaurants (id, name, slug, cuisine, estate, county, is_open, data, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         slug = EXCLUDED.slug,
         cuisine = EXCLUDED.cuisine,
         estate = EXCLUDED.estate,
         county = EXCLUDED.county,
         is_open = EXCLUDED.is_open,
         data = EXCLUDED.data,
         updated_at = NOW()`,
      [r.id, r.name, r.slug, r.cuisine, r.estate, r.county, r.isOpen, JSON.stringify(r)],
    );
  }

  const itemIds = state.menuItems.map((m) => m.id);
  await client.query(`DELETE FROM tamu_menu_items WHERE NOT (id = ANY($1::text[]))`, [itemIds]);
  for (const m of state.menuItems) {
    await client.query(
      `INSERT INTO tamu_menu_items (id, restaurant_id, name, category, price_kes, is_available, data, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET
         restaurant_id = EXCLUDED.restaurant_id,
         name = EXCLUDED.name,
         category = EXCLUDED.category,
         price_kes = EXCLUDED.price_kes,
         is_available = EXCLUDED.is_available,
         data = EXCLUDED.data,
         updated_at = NOW()`,
      [m.id, m.restaurantId, m.name, m.category, m.priceKES, m.isAvailable, JSON.stringify(m)],
    );
  }

  const riderIds = state.riders.map((r) => r.id);
  await client.query(`DELETE FROM tamu_riders WHERE NOT (id = ANY($1::text[]))`, [riderIds]);
  for (const r of state.riders) {
    await client.query(
      `INSERT INTO tamu_riders (id, name, phone, plate_number, is_online, data, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         phone = EXCLUDED.phone,
         plate_number = EXCLUDED.plate_number,
         is_online = EXCLUDED.is_online,
         data = EXCLUDED.data,
         updated_at = NOW()`,
      [r.id, r.name, r.phone, r.plateNumber, r.isOnline, JSON.stringify(r)],
    );
  }

  const promoCodes = state.promos.map((p) => p.code);
  await client.query(`DELETE FROM tamu_promos WHERE NOT (code = ANY($1::text[]))`, [promoCodes]);
  for (const p of state.promos) {
    await client.query(
      `INSERT INTO tamu_promos (code, active, data)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (code) DO UPDATE SET active = EXCLUDED.active, data = EXCLUDED.data`,
      [p.code, p.active, JSON.stringify(p)],
    );
  }

  const customerIds = state.customers.map((c) => c.id);
  await client.query(`DELETE FROM tamu_customers WHERE NOT (id = ANY($1::text[]))`, [customerIds]);
  for (const c of state.customers) {
    await client.query(
      `INSERT INTO tamu_customers (id, name, email, phone, data)
       VALUES ($1, $2, $3, $4, $5::jsonb)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         email = EXCLUDED.email,
         phone = EXCLUDED.phone,
         data = EXCLUDED.data`,
      [c.id, c.name, c.email, c.phone, JSON.stringify(c)],
    );
  }

  const orderIds = state.orders.map((o) => o.id);
  await client.query(`DELETE FROM tamu_orders WHERE NOT (id = ANY($1::text[]))`, [orderIds]);
  for (const o of state.orders) {
    await client.query(
      `INSERT INTO tamu_orders (id, order_number, customer_id, restaurant_id, rider_id, status, total_kes, data, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET
         order_number = EXCLUDED.order_number,
         customer_id = EXCLUDED.customer_id,
         restaurant_id = EXCLUDED.restaurant_id,
         rider_id = EXCLUDED.rider_id,
         status = EXCLUDED.status,
         total_kes = EXCLUDED.total_kes,
         data = EXCLUDED.data,
         updated_at = NOW()`,
      [o.id, o.orderNumber, o.customerId, o.restaurantId, o.riderId || null, o.status, o.totalKES, JSON.stringify(o)],
    );
  }
}

export async function initAndLoadPostgres(seedState: StoreState): Promise<StoreState | null> {
  const pgPool = getPool();
  if (!pgPool) return null;

  const client = await pgPool.connect();
  try {
    await ensureSchema(client);

    const restCountRes = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM tamu_restaurants`,
    );
    const hasExistingData = Number(restCountRes.rows[0]?.count || '0') > 0;

    if (!hasExistingData) {
      await client.query('BEGIN');
      await writeSnapshotInTx(client, seedState);
      await client.query('COMMIT');
      return seedState;
    }

    const [
      settingsRes,
      accountsRes,
      zonesRes,
      restaurantsRes,
      menuRes,
      ridersRes,
      promosRes,
      customersRes,
      ordersRes,
    ] = await Promise.all([
      client.query<{ key: string; value: string | null }>(`SELECT key, value FROM tamu_settings`),
      client.query<{
        id: string;
        name: string;
        email: string;
        phone: string;
        password_hash: string;
        role: StoredUserAccount['role'];
        restaurant_id: string | null;
        rider_id: string | null;
      }>(`SELECT id, name, email, phone, password_hash, role, restaurant_id, rider_id FROM tamu_accounts`),
      client.query<{ data: DeliveryZone }>(`SELECT data FROM tamu_zones`),
      client.query<{ data: Restaurant }>(`SELECT data FROM tamu_restaurants`),
      client.query<{ data: MenuItem }>(`SELECT data FROM tamu_menu_items`),
      client.query<{ data: RiderProfile }>(`SELECT data FROM tamu_riders`),
      client.query<{ data: PromoCode }>(`SELECT data FROM tamu_promos`),
      client.query<{ data: CustomerRecord }>(`SELECT data FROM tamu_customers`),
      client.query<{ data: Order }>(`SELECT data FROM tamu_orders ORDER BY created_at DESC`),
    ]);

    const settingsMap = new Map(settingsRes.rows.map((r) => [r.key, r.value]));
    let categories: FoodCategory[] = seedState.categories;
    const rawCats = settingsMap.get('categories_json');
    if (rawCats) {
      try {
        categories = JSON.parse(rawCats) as FoodCategory[];
      } catch {
        categories = seedState.categories;
      }
    }

    return {
      categories,
      zones: zonesRes.rows.map((r) => r.data),
      restaurants: restaurantsRes.rows.map((r) => r.data),
      menuItems: menuRes.rows.map((r) => r.data),
      promos: promosRes.rows.map((r) => r.data),
      riders: ridersRes.rows.map((r) => r.data),
      customers: customersRes.rows.map((r) => r.data),
      orders: ordersRes.rows.map((r) => r.data),
      accounts: accountsRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        passwordHash: r.password_hash,
        role: r.role,
        restaurantId: r.restaurant_id || undefined,
        riderId: r.rider_id || undefined,
      })),
      adminPasscodeHash: settingsMap.get('admin_passcode_hash') || null,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error('PostgreSQL initialization error (falling back to local store):', err);
    return null;
  } finally {
    client.release();
  }
}

export function queuePostgresSync(state: StoreState): void {
  const pgPool = getPool();
  if (!pgPool) return;
  const snapshot = JSON.parse(JSON.stringify(state)) as StoreState;
  writeQueue = writeQueue
    .then(async () => {
      const client = await pgPool.connect();
      try {
        await client.query('BEGIN');
        await writeSnapshotInTx(client, snapshot);
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        console.error('PostgreSQL sync error:', err);
      } finally {
        client.release();
      }
    })
    .catch(() => undefined);
}
