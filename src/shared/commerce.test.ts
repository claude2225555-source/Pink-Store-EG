import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEgyptianPhone,
  isValidEgyptianPhone,
  evaluateCoupon,
  calculateOrderTotals,
  canTransitionOrderStatus,
  shouldDeductStockOnTransition,
  buildCsv,
  escapeCsvCell,
  createTrackingKey,
  computeTotalStock,
  isSafeHttpUrl,
  buildWhatsAppLink,
  buildOrderConfirmationMessage,
  detectInitialLanguage,
} from './commerce';

test('Egyptian phone normalization and validation', () => {
  assert.equal(normalizeEgyptianPhone('+20 100 123 4567'), '01001234567');
  assert.equal(normalizeEgyptianPhone('00201119876543'), '01119876543');
  assert.equal(normalizeEgyptianPhone('012-3456-7890'), '01234567890');
  assert.equal(isValidEgyptianPhone('+20 155 123 4567'), true);
  assert.equal(isValidEgyptianPhone('01312345678'), false);
  assert.equal(isValidEgyptianPhone('0101234'), false);
});

test('Coupon evaluation covers percentage, max cap, fixed, min order, and expiry', () => {
  const pct = evaluateCoupon(
    { active: true, type: 'percentage', value: 20, minOrderAmount: 500, maxDiscount: 150, usageLimit: 10, usedCount: 2 },
    1000,
  );
  assert.equal(pct.valid, true);
  assert.equal(pct.discount, 150);

  const fixed = evaluateCoupon(
    { active: true, type: 'fixed', value: 120, minOrderAmount: 300, usageLimit: 0, usedCount: 0 },
    400,
  );
  assert.equal(fixed.valid, true);
  assert.equal(fixed.discount, 120);

  const minFail = evaluateCoupon(
    { active: true, type: 'fixed', value: 50, minOrderAmount: 600, usageLimit: 5, usedCount: 0 },
    400,
  );
  assert.equal(minFail.valid, false);
  assert.equal(minFail.reason, 'min_order');

  const expired = evaluateCoupon(
    { active: true, type: 'percentage', value: 10, minOrderAmount: 0, usageLimit: 0, usedCount: 0, expiresAt: '2020-01-01' },
    500,
    Date.parse('2026-12-01'),
  );
  assert.equal(expired.valid, false);
  assert.equal(expired.reason, 'expired');

  const exhausted = evaluateCoupon(
    { active: true, type: 'fixed', value: 50, minOrderAmount: 0, usageLimit: 5, usedCount: 5 },
    500,
  );
  assert.equal(exhausted.valid, false);
  assert.equal(exhausted.reason, 'limit_reached');
});

test('Order totals apply coupon before free shipping threshold check', () => {
  const res = calculateOrderTotals({
    items: [
      { unitPrice: 700, quantity: 2 },
      { unitPrice: 400, quantity: 1 },
    ],
    shippingFee: 75,
    freeShippingThreshold: 1500,
    couponDiscount: 150,
  });
  assert.equal(res.subtotal, 1800);
  assert.equal(res.discount, 150);
  assert.equal(res.shippingFee, 0);
  assert.equal(res.total, 1650);
  assert.equal(res.itemCount, 3);
  assert.equal(res.qualifiesForFreeShipping, true);

  const below = calculateOrderTotals({
    items: [{ unitPrice: 600, quantity: 1 }],
    shippingFee: 75,
    freeShippingThreshold: 1500,
    couponDiscount: 100,
  });
  assert.equal(below.shippingFee, 75);
  assert.equal(below.total, 575);
  assert.equal(below.qualifiesForFreeShipping, false);
});

test('Order status transitions and idempotent stock deltas', () => {
  assert.equal(canTransitionOrderStatus('pending', 'confirmed'), true);
  assert.equal(canTransitionOrderStatus('pending', 'cancelled'), true);
  assert.equal(canTransitionOrderStatus('pending', 'delivered'), false);
  assert.equal(canTransitionOrderStatus('cancelled', 'confirmed'), false);

  assert.equal(shouldDeductStockOnTransition(false, 'confirmed'), 'deduct');
  assert.equal(shouldDeductStockOnTransition(true, 'processing'), 'none');
  assert.equal(shouldDeductStockOnTransition(true, 'cancelled'), 'restore');
  assert.equal(shouldDeductStockOnTransition(false, 'cancelled'), 'none');
});

test('CSV generation includes UTF-8 BOM and prevents formula injection', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  const csv = buildCsv(['Name', 'Total'], [['فستان', 1200]]);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.equal(csv.includes('"فستان"'), true);
});

test('Tracking key is deterministic SHA-256 and normalizes order/phone', async () => {
  const k1 = await createTrackingKey('ps-261226-abc12', '+20 100 123 4567');
  const k2 = await createTrackingKey('PS-261226-ABC12', '01001234567');
  const k3 = await createTrackingKey('PS-261226-ABC12', '01001234568');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.equal(k1.length, 64);
});

test('Inventory stock total and URL safety checks', () => {
  assert.equal(computeTotalStock([{ stock: 5 }, { stock: 0 }, { stock: -3 }, { stock: 7 }]), 12);
  assert.equal(isSafeHttpUrl('https://example.com/photo.jpg'), true);
  assert.equal(isSafeHttpUrl('/src/assets/images/hero.jpg'), true);
  assert.equal(isSafeHttpUrl('/assets/hero_pink_boutique.jpg'), true);
  assert.equal(isSafeHttpUrl('/api/media/med_1798419338659_a1b2c3d4e5f6'), true);
  assert.equal(isSafeHttpUrl('/api/media/../secret'), false);
  assert.equal(isSafeHttpUrl('/api/media/med_123?x=1'), false);
  assert.equal(isSafeHttpUrl('//evil.com/x.jpg'), false);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>'), false);
});

test('WhatsApp link builder normalizes Egyptian numbers and encodes message', () => {
  assert.equal(buildWhatsAppLink('0100 123 4567'), 'https://wa.me/201001234567');
  assert.equal(buildWhatsAppLink('+20 111 987 6543', 'Order PS-1'), 'https://wa.me/201119876543?text=Order%20PS-1');
  assert.equal(buildWhatsAppLink('00201234567890'), 'https://wa.me/201234567890');
  assert.equal(buildWhatsAppLink('12345'), '');
  assert.equal(buildWhatsAppLink(''), '');

  const arMsg = buildOrderConfirmationMessage({
    orderNumber: 'PS-261227-ABCDE',
    customerName: 'سارة',
    governorate: 'القاهرة',
    totalFormatted: '1,200 ج.م',
    lang: 'ar',
  });
  assert.equal(arMsg.includes('PS-261227-ABCDE'), true);
  assert.equal(arMsg.includes('1,200 ج.م'), true);
});

test('Language auto-detection respects saved choice then browser language', () => {
  assert.equal(detectInitialLanguage('en', ['ar-EG']), 'en');
  assert.equal(detectInitialLanguage('ar', ['en-US']), 'ar');
  assert.equal(detectInitialLanguage(null, ['ar-EG', 'en-US']), 'ar');
  assert.equal(detectInitialLanguage(null, ['en-GB', 'ar']), 'en');
  assert.equal(detectInitialLanguage(undefined, ['fr-FR']), 'en');
});

