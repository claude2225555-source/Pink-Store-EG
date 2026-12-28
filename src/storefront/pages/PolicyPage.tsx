import type { Language, ShippingSetting, StoreSettings } from '../../shared/types';
import { formatEGP } from '../../shared/commerce';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';

interface Props {
  lang: Language;
  kind: 'shipping' | 'returns' | 'privacy';
  shippingSettings: ShippingSetting[];
  storeSettings: StoreSettings | null;
}

export function PolicyPage({ lang, kind, shippingSettings, storeSettings }: Props) {
  const t = STOREFRONT_COPY[lang];
  const returnDays = storeSettings?.returnWindowDays;
  const freeThreshold = storeSettings?.freeShippingThreshold ?? 0;

  if (kind === 'shipping') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-8">
        <div className="pb-6 border-b border-[#F2BCD3]">
          <h1 className="font-display text-4xl font-semibold text-[#590D35] mb-3">
            {t.shippingPolicy}
          </h1>
          <p className="text-sm text-[#852E5B] leading-relaxed">
            {lang === 'ar'
              ? 'أسعار الشحن ومدة التوصيل حسب المحافظة موضحة أدناه.'
              : 'Delivery fees and estimated times by governorate are listed below.'}
          </p>
          {freeThreshold > 0 && (
            <p className="text-sm text-[#D81B78] font-medium mt-3">
              {lang === 'ar'
                ? `شحن مجاني للطلبات فوق ${formatEGP(freeThreshold, lang)}.`
                : `Free shipping on orders above ${formatEGP(freeThreshold, lang)}.`}
            </p>
          )}
        </div>

        {shippingSettings.length > 0 ? (
          <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F8CFE1] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
                <tr>
                  <th className="py-3 px-4 text-start font-medium">{t.governorate}</th>
                  <th className="py-3 px-4 text-start font-medium">
                    {lang === 'ar' ? 'مدة التوصيل' : 'Estimated Delivery'}
                  </th>
                  <th className="py-3 px-4 text-end font-medium">{t.shipping}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F7D0E1]">
                {shippingSettings
                  .filter((s) => s.active)
                  .map((row) => (
                    <tr key={row.id}>
                      <td className="py-3 px-4 text-[#590D35]">
                        {pickLocalized(lang, row.governorateEn, row.governorateAr)}
                      </td>
                      <td className="py-3 px-4 text-[#852E5B]">
                        {pickLocalized(lang, row.estimatedDaysEn, row.estimatedDaysAr)}
                      </td>
                      <td className="py-3 px-4 text-end tabular-nums font-medium text-[#590D35]">
                        {row.fee > 0 ? formatEGP(row.fee, lang) : t.freeShipping}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bg-white border border-[#F2BCD3] p-8 text-sm text-[#852E5B]">
            {lang === 'ar'
              ? 'لم تتم إضافة أسعار الشحن بعد.'
              : 'Shipping rates have not been added yet.'}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'returns') {
    const customReturnPolicy = pickLocalized(
      lang,
      storeSettings?.returnPolicyEn,
      storeSettings?.returnPolicyAr,
    ).trim();
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-6">
        <h1 className="font-display text-4xl font-semibold text-[#590D35] pb-6 border-b border-[#F2BCD3]">
          {t.returnPolicy}
        </h1>
        <div className="bg-white border border-[#F2BCD3] p-8 space-y-4 text-sm text-[#852E5B] leading-relaxed">
          {customReturnPolicy ? (
            <p className="whitespace-pre-line">{customReturnPolicy}</p>
          ) : typeof returnDays === 'number' && returnDays > 0 ? (
            <p>
              {lang === 'ar'
                ? `يمكن طلب الاستبدال أو الاسترجاع خلال ${returnDays} يوماً من الاستلام بشرط أن تكون القطعة غير مستخدمة وبحالتها الأصلية.`
                : `Returns or exchanges may be requested within ${returnDays} days of delivery, provided items are unworn and in original condition.`}
            </p>
          ) : (
            <p>
              {lang === 'ar'
                ? 'سيتم نشر تفاصيل الاستبدال والاسترجاع من قِبل إدارة المتجر.'
                : 'Return and exchange terms will be published by the store.'}
            </p>
          )}
        </div>
      </div>
    );
  }

  const customPrivacyPolicy = pickLocalized(
    lang,
    storeSettings?.privacyPolicyEn,
    storeSettings?.privacyPolicyAr,
  ).trim();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-6">
      <h1 className="font-display text-4xl font-semibold text-[#590D35] pb-6 border-b border-[#F2BCD3]">
        {t.privacyPolicy}
      </h1>
      <div className="bg-white border border-[#F2BCD3] p-8 space-y-4 text-sm text-[#852E5B] leading-relaxed">
        {customPrivacyPolicy ? (
          <p className="whitespace-pre-line">{customPrivacyPolicy}</p>
        ) : (
          <>
            <p>
              {lang === 'ar'
                ? 'نجمع فقط البيانات اللازمة لتنفيذ الطلبات وتوصيلها (الاسم، رقم الهاتف، المحافظة، والعنوان).'
                : 'We collect only the details needed to process and deliver your order (name, mobile number, governorate, and address).'}
            </p>
            <p>
              {lang === 'ar'
                ? 'لا نبيع بيانات العملاء لأي جهة خارجية.'
                : 'Customer information is never sold to third parties.'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
