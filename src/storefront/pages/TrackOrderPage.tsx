import { useState, type FormEvent } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../shared/firebase';
import type { Language, OrderStatus, OrderTrackingDoc } from '../../shared/types';
import { createTrackingKey, formatEGP, isValidEgyptianPhone } from '../../shared/commerce';
import { STATUS_LABELS, STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';

const TIMELINE_STEPS: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
];

export function TrackOrderPage({ lang }: { lang: Language }) {
  const t = STOREFRONT_COPY[lang];
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<OrderTrackingDoc | null>(null);

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);

    const cleanOrder = orderNumber.trim().toUpperCase();
    if (cleanOrder.length < 6) {
      setError(lang === 'ar' ? 'يرجى إدخال رقم طلب صحيح.' : 'Please enter a valid order number.');
      return;
    }
    if (!isValidEgyptianPhone(phone)) {
      setError(
        lang === 'ar'
          ? 'يرجى إدخال رقم موبايل مصري صحيح.'
          : 'Please enter a valid Egyptian mobile number.',
      );
      return;
    }

    setLoading(true);
    try {
      const key = await createTrackingKey(cleanOrder, phone);
      const snap = await getDoc(doc(db, 'orderTracking', key));
      if (!snap.exists()) {
        setError(t.trackNotFound);
        return;
      }
      setResult(snap.data() as OrderTrackingDoc);
    } catch {
      setError(t.trackNotFound);
    } finally {
      setLoading(false);
    }
  };

  const currentIdx = result ? TIMELINE_STEPS.indexOf(result.status) : -1;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
      <div className="text-center mb-10">
        <h1 className="font-display text-4xl font-semibold text-[#590D35] mb-3">
          {t.trackTitle}
        </h1>
        <p className="text-sm text-[#852E5B]">{t.trackSubtitle}</p>
      </div>

      <form
        onSubmit={handleTrack}
        className="bg-white border border-[#F2BCD3] p-6 sm:p-8 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="track-order" className="block text-xs font-medium text-[#852E5B] mb-1.5">
              {t.orderNumberLabel}
            </label>
            <input
              id="track-order"
              type="text"
              required
              placeholder="PS-261226-XXXXX"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm font-mono uppercase focus:outline-none focus:border-[#D81B78]"
            />
          </div>
          <div>
            <label htmlFor="track-phone" className="block text-xs font-medium text-[#852E5B] mb-1.5">
              {t.phone}
            </label>
            <input
              id="track-phone"
              type="tel"
              required
              placeholder={t.phoneHint}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-[#F2BCD3] text-sm tabular-nums focus:outline-none focus:border-[#D81B78]"
            />
          </div>
        </div>
        {error && (
          <p role="alert" className="text-sm text-[#B42318]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full sm:w-auto px-7 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
        >
          {loading ? '...' : t.trackButton}
        </button>
      </form>

      {result && (
        <div className="mt-8 bg-white border border-[#F2BCD3] p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#F7D0E1]">
            <div>
              <p className="text-xs text-[#A14573]">{t.orderNumberLabel}</p>
              <p className="font-mono text-lg font-semibold text-[#590D35]">
                {result.orderNumber}
              </p>
            </div>
            <div className="text-end">
              <p className="text-xs text-[#A14573]">
                {pickLocalized(lang, result.governorateEn, result.governorateAr)}
              </p>
              <p className="text-sm font-semibold text-[#D81B78]">
                {STATUS_LABELS[result.status][lang]}
              </p>
            </div>
          </div>

          {result.status === 'cancelled' ? (
            <div className="p-4 bg-[#FEF3F2] border border-[#FECDCA] text-sm text-[#B42318]">
              {STATUS_LABELS.cancelled[lang]}
            </div>
          ) : (
            <ol className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {TIMELINE_STEPS.map((step, idx) => {
                const done = idx <= currentIdx;
                return (
                  <li
                    key={step}
                    className={`p-3 border text-center text-xs ${
                      done
                        ? 'border-[#D81B78] bg-[#FAD4E5] text-[#590D35] font-medium'
                        : 'border-[#F2BCD3] text-[#A14573]'
                    }`}
                  >
                    {STATUS_LABELS[step][lang]}
                  </li>
                );
              })}
            </ol>
          )}

          <div className="pt-4 border-t border-[#F7D0E1] space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-[#852E5B]">
              <span>{t.subtotal}</span>
              <span>{formatEGP(result.subtotal, lang)}</span>
            </div>
            {result.discount > 0 && (
              <div className="flex justify-between text-[#067647]">
                <span>{t.discount}</span>
                <span>−{formatEGP(result.discount, lang)}</span>
              </div>
            )}
            <div className="flex justify-between text-[#852E5B]">
              <span>{t.shipping}</span>
              <span>{result.shippingFee === 0 ? t.freeShipping : formatEGP(result.shippingFee, lang)}</span>
            </div>
            <div className="flex justify-between font-semibold text-[#590D35] pt-2 border-t border-[#F2BCD3]">
              <span>{t.total}</span>
              <span>{formatEGP(result.total, lang)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
