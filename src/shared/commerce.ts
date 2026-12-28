import type { Coupon, OrderStatus, InventoryVariant, Language } from './types';

/**
 * Pure commerce helpers shared across storefront, admin, and backend validation.
 * Decoupled from React and Firebase so every rule is fast and unit-testable.
 */

export function normalizeEgyptianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0020') && digits.length === 14) {
    return '0' + digits.slice(4);
  }
  if (digits.startsWith('20') && digits.length === 12) {
    return '0' + digits.slice(2);
  }
  return digits;
}

export function isValidEgyptianPhone(raw: string): boolean {
  const normalized = normalizeEgyptianPhone(raw);
  return /^01[0125]\d{8}$/.test(normalized);
}

export function formatEGP(amount: number, lang: Language = 'en'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-EG', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return lang === 'ar' ? `${formatted} ج.م` : `EGP ${formatted}`;
}

export function slugify(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `item-${Date.now()}`;
}

export function makeVariantKey(size: string, color: string): string {
  const cleanSize = size.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const cleanColor = color.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return `${cleanSize || 'std'}__${cleanColor || 'default'}`;
}

export function computeTotalStock(variants: Pick<InventoryVariant, 'stock'>[]): number {
  return variants.reduce((sum, v) => {
    const qty = Number.isFinite(v.stock) ? Math.max(0, Math.floor(v.stock)) : 0;
    return sum + qty;
  }, 0);
}

export interface CouponEvaluation {
  valid: boolean;
  discount: number;
  reason?: 'inactive' | 'expired' | 'limit_reached' | 'min_order' | 'invalid';
}

export function evaluateCoupon(
  coupon: Pick<Coupon, 'active' | 'type' | 'value' | 'minOrderAmount' | 'maxDiscount' | 'usageLimit' | 'usedCount' | 'expiresAt'> | null,
  subtotal: number,
  nowMs: number = Date.now(),
): CouponEvaluation {
  if (!coupon) {
    return { valid: false, discount: 0, reason: 'invalid' };
  }
  if (!coupon.active) {
    return { valid: false, discount: 0, reason: 'inactive' };
  }
  if (coupon.expiresAt) {
    const exp = Date.parse(coupon.expiresAt);
    if (Number.isFinite(exp) && exp < nowMs) {
      return { valid: false, discount: 0, reason: 'expired' };
    }
  }
  if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
    return { valid: false, discount: 0, reason: 'limit_reached' };
  }
  if (subtotal < coupon.minOrderAmount) {
    return { valid: false, discount: 0, reason: 'min_order' };
  }

  let discount = 0;
  if (coupon.type === 'percentage') {
    const pct = Math.max(0, Math.min(100, coupon.value));
    discount = (subtotal * pct) / 100;
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      discount = Math.min(discount, coupon.maxDiscount);
    }
  } else {
    discount = Math.max(0, coupon.value);
  }
  discount = Math.min(roundCurrency(discount), roundCurrency(subtotal));
  return { valid: true, discount };
}

export function roundCurrency(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export interface OrderPricingInput {
  items: { unitPrice: number; quantity: number }[];
  shippingFee: number;
  freeShippingThreshold: number;
  couponDiscount: number;
}

export interface OrderPricingResult {
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  itemCount: number;
  qualifiesForFreeShipping: boolean;
}

export function calculateOrderTotals(input: OrderPricingInput): OrderPricingResult {
  let subtotal = 0;
  let itemCount = 0;
  for (const item of input.items) {
    const qty = Math.max(0, Math.floor(item.quantity));
    const price = Math.max(0, item.unitPrice);
    subtotal += price * qty;
    itemCount += qty;
  }
  subtotal = roundCurrency(subtotal);
  const discount = roundCurrency(Math.max(0, Math.min(subtotal, input.couponDiscount)));
  const discountedSubtotal = roundCurrency(subtotal - discount);
  const qualifiesForFreeShipping =
    input.freeShippingThreshold > 0 && discountedSubtotal >= input.freeShippingThreshold;
  const shippingFee = qualifiesForFreeShipping ? 0 : roundCurrency(Math.max(0, input.shippingFee));
  const total = roundCurrency(discountedSubtotal + shippingFee);

  return {
    subtotal,
    discount,
    shippingFee,
    total,
    itemCount,
    qualifiesForFreeShipping,
  };
}

export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

export function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  if (from === to) return true;
  return ORDER_STATUS_TRANSITIONS[from].includes(to);
}

