import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { Category, Language, Product } from '../../shared/types';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';
import { ProductCard } from '../components/ProductCard';

interface Props {
  lang: Language;
  products: Product[];
  categories: Category[];
  loading: boolean;
  initialCategoryId?: string;
  initialFilter?: 'new' | 'featured';
  onSelectProduct: (id: string) => void;
}

export function CatalogPage({
  lang,
  products,
  categories,
  loading,
  initialCategoryId,
  initialFilter,
  onSelectProduct,
}: Props) {
  const t = STOREFRONT_COPY[lang];
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState(initialCategoryId || '');
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'price-asc' | 'price-desc'>('newest');

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products]);
  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const allSizes = useMemo(() => {
    const s = new Set<string>();
    activeProducts.forEach((p) => p.sizes?.forEach((sz) => s.add(sz)));
    return Array.from(s);
  }, [activeProducts]);

  const allColors = useMemo(() => {
    const s = new Set<string>();
    activeProducts.forEach((p) =>
      p.colors?.forEach((c) => {
        if (c?.nameEn) s.add(c.nameEn);
      }),
    );
    return Array.from(s);
  }, [activeProducts]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = activeProducts.filter((p) => {
      if (initialFilter === 'new' && !p.isNewArrival) return false;
      if (initialFilter === 'featured' && !p.featured) return false;
      if (categoryId && p.categoryId !== categoryId) return false;
      if (selectedSize && !p.sizes?.includes(selectedSize)) return false;
      if (
        selectedColor &&
        !p.colors?.some((c) => c.nameEn.toLowerCase() === selectedColor.toLowerCase())
      ) {
        return false;
      }
      if (inStockOnly && p.totalStock <= 0) return false;
      if (q) {
        const hay = `${p.nameEn} ${p.nameAr} ${p.sku || ''} ${p.descriptionEn || ''} ${p.descriptionAr || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    return sorted;
  }, [activeProducts, search, categoryId, selectedSize, selectedColor, inStockOnly, sortBy, initialFilter]);

  const hasFilters = Boolean(search || categoryId || selectedSize || selectedColor || inStockOnly);
  const title =
    initialFilter === 'new'
      ? t.newArrivalsTitle
      : initialFilter === 'featured'
        ? t.featuredTitle
        : t.navShop;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#F2BCD3] mb-8">
        <div>
          <h1 className="font-display text-4xl font-semibold text-[#590D35]">
            {title}
          </h1>
          <p className="text-sm text-[#A14573] mt-1 tabular-nums">
            {filtered.length} {t.productsCount}
          </p>
        </div>
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-[#A14573] absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            aria-label={t.searchPlaceholder}
            className="w-full ps-9 pe-3 py-2.5 bg-white border border-[#F2BCD3] text-sm text-[#590D35] placeholder:text-[#A9507C] focus:outline-none focus:border-[#D81B78]"
          />
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center gap-3 pb-8 mb-8 border-b border-[#F7D0E1]">
        <select
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          aria-label={t.allCategories}
          className="px-3 py-2 bg-white border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
        >
          <option value="">{t.allCategories}</option>
          {categories
            .filter((c) => c.active)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {pickLocalized(lang, c.nameEn, c.nameAr)}
              </option>
            ))}
        </select>

        {allSizes.length > 0 && (
          <select
            value={selectedSize}
            onChange={(e) => setSelectedSize(e.target.value)}
            aria-label={t.allSizes}
            className="px-3 py-2 bg-white border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
          >
            <option value="">{t.allSizes}</option>
            {allSizes.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>
        )}

        {allColors.length > 0 && (
          <select
            value={selectedColor}
            onChange={(e) => setSelectedColor(e.target.value)}
            aria-label={t.allColors}
            className="px-3 py-2 bg-white border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
          >
            <option value="">{t.allColors}</option>
            {allColors.map((col) => (
              <option key={col} value={col}>
                {col}
              </option>
            ))}
          </select>
        )}

        <label className="inline-flex items-center gap-2 text-sm text-[#852E5B] px-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="accent-[#D81B78]"
          />
          <span>{t.inStockOnly}</span>
        </label>

        <div className="ms-auto flex items-center gap-3">
          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryId('');
                setSelectedSize('');
                setSelectedColor('');
                setInStockOnly(false);
              }}
              className="text-xs font-medium text-[#D81B78] hover:underline cursor-pointer"
            >
              {t.clearFilters}
            </button>
          )}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'newest' | 'price-asc' | 'price-desc')}
            aria-label="Sort products"
            className="px-3 py-2 bg-white border border-[#F2BCD3] text-sm text-[#590D35] focus:outline-none focus:border-[#D81B78]"
          >
            <option value="newest">{t.sortNewest}</option>
            <option value="price-asc">{t.sortPriceAsc}</option>
            <option value="price-desc">{t.sortPriceDesc}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-[3/4] bg-[#F8CFE1] w-full mb-3" />
              <div className="h-3 bg-[#F8CFE1] w-1/3 mb-2" />
              <div className="h-4 bg-[#F8CFE1] w-3/4" />
            </div>
          ))}
        </div>
      ) : activeProducts.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] px-6 py-16 text-center">
          <p className="text-sm text-[#852E5B]">{t.emptyProducts}</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-12 text-center">
          <p className="text-sm text-[#852E5B] mb-4">{t.noMatchingProducts}</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCategoryId('');
              setSelectedSize('');
              setSelectedColor('');
              setInStockOnly(false);
            }}
            className="px-5 py-2 border border-[#D81B78] text-sm font-medium text-[#B81264] hover:bg-[#D81B78] hover:text-white transition-colors cursor-pointer"
          >
            {t.clearFilters}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {filtered.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              category={categoryById.get(product.categoryId)}
              lang={lang}
              onSelect={onSelectProduct}
            />
          ))}
        </div>
      )}
    </div>
  );
}
