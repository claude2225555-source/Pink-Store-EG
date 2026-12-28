import { useState } from 'react';
import { ShoppingBag, User, Menu, X } from 'lucide-react';
import type { Language } from '../../shared/types';
import { STOREFRONT_COPY } from '../../shared/i18n';

export const STORE_LOGO_URL = '/assets/aistudio/image_98bdcf9b.png';

export type StorefrontRoute =
  | { page: 'home' }
  | { page: 'shop'; categoryId?: string; filter?: 'new' | 'featured' }
  | { page: 'categories' }
  | { page: 'contact' }
  | { page: 'product'; productId: string }
  | { page: 'checkout' }
  | { page: 'order-success'; orderNumber: string; phone: string; total: number }
  | { page: 'track' }
  | { page: 'account' }
  | { page: 'policy'; kind: 'shipping' | 'returns' | 'privacy' };

interface Props {
  lang: Language;
  onToggleLang: () => void;
  route: StorefrontRoute;
  onNavigate: (route: StorefrontRoute) => void;
  cartCount: number;
  onOpenCart: () => void;
  announcement?: string;
}

export function Header({
  lang,
  onToggleLang,
  route,
  onNavigate,
  cartCount,
  onOpenCart,
  announcement,
}: Props) {
  const t = STOREFRONT_COPY[lang];
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { label: string; target: StorefrontRoute; active: boolean }[] = [
    {
      label: t.navShop,
      target: { page: 'shop' },
      active: route.page === 'shop' && !route.filter && !route.categoryId,
    },
    {
      label: t.navNew,
      target: { page: 'shop', filter: 'new' },
      active: route.page === 'shop' && route.filter === 'new',
    },
    {
      label: t.navCategories,
      target: { page: 'categories' },
      active: route.page === 'categories',
    },
    {
      label: t.navContact,
      target: { page: 'contact' },
      active: route.page === 'contact',
    },
    {
      label: t.navTrack,
      target: { page: 'track' },
      active: route.page === 'track',
    },
  ];

  const handleNav = (target: StorefrontRoute) => {
    setMobileOpen(false);
    onNavigate(target);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FFE8F2] border-b border-[#F2BCD3]">
      {announcement && announcement.trim().length > 0 && (
        <div className="bg-[#D81B78] text-white text-xs text-center py-2 px-4 tracking-wide">
          {announcement}
        </div>
      )}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 sm:h-[72px] flex items-center justify-between gap-2 sm:gap-6">
        {/* Official Uploaded PINK Logo + Brand Name */}
        <button
          type="button"
          onClick={() => handleNav({ page: 'home' })}
          className="inline-flex items-center gap-2.5 sm:gap-3 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D81B78] focus-visible:outline-offset-4"
        >
          <img
            src={STORE_LOGO_URL}
            alt="PINK"
            className="w-10 h-10 sm:w-11 sm:h-11 object-contain shrink-0"
          />
          <span className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#590D35] whitespace-nowrap">
            {t.brand}
          </span>
        </button>

        {/* Primary Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#852E5B]"
        >
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                item.active
                  ? 'text-[#B81264] border-[#D81B78]'
                  : 'border-transparent hover:text-[#B81264] hover:border-[#F48FB9]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        {/* Controls: Language, Account icon, Bag */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'en' ? 'Switch to Arabic' : 'Switch to English'}
            className="px-2 sm:px-2.5 py-1.5 text-xs font-medium bg-white text-[#852E5B] hover:text-[#B81264] border border-[#F2BCD3] hover:border-[#D81B78] hover:bg-[#FAD4E5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {lang === 'en' ? 'العربية' : 'EN'}
          </button>

          <button
            type="button"
            onClick={() => handleNav({ page: 'account' })}
            aria-label={t.navAccount}
            title={t.navAccount}
            className={`hidden sm:inline-flex items-center justify-center p-2 border transition-colors cursor-pointer shrink-0 ${
              route.page === 'account'
                ? 'border-[#D81B78] bg-[#FAD4E5] text-[#B81264]'
                : 'bg-white border-[#F2BCD3] text-[#852E5B] hover:text-[#B81264] hover:border-[#D81B78] hover:bg-[#FAD4E5]'
            }`}
          >
            <User className="w-4 h-4" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`${t.navBag} (${cartCount})`}
            className="inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 bg-[#D81B78] text-white text-xs sm:text-sm font-medium hover:bg-[#B81264] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={1.7} />
            <span className="hidden sm:inline">{t.navBag}</span>
            <span className="tabular-nums opacity-95">({cartCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="lg:hidden p-1.5 text-[#590D35] hover:text-[#D81B78] transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="lg:hidden border-t border-[#F2BCD3] bg-[#FFF2F8] px-4 py-2 flex flex-col"
        >
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => handleNav(item.target)}
              className={`text-start py-3 px-2 text-sm font-medium cursor-pointer border-b border-[#F7D0E1] ${
                item.active ? 'text-[#D81B78]' : 'text-[#590D35]'
              }`}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => handleNav({ page: 'account' })}
            className={`text-start py-3 px-2 text-sm font-medium cursor-pointer ${
              route.page === 'account' ? 'text-[#D81B78]' : 'text-[#590D35]'
            }`}
          >
            {t.navAccount}
          </button>
        </nav>
      )}
    </header>
  );
}
