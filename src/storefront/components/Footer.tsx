import type { Language, StoreSettings } from '../../shared/types';
import { STOREFRONT_COPY } from '../../shared/i18n';
import { STORE_LOGO_URL, type StorefrontRoute } from './Header';

interface Props {
  lang: Language;
  settings: StoreSettings | null;
  onNavigate: (route: StorefrontRoute) => void;
}

export function Footer({ lang, settings, onNavigate }: Props) {
  const t = STOREFRONT_COPY[lang];
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#FFE8F2] border-t border-[#F2BCD3] mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10">
          {/* Official Uploaded PINK Logo + Brand */}
          <div className="md:col-span-2 flex flex-col items-start gap-4">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="inline-flex items-center gap-4 cursor-pointer"
            >
              <img
                src={STORE_LOGO_URL}
                alt="PINK"
                className="w-14 h-14 sm:w-16 sm:h-16 object-contain shrink-0"
              />
              <span className="font-display text-2xl font-semibold text-[#590D35]">
                {t.brand}
              </span>
            </button>
            {(settings?.contactPhone || settings?.contactEmail || settings?.instagramHandle) && (
              <div className="space-y-1 text-xs text-[#852E5B]">
                {settings.contactPhone && <p className="tabular-nums">{settings.contactPhone}</p>}
                {settings.contactEmail && <p>{settings.contactEmail}</p>}
                {settings.instagramHandle && <p>{settings.instagramHandle}</p>}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#590D35] mb-4">
              {t.footerShop}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#852E5B]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.navShop}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', filter: 'new' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.navNew}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'categories' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.navCategories}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'contact' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.navContact}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'track' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.navTrack}
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#590D35] mb-4">
              {t.footerPolicies}
            </h3>
            <ul className="space-y-2.5 text-sm text-[#852E5B]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'policy', kind: 'shipping' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.shippingPolicy}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'policy', kind: 'returns' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.returnPolicy}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'policy', kind: 'privacy' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.privacyPolicy}
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigate({ page: 'account' })}
                  className="hover:text-[#D81B78] transition-colors cursor-pointer"
                >
                  {t.navAccount}
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-[#F7D0E1] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#A14573]">
          <p>
            © {year} {t.brand}. {t.rightsReserved}
          </p>
          <p>{lang === 'ar' ? 'ج.م · الدفع عند الاستلام' : 'EGP · Cash on Delivery'}</p>
        </div>
      </div>
    </footer>
  );
}
