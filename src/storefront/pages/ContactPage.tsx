import type { Language, StoreSettings } from '../../shared/types';
import { STOREFRONT_COPY } from '../../shared/i18n';

interface Props {
  lang: Language;
  settings: StoreSettings | null;
}

export function ContactPage({ lang, settings }: Props) {
  const t = STOREFRONT_COPY[lang];
  const entries = [
    { label: t.contactPhone, value: settings?.contactPhone },
    { label: t.contactWhatsapp, value: settings?.whatsappNumber },
    { label: t.contactEmail, value: settings?.contactEmail },
    { label: t.contactInstagram, value: settings?.instagramHandle },
  ].filter((entry) => Boolean(entry.value && entry.value.trim().length > 0));

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
      <div className="pb-6 border-b border-[#F2BCD3] mb-8">
        <h1 className="font-display text-4xl font-semibold text-[#590D35]">
          {t.contactTitle}
        </h1>
      </div>

      {entries.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] px-6 py-14 text-center">
          <p className="text-sm text-[#852E5B]">{t.emptyContact}</p>
        </div>
      ) : (
        <div className="bg-white border border-[#F2BCD3] divide-y divide-[#F7D0E1]">
          {entries.map((entry) => (
            <div
              key={entry.label}
              className="px-6 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 text-sm"
            >
              <span className="font-medium text-[#590D35]">{entry.label}</span>
              <span className="text-[#852E5B] tabular-nums">{entry.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
