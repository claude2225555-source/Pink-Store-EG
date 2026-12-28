import { useState, useEffect } from 'react';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../../shared/firebase';
import type { Language, ShippingSetting, StoreSettings } from '../../shared/types';
import { EGYPT_GOVERNORATES } from '../../shared/governorates';
import { pickLocalized } from '../../shared/i18n';

interface Props {
  lang: Language;
  shippingSettings: ShippingSetting[];
  storeSettings: StoreSettings | null;
}

export function ShippingView({ lang, shippingSettings, storeSettings }: Props) {
  const [fees, setFees] = useState<Record<string, { fee: number; daysEn: string; daysAr: string; active: boolean }>>({});
  const [freeThreshold, setFreeThreshold] = useState('0');
  const [defaultFee, setDefaultFee] = useState('0');
  const [returnWindowDays, setReturnWindowDays] = useState('14');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const map: Record<string, { fee: number; daysEn: string; daysAr: string; active: boolean }> = {};
    for (const g of EGYPT_GOVERNORATES) {
      const existing = shippingSettings.find((s) => s.governorateId === g.id);
      map[g.id] = {
        fee: existing ? existing.fee : 0,
        daysEn: existing ? existing.estimatedDaysEn : g.suggestedDaysEn,
        daysAr: existing ? existing.estimatedDaysAr : g.suggestedDaysAr,
        active: existing ? existing.active : true,
      };
    }
    setFees(map);
  }, [shippingSettings]);

  useEffect(() => {
    if (storeSettings) {
      setFreeThreshold(String(storeSettings.freeShippingThreshold ?? 0));
      setDefaultFee(String(storeSettings.defaultShippingFee ?? 0));
      setReturnWindowDays(String(storeSettings.returnWindowDays ?? 14));
    }
  }, [storeSettings]);

  const handleSaveAll = async () => {
    setSaving(true);
    setMessage('');
    setError('');
    try {
      const batch = writeBatch(db);
      for (const g of EGYPT_GOVERNORATES) {
        const entry = fees[g.id] || {
          fee: 0,
          daysEn: g.suggestedDaysEn,
          daysAr: g.suggestedDaysAr,
          active: true,
        };
        batch.set(doc(db, 'shippingSettings', g.id), {
          governorateId: g.id,
          governorateEn: g.nameEn,
          governorateAr: g.nameAr,
          fee: Math.max(0, Number(entry.fee) || 0),
          estimatedDaysEn: entry.daysEn.trim() || g.suggestedDaysEn,
          estimatedDaysAr: entry.daysAr.trim() || g.suggestedDaysAr,
          active: entry.active,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();

      await setDoc(
        doc(db, 'storeSettings', 'general'),
        {
          storeNameEn: storeSettings?.storeNameEn || 'Pink Store EG',
          storeNameAr: storeSettings?.storeNameAr || 'بينك ستور إيجيبت',
          announcementEn: storeSettings?.announcementEn || '',
          announcementAr: storeSettings?.announcementAr || '',
          freeShippingThreshold: Math.max(0, Number(freeThreshold) || 0),
          defaultShippingFee: Math.max(0, Number(defaultFee) || 0),
          returnWindowDays: Math.max(0, Math.floor(Number(returnWindowDays) || 14)),
          contactPhone: storeSettings?.contactPhone || '',
          contactEmail: storeSettings?.contactEmail || '',
          whatsappNumber: storeSettings?.whatsappNumber || '',
          instagramHandle: storeSettings?.instagramHandle || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      setMessage(
        lang === 'ar'
          ? 'تم حفظ أسعار الشحن لجميع المحافظات الـ ٢٧ بنجاح.'
          : 'Shipping fees for all 27 governorates saved and published.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'ar'
            ? 'تعذر حفظ إعدادات الشحن. حاول مرة أخرى.'
            : 'Failed to save shipping settings. Please try again.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#590D35]">
            {lang === 'ar' ? 'إعدادات الشحن والمحافظات' : 'Governorate Shipping Fees'}
          </h1>
          <p className="text-sm text-[#852E5B] mt-1">
            {lang === 'ar'
              ? 'حددي تكلفة التوصيل بالجنيه المصري لكل محافظة من محافظات مصر الـ ٢٧.'
              : 'Configure delivery fees in EGP and delivery estimates across all 27 Egyptian governorates.'}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSaveAll}
          disabled={saving}
          className="px-5 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving...' : lang === 'ar' ? 'حفظ جميع المحافظات' : 'Save All Settings'}
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647]">
          {message}
        </div>
      )}

      <div className="bg-white border border-[#F2BCD3] p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="block text-xs font-medium text-[#852E5B] mb-1">
            Free Shipping Threshold (EGP, 0 = disabled)
          </label>
          <input
            type="number"
            min="0"
            value={freeThreshold}
            onChange={(e) => setFreeThreshold(e.target.value)}
            className="w-full px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#852E5B] mb-1">
            Default Fallback Fee (EGP)
          </label>
          <input
            type="number"
            min="0"
            value={defaultFee}
            onChange={(e) => setDefaultFee(e.target.value)}
            className="w-full px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-[#852E5B] mb-1">
            Return / Exchange Window (Days)
          </label>
          <input
            type="number"
            min="0"
            value={returnWindowDays}
            onChange={(e) => setReturnWindowDays(e.target.value)}
            className="w-full px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
          />
        </div>
      </div>

      <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
            <tr>
              <th className="py-3 px-4 text-start font-medium">Governorate</th>
              <th className="py-3 px-4 text-start font-medium">Delivery Fee (EGP)</th>
              <th className="py-3 px-4 text-start font-medium">Estimate (EN)</th>
              <th className="py-3 px-4 text-start font-medium">المدة (AR)</th>
              <th className="py-3 px-4 text-center font-medium">Enabled</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F7D0E1]">
            {EGYPT_GOVERNORATES.map((g) => {
              const row = fees[g.id] || {
                fee: 0,
                daysEn: g.suggestedDaysEn,
                daysAr: g.suggestedDaysAr,
                active: true,
              };
              return (
                <tr key={g.id}>
                  <td className="py-2.5 px-4 font-medium text-[#590D35] whitespace-nowrap">
                    {pickLocalized(lang, g.nameEn, g.nameAr)}
                  </td>
                  <td className="py-2.5 px-4">
                    <input
                      type="number"
                      min="0"
                      value={row.fee}
                      onChange={(e) =>
                        setFees((prev) => ({
                          ...prev,
                          [g.id]: { ...row, fee: Number(e.target.value) },
                        }))
                      }
                      className="w-28 px-2.5 py-1.5 border border-[#F2BCD3] text-sm tabular-nums"
                    />
                  </td>
                  <td className="py-2.5 px-4">
                    <input
                      type="text"
                      value={row.daysEn}
                      onChange={(e) =>
                        setFees((prev) => ({
                          ...prev,
                          [g.id]: { ...row, daysEn: e.target.value },
                        }))
                      }
                      className="w-40 px-2.5 py-1.5 border border-[#F2BCD3] text-xs"
                    />
                  </td>
                  <td className="py-2.5 px-4">
                    <input
                      type="text"
                      dir="rtl"
                      value={row.daysAr}
                      onChange={(e) =>
                        setFees((prev) => ({
                          ...prev,
                          [g.id]: { ...row, daysAr: e.target.value },
                        }))
                      }
                      className="w-36 px-2.5 py-1.5 border border-[#F2BCD3] text-xs"
                    />
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <input
                      type="checkbox"
                      checked={row.active}
                      onChange={(e) =>
                        setFees((prev) => ({
                          ...prev,
                          [g.id]: { ...row, active: e.target.checked },
                        }))
                      }
                      className="accent-[#D81B78]"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
