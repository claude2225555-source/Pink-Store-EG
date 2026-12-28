import { useState, type FormEvent } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Plus, Trash2 } from 'lucide-react';
import { db } from '../../shared/firebase';
import type { Coupon, CouponType, Language } from '../../shared/types';
import { formatEGP } from '../../shared/commerce';

interface Props {
  lang: Language;
  coupons: Coupon[];
}

export function CouponsView({ lang, coupons }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState('');
  const [type, setType] = useState<CouponType>('percentage');
  const [value, setValue] = useState('10');
  const [minOrderAmount, setMinOrderAmount] = useState('0');
  const [maxDiscount, setMaxDiscount] = useState('');
  const [usageLimit, setUsageLimit] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_\-]/g, '');
    if (cleanCode.length < 2) {
      setError('Coupon code must contain at least 2 alphanumeric characters.');
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, unknown> = {
        code: cleanCode,
        type,
        value: Number(value),
        minOrderAmount: Math.max(0, Number(minOrderAmount) || 0),
        usageLimit: Math.max(0, Math.floor(Number(usageLimit) || 0)),
        usedCount: 0,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (maxDiscount.trim() && Number(maxDiscount) > 0) {
        payload.maxDiscount = Number(maxDiscount);
      }
      if (expiresAt.trim()) {
        payload.expiresAt = expiresAt.trim();
      }
      await setDoc(doc(db, 'coupons', cleanCode), payload);
      setCode('');
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save coupon.');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (coupon: Coupon) => {
    await setDoc(
      doc(db, 'coupons', coupon.id),
      { ...coupon, active: !coupon.active, updatedAt: serverTimestamp() },
      { merge: true },
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-[#590D35]">
          {lang === 'ar' ? 'كوبونات الخصم' : 'Discount Coupons'}
        </h1>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'كوبون جديد' : 'Create Coupon'}</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="bg-white border border-[#F2BCD3] p-6 space-y-4">
          {error && <p className="text-xs text-[#B42318]">{error}</p>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <input
              type="text"
              required
              placeholder="Code (e.g. WELCOME10)"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="px-3 py-2 border border-[#F2BCD3] text-sm font-mono uppercase"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value as CouponType)}
              className="px-3 py-2 border border-[#F2BCD3] bg-white text-sm"
            >
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed Amount (EGP)</option>
            </select>
            <input
              type="number"
              required
              min="1"
              max={type === 'percentage' ? 100 : 100000}
              placeholder="Discount value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
            />
            <input
              type="number"
              min="0"
              placeholder="Min order (EGP)"
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
            />
            <input
              type="number"
              min="0"
              placeholder="Max discount cap (optional)"
              value={maxDiscount}
              onChange={(e) => setMaxDiscount(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
            />
            <input
              type="number"
              min="0"
              placeholder="Usage limit (0 = unlimited)"
              value={usageLimit}
              onChange={(e) => setUsageLimit(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
            />
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border border-[#F2BCD3] text-sm cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 bg-[#D81B78] text-white text-sm font-medium cursor-pointer">
              {saving ? 'Saving...' : 'Save Coupon'}
            </button>
          </div>
        </form>
      )}

      {coupons.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-12 text-center text-sm text-[#852E5B]">
          {lang === 'ar' ? 'لا توجد كوبونات خصم بعد.' : 'No discount coupons created yet.'}
        </div>
      ) : (
        <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
              <tr>
                <th className="py-3 px-4 text-start font-medium">Code</th>
                <th className="py-3 px-4 text-start font-medium">Discount</th>
                <th className="py-3 px-4 text-end font-medium">Min Order</th>
                <th className="py-3 px-4 text-end font-medium">Used</th>
                <th className="py-3 px-4 text-start font-medium">Status</th>
                <th className="py-3 px-4 text-end font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7D0E1]">
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4 font-mono font-semibold text-[#590D35]">{c.code}</td>
                  <td className="py-3 px-4">
                    {c.type === 'percentage' ? `${c.value}%` : formatEGP(c.value, lang)}
                  </td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums">{formatEGP(c.minOrderAmount, lang)}</td>
                  <td className="py-3 px-4 text-end font-mono tabular-nums">
                    {c.usedCount} / {c.usageLimit > 0 ? c.usageLimit : '∞'}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => toggleActive(c)}
                      className="text-xs font-medium text-[#D81B78] hover:underline cursor-pointer"
                    >
                      {c.active ? 'Active' : 'Paused'}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-end">
                    <button
                      type="button"
                      onClick={() => deleteDoc(doc(db, 'coupons', c.id))}
                      aria-label={`Delete ${c.code}`}
                      className="p-1.5 text-[#852E5B] hover:text-[#B42318] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
