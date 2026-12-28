import { MessageCircle } from 'lucide-react';
import type { Language } from '../../shared/types';
import { buildWhatsAppLink } from '../../shared/commerce';

interface Props {
  whatsappNumber?: string;
  lang: Language;
}

export function WhatsAppFloat({ whatsappNumber, lang }: Props) {
  const href = buildWhatsAppLink(
    whatsappNumber,
    lang === 'ar'
      ? 'مرحباً Pink Store EG، أود الاستفسار عن منتج.'
      : 'Hello Pink Store EG, I have a question about a product.',
  );

  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={lang === 'ar' ? 'تواصل عبر واتساب' : 'Contact on WhatsApp'}
      className="fixed bottom-20 md:bottom-6 end-4 sm:end-6 z-40 inline-flex items-center gap-2 px-4 py-3 bg-[#D81B78] text-white text-xs font-medium shadow-md border border-[#B81264] hover:bg-[#B81264] hover:border-[#B81264] transition-colors print:hidden"
    >
      <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.8} />
      <span className="hidden sm:inline">
        {lang === 'ar' ? 'واتساب' : 'WhatsApp'}
      </span>
    </a>
  );
}
