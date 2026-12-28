import type { Product, Category, Language } from '../../shared/types';
import { formatEGP } from '../../shared/commerce';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';
import { ImageWithFallback } from '../../shared/ImageWithFallback';

interface Props {
  product: Product;
  category?: Category;
  lang: Language;
  onSelect: (productId: string) => void;
}

export function ProductCard({ product, category, lang, onSelect }: Props) {
  const t = STOREFRONT_COPY[lang];
  const name = pickLocalized(lang, product.nameEn, product.nameAr);
  const categoryName = category
    ? pickLocalized(lang, category.nameEn, category.nameAr)
    : '';
  const hasDiscount =
    typeof product.compareAtPrice === 'number' &&
    product.compareAtPrice > product.price;

  const stockNote =
    product.totalStock <= 0
      ? t.outOfStock
      : product.totalStock <= 5
        ? t.lowStock.replace('{n}', String(product.totalStock))
        : t.inStock;

  return (
    <button
      type="button"
      onClick={() => onSelect(product.id)}
      className="group text-start flex flex-col w-full bg-white border border-transparent hover:border-[#F2BCD3] transition-all duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D81B78]"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F8CFE1]">
        <ImageWithFallback
          src={product.images?.[0]}
          alt={name}
          fallbackLabel={name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
      <div className="pt-4 pb-3 px-2 flex flex-col flex-1 justify-between">
        <div>
          <p className="text-xs text-[#A14573] mb-1 truncate">
            {categoryName ? `${categoryName} · ${stockNote}` : stockNote}
          </p>
          <h3 className="text-base font-medium text-[#590D35] leading-snug line-clamp-2 group-hover:text-[#D81B78] transition-colors">
            {name}
          </h3>
        </div>
        <div className="mt-2.5 flex items-baseline gap-2.5 tabular-nums">
          <span className="text-[15px] font-semibold text-[#590D35]">
            {formatEGP(product.price, lang)}
          </span>
          {hasDiscount && (
            <span className="text-xs text-[#A14573] line-through">
              {formatEGP(product.compareAtPrice!, lang)}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
