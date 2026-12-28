import { CheckCircle2, MessageCircle } from 'lucide-react';
import type { Language } from '../../shared/types';
import { buildWhatsAppLink, formatEGP } from '../../shared/commerce';
import { STOREFRONT_COPY } from '../../shared/i18n';

interface Props {
  lang: Language;
  orderNumber: string;
  phone: string;
  total: number;
  whatsappNumber?: string;
  onTrack: () => void;
  onContinue: () => void;
}

export function OrderSuccessPage({
  lang,
  orderNumber,
  phone,
  total,
  whatsappNumber,
  onTrack,
  onContinue,
}: Props) {
  const t = STOREFRONT_COPY[lang];
  const whatsappUrl = buildWhatsAppLink(
    whatsappNumber,
    lang === 'ar'
      ? `مرحباً Pink Store EG، أود متابعة طلبي رقم ${orderNumber} بإجمالي ${formatEGP(total, lang)}.`
      : `Hello Pink Store EG, I would like to follow up on my order ${orderNumber} (${formatEGP(total, lang)}).`,
  );
  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-20">
      <div className="bg-white border border-[#F2BCD3] p-8 sm:p-12 text-center">
        <CheckCircle2 className="w-12 h-12 text-[#D81B78] mx-auto mb-5" strokeWidth={1.5} />
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#590D35] mb-3">
          {t.orderSuccessTitle}
        </h1>
        <p className="text-sm text-[#852E5B] leading-relaxed mb-8">
          {t.orderSuccessBody}
        </p>

        <div className="bg-[#FCE4EE] border border-[#F2BCD3] p-5 text-start space-y-2.5 text-sm mb-8">
          <div className="flex justify-between">
            <span className="text-[#852E5B]">{t.orderNumberLabel}</span>
            <span className="font-mono font-semibold text-[#590D35]">{orderNumber}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#852E5B]">{t.phone}</span>
            <span className="tabular-nums text-[#590D35]">{phone}</span>
          </div>
          <div className="flex justify-between pt-2.5 border-t border-[#F2BCD3]">
            <span className="text-[#852E5B]">{t.total} ({t.codTitle})</span>
            <span className="font-semibold text-[#590D35] tabular-nums">{formatEGP(total, lang)}</span>
          </div>
        </div>

        <p className="text-xs text-[#A14573] mb-8">{t.saveOrderNote}</p>

        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={onTrack}
            className="px-6 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
          >
            {t.navTrack}
          </button>
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264]"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>{lang === 'ar' ? 'تأكيد عبر واتساب' : 'Confirm on WhatsApp'}</span>
            </a>
          )}
          <button
            type="button"
            onClick={onContinue}
            className="px-6 py-2.5 border border-[#D81B78] text-[#B81264] text-sm font-medium hover:bg-[#D81B78] hover:text-white cursor-pointer"
          >
            {t.continueShopping}
          </button>
        </div>
      </div>
    </div>
  );
}
