import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  calculateOrderTotals,
  evaluateCoupon,
  isValidEgyptianPhone,
  normalizeEgyptianPhone,
} from './src/shared/commerce';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
};

const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
  firebaseConfig.projectId,
)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) return (val.arrayValue?.values || []).map(decodeFirestoreValue);
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue?.fields || {})) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

async function fetchPublicDoc(
  collectionPath: string,
  docId: string,
): Promise<Record<string, unknown> | null> {
  if (!/^[a-zA-Z0-9_\-]+$/.test(docId)) return null;
  const url = `${FIRESTORE_REST_BASE}/${collectionPath}/${encodeURIComponent(docId)}?key=${encodeURIComponent(
    firebaseConfig.apiKey,
  )}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Firestore read failed (${res.status}) for ${collectionPath}/${docId}`);
  }
  const json = (await res.json()) as { fields?: Record<string, FirestoreValue> };
  if (!json.fields) return null;
  const decoded: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(json.fields)) {
    decoded[k] = decodeFirestoreValue(v);
  }
  return decoded;
}

const OrderValidationSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  customerPhone: z.string().trim().min(8).max(32),
  customerEmail: z.string().trim().email().max(200).optional().or(z.literal('')),
  governorateId: z.string().regex(/^[a-zA-Z0-9_\-]+$/).max(64),
  city: z.string().trim().max(100),
  address: z.string().trim().min(5).max(400),
  couponCode: z.string().trim().max(40).optional().or(z.literal('')),
  items: z
    .array(
      z.object({
        productId: z.string().regex(/^[a-zA-Z0-9_\-]+$/).max(128),
        size: z.string().trim().max(32),
        color: z.string().trim().max(40),
        quantity: z.number().int().min(1).max(50),
      }),
    )
    .min(1)
    .max(40),
});

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Allowlist-only CORS for separate storefront/admin domains (strict URL origins, never '*')
  const allowedOrigins = new Set<string>();
  for (const part of (process.env.ALLOWED_ORIGINS || '').split(',')) {
    const trimmed = part.trim();
    if (!trimmed || trimmed.includes('*')) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  }
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    let normalizedOrigin = '';
    if (origin) {
      try {
        normalizedOrigin = new URL(origin).origin;
      } catch {
        normalizedOrigin = '';
      }
    }
    const isAllowed = Boolean(normalizedOrigin && allowedOrigins.has(normalizedOrigin));
    if (isAllowed) {
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    }
    if (req.method === 'OPTIONS') {
      res.status(isAllowed ? 204 : 403).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'pink-store-eg' });
  });

  // Serve compressed product/banner/category images stored directly in Firestore productMedia
  app.get('/api/media/:id', async (req, res) => {
    const mediaId = String(req.params.id || '');
    if (!/^[a-zA-Z0-9_\-]{6,128}$/.test(mediaId)) {
      res.status(400).send('Invalid media ID');
      return;
    }
    try {
      const mediaDoc = await fetchPublicDoc('productMedia', mediaId);
      if (!mediaDoc) {
        res.status(404).send('Image not found');
        return;
      }
      const contentType = String(mediaDoc.contentType || '');
      const dataBase64 = String(mediaDoc.dataBase64 || '');
      if (
        !['image/webp', 'image/jpeg', 'image/png'].includes(contentType) ||
        !dataBase64
      ) {
        res.status(500).send('Corrupt media record');
        return;
      }
      const buffer = Buffer.from(dataBase64, 'base64');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Length', String(buffer.byteLength));
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.status(200).send(buffer);
    } catch (err) {
      console.error('Media proxy error:', err);
      res.status(503).send('Unable to load image right now');
    }
  });

  // Optional server-side owner email lock (configured via INITIAL_OWNER_EMAIL env var)
  app.get('/api/setup/config', (_req, res) => {
    const configured = (process.env.INITIAL_OWNER_EMAIL || '').trim();
    res.json({ hasConfiguredOwnerEmail: configured.length > 0 });
  });

  app.post('/api/setup/verify-owner-email', (req, res) => {
    const emailSchema = z.object({ email: z.string().trim().email().max(200) });
    const parsed = emailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ allowed: false, error: 'Please enter a valid email address.' });
      return;
    }
    const configured = (process.env.INITIAL_OWNER_EMAIL || '').trim().toLowerCase();
    if (!configured) {
      res.json({ allowed: true, lockedByEnv: false });
      return;
    }
    if (parsed.data.email.toLowerCase() !== configured) {
      res.status(403).json({
        allowed: false,
        lockedByEnv: true,
        error: 'This email does not match the INITIAL_OWNER_EMAIL configured on the server.',
      });
      return;
    }
    res.json({ allowed: true, lockedByEnv: true });
  });

  app.post('/api/orders/validate', async (req, res) => {
    const parsed = OrderValidationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        valid: false,
        error: 'Invalid order details.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const input = parsed.data;
    if (!isValidEgyptianPhone(input.customerPhone)) {
      res.status(400).json({
        valid: false,
        error: 'Please enter a valid Egyptian mobile number (010, 011, 012, or 015).',
      });
      return;
    }

    try {
      const [settingsDoc, shippingDoc] = await Promise.all([
        fetchPublicDoc('storeSettings', 'general'),
        fetchPublicDoc('shippingSettings', input.governorateId),
      ]);

      const freeShippingThreshold =
        typeof settingsDoc?.freeShippingThreshold === 'number'
          ? settingsDoc.freeShippingThreshold
          : 0;
      const defaultShippingFee =
        typeof settingsDoc?.defaultShippingFee === 'number'
          ? settingsDoc.defaultShippingFee
          : 0;

      if (shippingDoc && shippingDoc.active === false) {
        res.status(400).json({
          valid: false,
          error: 'Delivery is currently unavailable for the selected governorate.',
        });
        return;
      }

      const shippingFee =
        typeof shippingDoc?.fee === 'number' ? shippingDoc.fee : defaultShippingFee;

      const verifiedItems: Array<{
        productId: string;
        productNameEn: string;
        productNameAr: string;
        imageUrl: string;
        size: string;
        color: string;
        sku: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }> = [];

      // Fetch authoritative product & inventory docs per unique product
      const uniqueProductIds = Array.from(new Set(input.items.map((i) => i.productId)));
      const productMap = new Map<string, Record<string, unknown> | null>();
      const inventoryMap = new Map<string, Record<string, unknown> | null>();

      await Promise.all(
        uniqueProductIds.map(async (pid) => {
          const [prod, inv] = await Promise.all([
            fetchPublicDoc('products', pid),
            fetchPublicDoc('inventory', pid),
          ]);
          productMap.set(pid, prod);
          inventoryMap.set(pid, inv);
        }),
      );

      for (const reqItem of input.items) {
        const prod = productMap.get(reqItem.productId);
        if (!prod || prod.active !== true) {
          res.status(400).json({
            valid: false,
            error: `One of the selected items is no longer available.`,
            productId: reqItem.productId,
          });
          return;
        }
        const unitPrice = typeof prod.price === 'number' ? prod.price : 0;
        const totalStock = typeof prod.totalStock === 'number' ? prod.totalStock : 0;

        const inv = inventoryMap.get(reqItem.productId);
        const variants = Array.isArray(inv?.variants)
          ? (inv.variants as Array<Record<string, unknown>>)
          : [];
        const matchedVariant = variants.find(
          (v) =>
            String(v.size || '').toLowerCase() === reqItem.size.toLowerCase() &&
            String(v.color || '').toLowerCase() === reqItem.color.toLowerCase(),
        );
        const availableStock = matchedVariant
          ? Number(matchedVariant.stock ?? 0)
          : totalStock;

        if (availableStock < reqItem.quantity) {
          res.status(400).json({
            valid: false,
            error: `Insufficient stock for ${String(prod.nameEn || 'selected item')} (${availableStock} available).`,
            productId: reqItem.productId,
          });
          return;
        }

        const images = Array.isArray(prod.images) ? prod.images : [];
        verifiedItems.push({
          productId: reqItem.productId,
          productNameEn: String(prod.nameEn || ''),
          productNameAr: String(prod.nameAr || ''),
          imageUrl: String(images[0] || ''),
          size: reqItem.size,
          color: reqItem.color,
          sku: String(matchedVariant?.sku || prod.sku || ''),
          unitPrice,
          quantity: reqItem.quantity,
          lineTotal: Math.round(unitPrice * reqItem.quantity * 100) / 100,
        });
      }

      const rawSubtotal = verifiedItems.reduce((sum, item) => sum + item.lineTotal, 0);
      let couponDiscount = 0;
      let appliedCouponCode = '';

      if (input.couponCode && input.couponCode.trim()) {
        const cleanCode = input.couponCode.trim().toUpperCase();
        const couponDoc = await fetchPublicDoc('coupons', cleanCode);
        const evaluation = evaluateCoupon(
          couponDoc
            ? {
                active: Boolean(couponDoc.active),
                type: couponDoc.type === 'percentage' ? 'percentage' : 'fixed',
                value: Number(couponDoc.value ?? 0),
                minOrderAmount: Number(couponDoc.minOrderAmount ?? 0),
                maxDiscount:
                  typeof couponDoc.maxDiscount === 'number'
                    ? couponDoc.maxDiscount
                    : undefined,
                usageLimit: Number(couponDoc.usageLimit ?? 0),
                usedCount: Number(couponDoc.usedCount ?? 0),
                expiresAt:
                  typeof couponDoc.expiresAt === 'string'
                    ? couponDoc.expiresAt
                    : undefined,
              }
            : null,
          rawSubtotal,
        );
        if (!evaluation.valid) {
          res.status(400).json({
            valid: false,
            error: `Coupon "${cleanCode}" cannot be applied (${evaluation.reason}).`,
          });
          return;
        }
        couponDiscount = evaluation.discount;
        appliedCouponCode = cleanCode;
      }

      const totals = calculateOrderTotals({
        items: verifiedItems,
        shippingFee,
        freeShippingThreshold,
        couponDiscount,
      });

      res.json({
        valid: true,
        normalizedPhone: normalizeEgyptianPhone(input.customerPhone),
        items: verifiedItems,
        couponCode: appliedCouponCode || undefined,
        ...totals,
      });
    } catch (error) {
      console.error('Order validation error:', error);
      res.status(503).json({
        valid: false,
        error: 'Unable to validate order against live inventory right now. Please try again.',
      });
    }
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.use(async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const isAdminRoute = req.path === '/admin' || req.path.startsWith('/admin/') || req.path === '/admin.html';
        const htmlFile = isAdminRoute ? 'admin.html' : 'index.html';
        const templatePath = path.resolve(__dirname, htmlFile);
        const template = fs.readFileSync(templatePath, 'utf-8');
        const html = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const hasUnifiedBundle = fs.existsSync(path.join(distDir, 'index.html'));
    if (hasUnifiedBundle) {
      app.use(express.static(distDir, { index: false }));

      app.get('/admin', (_req, res) => {
        res.sendFile(path.join(distDir, 'admin.html'));
      });
      app.get(/^\/admin\/.*$/, (_req, res) => {
        res.sendFile(path.join(distDir, 'admin.html'));
      });
      app.get(/^\/(?!api\/).*$/, (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    } else {
      // Standalone API-only Cloud Run deployment (frontend apps served separately on Firebase Hosting)
      app.get('/', (_req, res) => {
        res.json({ status: 'ok', service: 'pink-store-eg-api' });
      });
      app.use((req, res) => {
        if (!req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'Not found' });
          return;
        }
        res.status(404).json({ error: 'API endpoint not found' });
      });
    }
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Pink Store EG server listening on http://localhost:${port}`);
    console.log(`  Storefront: http://localhost:${port}/`);
    console.log(`  Admin App : http://localhost:${port}/admin`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
