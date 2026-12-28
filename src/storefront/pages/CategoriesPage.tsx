import { ArrowRight, ArrowLeft } from 'lucide-react';
import type { Category, Language } from '../../shared/types';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';
import { ImageWithFallback } from '../../shared/ImageWithFallback';

interface Props {
  lang: Language;
  categories: Category[];
  onSelectCategory: (categoryId: string) => void;
}

export function CategoriesPage({ lang, categories, onSelectCategory }: Props) {
  const t = STOREFRONT_COPY[lang];
  const ArrowIcon = lang === 'ar' ? ArrowLeft : ArrowRight;
  const activeCategories = categories
    .filter((c) => c.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="pb-6 border-b border-[#F2BCD3] mb-10">
        <h1 className="font-display text-4xl font-semibold text-[#590D35]">
          {t.categoriesTitle}
        </h1>
      </div>

      {activeCategories.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] px-6 py-16 text-center">
          <p className="text-sm text-[#852E5B]">{t.emptyCategories}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
          {activeCategories.map((cat) => {
            const catName = pickLocalized(lang, cat.nameEn, cat.nameAr);
            const catDesc = pickLocalized(lang, cat.descriptionEn, cat.descriptionAr);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => onSelectCategory(cat.id)}
                className="group text-start bg-white border border-[#F2BCD3] hover:border-[#D81B78] transition-colors cursor-pointer overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-[#F8CFE1] overflow-hidden">
                  <ImageWithFallback
                    src={cat.imageUrl}
                    alt={catName}
                    fallbackLabel={catName}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-4 flex items-center justify-between gap-2 flex-1">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#590D35] truncate">{catName}</p>
                    {catDesc && (
                      <p className="text-xs text-[#852E5B] line-clamp-1 mt-0.5">{catDesc}</p>
                    )}
                  </div>
                  <ArrowIcon className="w-4 h-4 text-[#A14573] group-hover:text-[#D81B78] shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
