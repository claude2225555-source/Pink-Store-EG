import { z } from 'zod';
import firebaseConfig from '../../../firebase-applet-config.json';
import {
  calculateOrderTotals,
  evaluateCoupon,
  isValidEgyptianPhone,
  normalizeEgyptianPhone,
} from '../../../src/shared/commerce';

interface PagesContext {
  request: Request;
}

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
  firebaseConfig.projectId,
)}/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/documents`;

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

export async function onRequestPost(context: PagesContext): Promise<Response> {
  let body: unknown;
  try {
    body = await context.request.json();
  } catch {
    return Response.json({ valid: false, error: 'Invalid JSON payload.' }, { status: 400 });
  }

  const parsed = OrderValidationSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        valid: false,
        error: 'Invalid order details.',
        details: parsed.error.flatten(),
      },
      { status: 400 },
    );
  }

  const input = parsed.data;
  if (!isValidEgyptianPhone(input.customerPhone)) {
    return Response.json(
      {
        valid: false,
        error: 'Please enter a valid Egyptian mobile number (010, 011, 012, or 015).',
      },
      { status: 400 },
    );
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
      return Response.json(
        {
          valid: false,
          error: 'Delivery is currently unavailable for the selected governorate.',
        },
        { status: 400 },
      );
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
        return Response.json(
          {
            valid: false,
            error: 'One of the selected items is no longer available.',
            productId: reqItem.productId,
          },
          { status: 400 },
        );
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
        return Response.json(
          {
            valid: false,
            error: `Insufficient stock for ${String(prod.nameEn || 'selected item')} (${availableStock} available).`,
            productId: reqItem.productId,
          },
          { status: 400 },
        );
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
                typeof couponDoc.expiresAt === 'string' ? couponDoc.expiresAt : undefined,
            }
          : null,
        rawSubtotal,
      );
      if (!evaluation.valid) {
        return Response.json(
          {
            valid: false,
            error: `Coupon "${cleanCode}" cannot be applied (${evaluation.reason}).`,
          },
          { status: 400 },
        );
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

    return Response.json({
      valid: true,
      normalizedPhone: normalizeEgyptianPhone(input.customerPhone),
      items: verifiedItems,
      couponCode: appliedCouponCode || undefined,
      ...totals,
    });
  } catch (error) {
    console.error('Order validation error:', error);
    return Response.json(
      {
        valid: false,
        error: 'Unable to validate order against live inventory right now. Please try again.',
      },
      { status: 503 },
    );
  }
}