export function shouldDeductStockOnTransition(
  prevDeducted: boolean,
  nextStatus: OrderStatus,
): 'deduct' | 'restore' | 'none' {
  if (nextStatus === 'cancelled') {
    return prevDeducted ? 'restore' : 'none';
  }
  if (nextStatus === 'confirmed' || nextStatus === 'processing' || nextStatus === 'shipped' || nextStatus === 'delivered') {
    return prevDeducted ? 'none' : 'deduct';
  }
  return 'none';
}

export function generateOrderNumber(now: Date = new Date()): string {
  const yy = String(now.getUTCFullYear()).slice(-2);
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  const bytes = new Uint8Array(5);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 5; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < 5; i++) {
    rand += chars[bytes[i] % chars.length];
  }
  return `PS-${yy}${mm}${dd}-${rand}`;
}

export async function createTrackingKey(orderNumber: string, rawPhone: string): Promise<string> {
  const normalizedPhone = normalizeEgyptianPhone(rawPhone);
  const payload = `${orderNumber.trim().toUpperCase()}:${normalizedPhone}`;
  const encoder = new TextEncoder();
  const data = encoder.encode(payload);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  const raw = String(value);
  // Protect Excel / spreadsheet users against formula injection
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  // Prepend UTF-8 BOM so Microsoft Excel renders Arabic text cleanly
  return '\uFEFF' + [headerLine, ...dataLines].join('\r\n');
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/src/assets/') || url.startsWith('/assets/')) return true;
  if (/^\/api\/media\/[a-zA-Z0-9_\-]+$/.test(url)) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('01') && digits.length === 11) return `20${digits.slice(1)}`;
  return digits;
}

export function buildWhatsAppLink(rawPhone: string | undefined, message?: string): string {
  if (!rawPhone) return '';
  const digits = normalizeWhatsAppDigits(rawPhone);
  if (digits.length < 10 || digits.length > 15) return '';
  const base = `https://wa.me/${digits}`;
  if (!message || !message.trim()) return base;
  return `${base}?text=${encodeURIComponent(message.trim())}`;
}

export function buildOrderConfirmationMessage(params: {
  orderNumber: string;
  customerName: string;
  governorate: string;
  totalFormatted: string;
  lang: Language;
}): string {
  if (params.lang === 'ar') {
    return [
      `أهلاً ${params.customerName}،`,
      `بنأكد مع حضرتك طلبك من Pink Store EG:`,
      `رقم الطلب: ${params.orderNumber}`,
      `المحافظة: ${params.governorate}`,
      `الإجمالي عند الاستلام: ${params.totalFormatted}`,
      `يرجى الرد لتأكيد الشحن.`,
    ].join('\n');
  }
  return [
    `Hello ${params.customerName},`,
    `Confirming your order from Pink Store EG:`,
    `Order #: ${params.orderNumber}`,
    `Governorate: ${params.governorate}`,
    `Cash on Delivery Total: ${params.totalFormatted}`,
    `Please reply to confirm dispatch.`,
  ].join('\n');
}

export function detectInitialLanguage(
  saved: string | null | undefined,
  browserLanguages: readonly string[] | undefined,
): Language {
  if (saved === 'ar' || saved === 'en') return saved;
  if (browserLanguages && browserLanguages.length > 0) {
    for (const entry of browserLanguages) {
      const code = entry.trim().toLowerCase();
      if (code.startsWith('ar')) return 'ar';
      if (code.startsWith('en')) return 'en';
    }
  }
  return 'en';
}

