import { useState, type FormEvent } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db } from '../../shared/firebase';
import type {
  CartItem,
  Coupon,
  Language,
  ShippingSetting,
  StoreSettings,
} from '../../shared/types';
import {
  calculateOrderTotals,
  createTrackingKey,
  evaluateCoupon,
  formatEGP,
  generateOrderNumber,
  isValidEgyptianPhone,
  normalizeEgyptianPhone,
} from '../../shared/commerce';
import { EGYPT_GOVERNORATES } from '../../shared/governorates';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';
import { ImageWithFallback } from '../../shared/ImageWithFallback';
import { apiUrl } from '../../shared/api';

interface Props {
  lang: Language;
  user: User | null;
  items: CartItem[];
  shippingSettings: ShippingSetting[];
  storeSettings: StoreSettings | null;
  onOrderComplete: (orderNumber: string, phone: string, total: number) => void;
  onBackToShop: () => void;
}

export function CheckoutPage({
  lang,
  user,
  items,
  shippingSettings,
  storeSettings,
  onOrderComplete,
  onBackToShop,
}: Props) {
  const t = STOREFRONT_COPY[lang];
  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [governorateId, setGovernorateId] = useState('cairo');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<Coupon | null>(null);
  const [couponMessage, setCouponMessage] = useState('');
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const govOptions =
    shippingSettings.length > 0
      ? shippingSettings.filter((s) => s.active)
      : EGYPT_GOVERNORATES.map((g) => ({
          id: g.id,
          governorateId: g.id,
          governorateEn: g.nameEn,
          governorateAr: g.nameAr,
          fee: storeSettings?.defaultShippingFee ?? 0,
          estimatedDaysEn: g.suggestedDaysEn,
          estimatedDaysAr: g.suggestedDaysAr,
          active: true,
        }));

  const selectedGov =
    govOptions.find((g) => g.governorateId === governorateId) || govOptions[0];
  const rawSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const couponEval = evaluateCoupon(appliedCoupon, rawSubtotal);
  const totals = calculateOrderTotals({
    items,
    shippingFee: selectedGov?.fee ?? 0,
    freeShippingThreshold: storeSettings?.freeShippingThreshold ?? 0,
    couponDiscount: couponEval.valid ? couponEval.discount : 0,
  });

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h1 className="font-display text-3xl font-semibold text-[#590D35] mb-3">
          {t.checkoutTitle}
        </h1>
        <p className="text-sm text-[#852E5B] mb-6">{t.bagEmpty}</p>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-6 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
        >
          {t.continueShopping}
        </button>
      </div>
    );
  }

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponError('');
    setCouponMessage('');
    setApplyingCoupon(true);
    try {
      const snap = await getDoc(doc(db, 'coupons', code));
      if (!snap.exists()) {
        setAppliedCoupon(null);
        setCouponError(lang === 'ar' ? 'كود الخصم غير صحيح.' : 'Invalid discount code.');
        return;
      }
      const coupon = { id: snap.id, ...(snap.data() as Omit<Coupon, 'id'>) };
      const evaluation = evaluateCoupon(coupon, rawSubtotal);
      if (!evaluation.valid) {
        setAppliedCoupon(null);
        setCouponError(
          lang === 'ar'
            ? 'هذا الكود غير متاح لهذا الطلب.'
            : `Coupon cannot be applied (${evaluation.reason}).`,
        );
        return;
      }
      setAppliedCoupon(coupon);
      setCouponMessage(
        lang === 'ar'
          ? `تم تطبيق الخصم: ${formatEGP(evaluation.discount, lang)}`
          : `Discount applied: ${formatEGP(evaluation.discount, lang)}`,
      );
    } catch {
      setCouponError(lang === 'ar' ? 'تعذر التحقق من الكود الآن.' : 'Could not verify coupon right now.');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (customerName.trim().length < 2) {
      setFormError(lang === 'ar' ? 'يرجى إدخال الاسم الكامل.' : 'Please enter your full name.');
      return;
    }
    if (!isValidEgyptianPhone(customerPhone)) {
      setFormError(
        lang === 'ar'
          ? 'يرجى إدخال رقم موبايل مصري صحيح (010 / 011 / 012 / 015).'
          : 'Please enter a valid Egyptian mobile number (010, 011, 012, or 015).',
      );
      return;
    }
    if (address.trim().length < 5) {
      setFormError(
        lang === 'ar' ? 'يرجى إدخال العنوان التفصيلي.' : 'Please enter your full street address.',
      );
      return;
    }
    if (!selectedGov) {
      setFormError(lang === 'ar' ? 'يرجى اختيار المحافظة.' : 'Please select a governorate.');
      return;
    }

    setSubmitting(true);
    try {
      // Step 1: Authoritative server-side order validation against live Firestore data
      const valRes = await fetch(apiUrl('/api/orders/validate'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: customerEmail.trim(),
          governorateId: selectedGov.governorateId,
          city: city.trim(),
          address: address.trim(),
          couponCode: appliedCoupon?.code || '',
          items: items.map((i) => ({
            productId: i.productId,
            size: i.size,
            color: i.color,
            quantity: i.quantity,
          })),
        }),
      });

      const verified = (await valRes.json()) as {
        valid?: boolean;
        error?: string;
        normalizedPhone?: string;
        items?: Array<{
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
        }>;
        subtotal?: number;
        discount?: number;
        shippingFee?: number;
        total?: number;
        itemCount?: number;
        couponCode?: string;
      };

      if (!valRes.ok || !verified.valid || !verified.items) {
        setFormError(
          verified.error ||
            (lang === 'ar'
              ? 'تعذر التحقق من الطلب. يرجى مراجعة البيانات.'
              : 'Could not validate order details. Please review your bag.'),
        );
        return;
      }

      // Step 2: Atomic Firestore batch writing order, verified items, and non-PII tracking doc
      const orderNumber = generateOrderNumber();
      const orderId = orderNumber.toLowerCase();
      const normalizedPhone = verified.normalizedPhone || normalizeEgyptianPhone(customerPhone);
      const trackingKey = await createTrackingKey(orderNumber, normalizedPhone);

      const batch = writeBatch(db);
      const orderRef = doc(db, 'orders', orderId);
      const orderPayload: Record<string, unknown> = {
        orderNumber,
        isGuest: !user,
        customerName: customerName.trim(),
        customerPhone: normalizedPhone,
        governorateId: selectedGov.governorateId,
        governorateEn: selectedGov.governorateEn,
        governorateAr: selectedGov.governorateAr,
        city: city.trim(),
        address: address.trim(),
        paymentMethod: 'cod',
        paymentStatus: 'pending',
        status: 'pending',
        subtotal: verified.subtotal!,
        discount: verified.discount!,
        shippingFee: verified.shippingFee!,
        total: verified.total!,
        itemCount: verified.itemCount!,
        stockDeducted: false,
        trackingKey,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user) {
        orderPayload.customerUid = user.uid;
      }
      if (customerEmail.trim()) {
        orderPayload.customerEmail = customerEmail.trim();
      }
      if (notes.trim()) {
        orderPayload.notes = notes.trim();
      }
      if (verified.couponCode) {
        orderPayload.couponCode = verified.couponCode;
      }
      batch.set(orderRef, orderPayload);

      verified.items.forEach((item, idx) => {
        const itemRef = doc(db, 'orders', orderId, 'items', `item_${idx + 1}`);
        batch.set(itemRef, {
          productId: item.productId,
          productNameEn: item.productNameEn,
          productNameAr: item.productNameAr,
          imageUrl: item.imageUrl,
          size: item.size,
          color: item.color,
          sku: item.sku,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
        });
      });

      const trackingRef = doc(db, 'orderTracking', trackingKey);
      batch.set(trackingRef, {
        orderNumber,
        status: 'pending',
        paymentMethod: 'cod',
        paymentStatus: 'pending',
        governorateEn: selectedGov.governorateEn,
        governorateAr: selectedGov.governorateAr,
        subtotal: verified.subtotal!,
        discount: verified.discount!,
        shippingFee: verified.shippingFee!,
        total: verified.total!,
        itemCount: verified.itemCount!,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      onOrderComplete(orderNumber, normalizedPhone, verified.total!);
    } catch (error) {
      console.error('Checkout error:', error);
      setFormError(
        lang === 'ar'
          ? 'حدث خطأ أثناء تسجيل الطلب. يرجى المحاولة مرة أخرى.'
          : 'An error occurred while placing your order. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="pb-6 border-b border-[#F2BCD3] mb-10">
        <h1 className="font-display text-4xl font-semibold text-[#590D35]">
          {t.checkoutTitle}
        </h1>
        <p className="text-sm text-[#852E5B] mt-2">
          {user
            ? `${t.signedInAs} ${user.displayName || user.email}`
            : t.guestCheckoutNote}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 bg-white border border-[#F2BCD3] p-6 sm:p-8 space-y-6">
          {formError && (
            <div role="alert" className="p-4 bg-[#FEF3F2] border border-[#FECDCA] text-sm text-[#B42318]">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="co-name" className="block text-xs font-medium text-[#852E5B] mb-1.5">
                {t.fullName} *
              </label>
              <input
                id="co-name"
                type="text"
                required
                maxLength={120}
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
              />
            </div>

            <div>
              <label htmlFor="co-phone" className="block text-xs font-medium text-[#852E5B] mb-1.5">
                {t.phone} *
              </label>
              <input
                id="co-phone"
                type="tel"
                required
                maxLength={20}
                placeholder={t.phoneHint}
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm text-[#590D35] tabular-nums focus:outline-none focus:border-[#D81B78]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="co-email" className="block text-xs font-medium text-[#852E5B] mb-1.5">
              {t.emailOptional}
            </label>
            <input
              id="co-email"
              type="email"
              maxLength={200}
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="co-gov" className="block text-xs font-medium text-[#852E5B] mb-1.5">
                {t.governorate} *
              </label>
              <select
                id="co-gov"
                required
                value={governorateId}
                onChange={(e) => setGovernorateId(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#F2BCD3] bg-white text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
              >
                {govOptions.map((g) => (
                  <option key={g.governorateId} value={g.governorateId}>
                    {pickLocalized(lang, g.governorateEn, g.governorateAr)} —{' '}
                    {g.fee > 0 ? formatEGP(g.fee, lang) : t.freeShipping}
                  </option>
                ))}
              </select>
              {selectedGov && (
                <p className="text-xs text-[#A14573] mt-1">
                  {pickLocalized(lang, selectedGov.estimatedDaysEn, selectedGov.estimatedDaysAr)}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="co-city" className="block text-xs font-medium text-[#852E5B] mb-1.5">
                {t.city}
              </label>
              <input
                id="co-city"
                type="text"
                maxLength={100}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="co-address" className="block text-xs font-medium text-[#852E5B] mb-1.5">
              {t.address} *
            </label>
            <input
              id="co-address"
              type="text"
              required
              maxLength={400}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
            />
          </div>

          <div>
            <label htmlFor="co-notes" className="block text-xs font-medium text-[#852E5B] mb-1.5">
              {t.notes}
            </label>
            <textarea
              id="co-notes"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
            />
          </div>

          <div className="pt-4 border-t border-[#F7D0E1]">
            <h2 className="text-sm font-semibold text-[#590D35] mb-3">{t.paymentMethod}</h2>
            <div className="p-4 border border-[#D81B78] bg-[#FCE4EE]">
              <p className="text-sm font-medium text-[#590D35]">{t.codTitle}</p>
              <p className="text-xs text-[#852E5B] mt-1">{t.codDesc}</p>
            </div>
          </div>
        </div>

        {/* Summary Column */}
        <aside className="lg:col-span-5 bg-white border border-[#F2BCD3] p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
          <h2 className="text-lg font-semibold text-[#590D35] pb-4 border-b border-[#F7D0E1]">
            {t.bagTitle}
          </h2>

          <ul className="divide-y divide-[#F7D0E1] max-h-72 overflow-y-auto">
            {items.map((item) => {
              const name = pickLocalized(lang, item.nameEn, item.nameAr);
              return (
                <li key={item.key} className="py-3 flex gap-3 items-center">
                  <ImageWithFallback
                    src={item.imageUrl}
                    alt={name}
                    fallbackLabel={name}
                    className="w-14 h-16 object-cover bg-[#F8CFE1] shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[#590D35] truncate">{name}</p>
                    <p className="text-xs text-[#A14573]">
                      {item.size} · {item.color} · ×{item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-medium text-[#590D35] tabular-nums shrink-0">
                    {formatEGP(item.unitPrice * item.quantity, lang)}
                  </span>
                </li>
              );
            })}
          </ul>

          {/* Coupon Box */}
          <div className="pt-4 border-t border-[#F7D0E1]">
            <label htmlFor="co-coupon" className="block text-xs font-medium text-[#852E5B] mb-1.5">
              {t.couponCode}
            </label>
            <div className="flex gap-2">
              <input
                id="co-coupon"
                type="text"
                maxLength={40}
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                className="flex-1 px-3 py-2 border border-[#F2BCD3] text-sm uppercase font-mono focus:outline-none focus:border-[#D81B78]"
              />
              {appliedCoupon ? (
                <button
                  type="button"
                  onClick={() => {
                    setAppliedCoupon(null);
                    setCouponInput('');
                    setCouponMessage('');
                  }}
                  className="px-4 py-2 border border-[#F2BCD3] text-xs font-medium text-[#852E5B] hover:text-[#590D35] cursor-pointer"
                >
                  {t.removeCoupon}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={applyingCoupon}
                  className="px-4 py-2 bg-[#D81B78] text-white text-xs font-medium hover:bg-[#B81264] disabled:opacity-50 cursor-pointer"
                >
                  {t.applyCoupon}
                </button>
              )}
            </div>
            {couponMessage && <p className="text-xs text-[#067647] mt-1.5">{couponMessage}</p>}
            {couponError && <p className="text-xs text-[#B42318] mt-1.5">{couponError}</p>}
          </div>

          <div className="pt-4 border-t border-[#F7D0E1] space-y-2.5 text-sm">
            <div className="flex justify-between text-[#852E5B]">
              <span>{t.subtotal}</span>
              <span className="tabular-nums">{formatEGP(totals.subtotal, lang)}</span>
            </div>
            {totals.discount > 0 && (
              <div className="flex justify-between text-[#067647]">
                <span>{t.discount} ({appliedCoupon?.code})</span>
                <span className="tabular-nums">−{formatEGP(totals.discount, lang)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#852E5B]">
              <span>{t.shipping}</span>
              <span className="tabular-nums">
                {totals.shippingFee === 0 ? t.freeShipping : formatEGP(totals.shippingFee, lang)}
              </span>
            </div>
            <div className="flex justify-between text-base font-semibold text-[#590D35] pt-3 border-t border-[#F2BCD3]">
              <span>{t.total}</span>
              <span className="tabular-nums">{formatEGP(totals.total, lang)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting ? t.placingOrder : t.placeOrder}
          </button>
        </aside>
      </form>
    </div>
  );
}
