import { X, Plus, Minus, Trash2 } from 'lucide-react';
import type { CartItem, Language } from '../../shared/types';
import { formatEGP } from '../../shared/commerce';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';
import { ImageWithFallback } from '../../shared/ImageWithFallback';

interface Props {
  open: boolean;
  onClose: () => void;
  lang: Language;
  items: CartItem[];
  freeShippingThreshold: number;
  onUpdateQty: (key: string, nextQty: number) => void;
  onRemoveItem: (key: string) => void;
  onCheckout: () => void;
}

export function CartDrawer({
  open,
  onClose,
  lang,
  items,
  freeShippingThreshold,
  onUpdateQty,
  onRemoveItem,
  onCheckout,
}: Props) {
  if (!open) return null;
  const t = STOREFRONT_COPY[lang];
  const subtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const remaining = freeShippingThreshold > 0 ? Math.max(0, freeShippingThreshold - subtotal) : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={t.bagTitle}>
      <button
        type="button"
        aria-label="Close bag overlay"
        onClick={onClose}
        className="fixed inset-0 bg-black/35 cursor-pointer"
      />
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-s border-[#F2BCD3]">
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#F2BCD3]">
          <h2 className="text-lg font-semibold text-[#590D35]">
            {t.bagTitle} <span className="text-[#A14573] font-normal tabular-nums">({items.reduce((s, i) => s + i.quantity, 0)})</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bag"
            className="p-2 text-[#852E5B] hover:text-[#590D35] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {freeShippingThreshold > 0 && items.length > 0 && (
          <div className="px-6 py-3 bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
            {remaining === 0 ? (
              <span className="text-[#B81264] font-medium">{t.freeShippingUnlocked}</span>
            ) : (
              <span>
                {lang === 'ar'
                  ? `أضيفي بقيمة ${formatEGP(remaining, lang)} للحصول على شحن مجاني.`
                  : `Add ${formatEGP(remaining, lang)} more to unlock free delivery.`}
              </span>
            )}
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-[#852E5B] mb-6">{t.bagEmpty}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 border border-[#D81B78] text-sm font-medium text-[#B81264] hover:bg-[#D81B78] hover:text-white transition-colors cursor-pointer"
              >
                {t.continueShopping}
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-[#F7D0E1]">
              {items.map((item) => {
                const name = pickLocalized(lang, item.nameEn, item.nameAr);
                return (
                  <li key={item.key} className="py-4 flex gap-4">
                    <ImageWithFallback
                      src={item.imageUrl}
                      alt={name}
                      fallbackLabel={name}
                      className="w-20 h-24 object-cover shrink-0 bg-[#F8CFE1]"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-medium text-[#590D35] leading-snug line-clamp-2">
                            {name}
                          </p>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.key)}
                            aria-label={`Remove ${name}`}
                            className="p-1 text-[#A14573] hover:text-[#B42318] shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[#A14573] mt-1">
                          {item.size} · {item.color}
                        </p>
                      </div>
                      <div className="flex items-center justify-between mt-3">
                        <div className="inline-flex items-center border border-[#F2BCD3]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, item.quantity - 1)}
                            aria-label={`Decrease quantity for ${name}`}
                            className="p-1.5 text-[#852E5B] hover:text-[#590D35] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-medium tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateQty(item.key, Math.min(item.maxStock, item.quantity + 1))
                            }
                            disabled={item.quantity >= item.maxStock}
                            aria-label={`Increase quantity for ${name}`}
                            className="p-1.5 text-[#852E5B] hover:text-[#590D35] disabled:opacity-40 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <span className="text-sm font-semibold text-[#590D35] tabular-nums">
                          {formatEGP(item.unitPrice * item.quantity, lang)}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-[#F2BCD3] bg-[#FCE4EE]">
            <div className="flex items-center justify-between mb-4">
              <span className="text-sm text-[#852E5B]">{t.subtotal}</span>
              <span className="text-base font-semibold text-[#590D35] tabular-nums">
                {formatEGP(subtotal, lang)}
              </span>
            </div>
            <button
              type="button"
              onClick={onCheckout}
              className="w-full py-3 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] transition-colors cursor-pointer"
            >
              {t.proceedCheckout}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
