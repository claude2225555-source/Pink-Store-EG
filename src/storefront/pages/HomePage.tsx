import { ArrowRight, ArrowLeft } from 'lucide-react';
import type { Banner, Category, Language, Product } from '../../shared/types';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';
import { ImageWithFallback } from '../../shared/ImageWithFallback';
import { ProductCard } from '../components/ProductCard';
import type { StorefrontRoute } from '../components/Header';

import heroPinkBoutique from '../../assets/images/hero_pink_boutique_1798419338659.jpg';

const DEFAULT_HERO_IMAGE = heroPinkBoutique;

interface Props {
  lang: Language;
  banners: Banner[];
  categories: Category[];
  products: Product[];
  loading: boolean;
  onNavigate: (route: StorefrontRoute) => void;
}

export function HomePage({ lang, banners, categories, products, loading, onNavigate }: Props) {
  const t = STOREFRONT_COPY[lang];
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;

  const heroBanner = banners.find((b) => b.placement === 'hero' && b.active);
  const activeCategories = categories
    .filter((c) => c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const activeProducts = products.filter((p) => p.active);
  const featured = activeProducts.filter((p) => p.featured).slice(0, 6);
  const newArrivals = activeProducts.filter((p) => p.isNewArrival).slice(0, 6);
  const displayedNew = newArrivals.length > 0 ? newArrivals : activeProducts.slice(0, 6);

  const categoryById = new Map(categories.map((c) => [c.id, c]));

  const heroTitle = heroBanner
    ? pickLocalized(lang, heroBanner.titleEn, heroBanner.titleAr)
    : t.brand;
  const heroSubtitle = heroBanner
    ? pickLocalized(lang, heroBanner.subtitleEn, heroBanner.subtitleAr)
    : '';
  const heroCta = heroBanner
    ? pickLocalized(lang, heroBanner.ctaLabelEn, heroBanner.ctaLabelAr) || t.navShop
    : t.navShop;
  const heroImage = heroBanner?.imageUrl || DEFAULT_HERO_IMAGE;

  return (
    <div>
      {/* Minimal Split Hero — Signature Pink Boutique Identity */}
      <section className="bg-[#FCE4EE] border-b border-[#F2BCD3] overflow-hidden">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 px-6 sm:px-10 lg:ps-16 xl:ps-24 lg:pe-12 py-16 sm:py-24 lg:py-28 flex flex-col justify-center items-start bg-gradient-to-br from-[#FFD1E6] via-[#FCE4EE] to-[#FFF0F6]">
            <div className="w-12 h-1 bg-[#D81B78] mb-6" aria-hidden="true" />
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-[#590D35] tracking-tight leading-[1.08] mb-6">
              {heroTitle}
            </h1>
            {heroSubtitle && (
              <p className="text-sm sm:text-base text-[#852E5B] leading-relaxed max-w-md mb-8">
                {heroSubtitle}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate({ page: 'shop' })}
                className="inline-flex items-center gap-2.5 px-7 py-3 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] transition-colors cursor-pointer"
              >
                <span>{heroCta}</span>
                <ArrowIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'shop', filter: 'new' })}
                className="px-7 py-3 bg-white border border-[#F48FB9] text-[#B81264] text-sm font-medium hover:bg-[#FAD4E5] hover:border-[#D81B78] transition-colors cursor-pointer"
              >
                {t.navNew}
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 min-h-[320px] sm:min-h-[420px] lg:min-h-[560px] bg-[#F8CFE1] overflow-hidden">
            <ImageWithFallback
              src={heroImage}
              alt={heroTitle}
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 sm:pt-20">
        <div className="flex items-end justify-between gap-4 pb-5 border-b border-[#F2BCD3] mb-8">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#590D35]">
            {t.categoriesTitle}
          </h2>
          {activeCategories.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'categories' })}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#852E5B] hover:text-[#D81B78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.categoriesTitle}</span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          )}
        </div>

        {activeCategories.length === 0 ? (
          <div className="bg-white border border-[#F2BCD3] px-6 py-12 text-center">
            <p className="text-sm text-[#852E5B]">{t.emptyCategories}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {activeCategories.slice(0, 8).map((cat) => {
              const catName = pickLocalized(lang, cat.nameEn, cat.nameAr);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigate({ page: 'shop', categoryId: cat.id })}
                  className="group text-start bg-white border border-[#F2BCD3] hover:border-[#D81B78] transition-colors cursor-pointer overflow-hidden"
                >
                  <div className="aspect-[4/3] w-full bg-[#F8CFE1] overflow-hidden">
                    <ImageWithFallback
                      src={cat.imageUrl}
                      alt={catName}
                      fallbackLabel={catName}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-4 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#590D35] truncate">
                      {catName}
                    </span>
                    <ArrowIcon className="w-4 h-4 text-[#A14573] group-hover:text-[#D81B78] shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* New Arrivals */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex items-end justify-between gap-4 pb-5 border-b border-[#F2BCD3] mb-8">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#590D35]">
            {t.newArrivalsTitle}
          </h2>
          {displayedNew.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'new' })}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#852E5B] hover:text-[#D81B78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.navShop}</span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {[0, 1, 2].map((i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[3/4] bg-[#F8CFE1] w-full mb-4" />
                <div className="h-3 bg-[#F8CFE1] w-1/3 mb-2" />
                <div className="h-4 bg-[#F8CFE1] w-3/4 mb-2" />
                <div className="h-4 bg-[#F8CFE1] w-1/4" />
              </div>
            ))}
          </div>
        ) : displayedNew.length === 0 ? (
          <div className="bg-white border border-[#F2BCD3] px-6 py-12 text-center">
            <p className="text-sm text-[#852E5B]">{t.emptyProducts}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {displayedNew.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                category={categoryById.get(p.categoryId)}
                lang={lang}
                onSelect={(id) => onNavigate({ page: 'product', productId: id })}
              />
            ))}
          </div>
        )}
      </section>

      {/* Featured (shown only when real featured products exist) */}
      {featured.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16 sm:pb-20">
          <div className="flex items-end justify-between gap-4 pb-5 border-b border-[#F2BCD3] mb-8">
            <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#590D35]">
              {t.featuredTitle}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop', filter: 'featured' })}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#852E5B] hover:text-[#D81B78] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t.navShop}</span>
              <ArrowIcon className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {featured.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                category={categoryById.get(p.categoryId)}
                lang={lang}
                onSelect={(id) => onNavigate({ page: 'product', productId: id })}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
