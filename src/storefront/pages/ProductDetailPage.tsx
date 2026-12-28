import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { ArrowLeft, ArrowRight, Minus, Plus, Check } from 'lucide-react';
import { db } from '../../shared/firebase';
import type { CartItem, Category, InventoryRecord, Language, Product } from '../../shared/types';
import { formatEGP, makeVariantKey } from '../../shared/commerce';
import { STOREFRONT_COPY, pickLocalized } from '../../shared/i18n';
import { ImageWithFallback } from '../../shared/ImageWithFallback';

interface Props {
  productId: string;
  products: Product[];
  categories: Category[];
  lang: Language;
  onBack: () => void;
  onAddToCart: (item: CartItem) => void;
}

export function ProductDetailPage({
  productId,
  products,
  categories,
  lang,
  onBack,
  onAddToCart,
}: Props) {
  const t = STOREFRONT_COPY[lang];
  const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;
  const product = products.find((p) => p.id === productId);
  const category = product ? categories.find((c) => c.id === product.categoryId) : undefined;

  const [inventory, setInventory] = useState<InventoryRecord | null>(null);
  const [selectedImage, setSelectedImage] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [selectedColor, setSelectedColor] = useState('');
  const [qty, setQty] = useState(1);
  const [addedFeedback, setAddedFeedback] = useState(false);

  useEffect(() => {
    setSelectedImage(0);
    setQty(1);
    setAddedFeedback(false);
    if (product) {
      setSelectedSize(product.sizes?.[0] || 'One Size');
      setSelectedColor(product.colors?.[0]?.nameEn || 'Default');
    }
  }, [product?.id]);

  useEffect(() => {
    let active = true;
    async function loadInventory() {
      try {
        const snap = await getDoc(doc(db, 'inventory', productId));
        if (active && snap.exists()) {
          setInventory({ id: snap.id, ...(snap.data() as Omit<InventoryRecord, 'id'>) });
        }
      } catch {
        // Fallback to aggregate product.totalStock
      }
    }
    loadInventory();
    return () => {
      active = false;
    };
  }, [productId]);

  if (!product) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
        <p className="text-sm text-[#852E5B] mb-6">{t.noMatchingProducts}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2.5 border border-[#D81B78] text-sm font-medium text-[#B81264] hover:bg-[#D81B78] hover:text-white transition-colors cursor-pointer"
        >
          {t.backToShop}
        </button>
      </div>
    );
  }

  const name = pickLocalized(lang, product.nameEn, product.nameAr);
  const description = pickLocalized(lang, product.descriptionEn, product.descriptionAr);
  const categoryName = category ? pickLocalized(lang, category.nameEn, category.nameAr) : '';

  const matchedVariant = inventory?.variants?.find(
    (v) =>
      v.size.toLowerCase() === selectedSize.toLowerCase() &&
      v.color.toLowerCase() === selectedColor.toLowerCase(),
  );
  const availableStock = matchedVariant ? matchedVariant.stock : product.totalStock;
  const activeColorObj = product.colors?.find((c) => c.nameEn === selectedColor);
  const images = product.images?.length ? product.images : [''];
  const canAdd = availableStock > 0 && qty <= availableStock;

  const handleAdd = () => {
    if (!canAdd) return;
    onAddToCart({
      key: `${product.id}__${makeVariantKey(selectedSize, selectedColor)}`,
      productId: product.id,
      nameEn: product.nameEn,
      nameAr: product.nameAr,
      imageUrl: images[0] || '',
      size: selectedSize || 'One Size',
      color: selectedColor || 'Default',
      colorHex: activeColorObj?.hex || '#F48FB9',
      sku: matchedVariant?.sku || product.sku || '',
      unitPrice: product.price,
      quantity: qty,
      maxStock: availableStock,
    });
    setAddedFeedback(true);
    window.setTimeout(() => setAddedFeedback(false), 1800);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-28 md:pb-16">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-[#852E5B] hover:text-[#590D35] mb-8 cursor-pointer"
      >
        <BackIcon className="w-4 h-4" />
        <span>{t.backToShop}</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        {/* Multi-Image Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="aspect-[3/4] w-full bg-[#F8CFE1] overflow-hidden border border-[#F2BCD3]">
            <ImageWithFallback
              src={images[selectedImage]}
              alt={name}
              fallbackLabel={name}
              className="w-full h-full object-cover"
            />
          </div>
          {images.length > 1 && (
            <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
              {images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => setSelectedImage(idx)}
                  aria-label={`View image ${idx + 1}`}
                  className={`aspect-[3/4] overflow-hidden border cursor-pointer ${
                    idx === selectedImage ? 'border-[#D81B78]' : 'border-[#F2BCD3] hover:border-[#EC9FC0]'
                  }`}
                >
                  <ImageWithFallback
                    src={img}
                    alt={`${name} ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Contiguous Sticky Purchase Module */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 bg-white border border-[#F2BCD3] p-6 sm:p-8 space-y-6">
          <div>
            {(categoryName || product.sku) && (
              <p className="text-xs text-[#A14573] mb-2">
                {[categoryName, product.sku].filter(Boolean).join(' · ')}
              </p>
            )}
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#590D35] leading-tight">
              {name}
            </h1>
            <div className="mt-4 flex items-baseline gap-3 tabular-nums">
              <span className="text-2xl font-semibold text-[#590D35]">
                {formatEGP(product.price, lang)}
              </span>
              {typeof product.compareAtPrice === 'number' &&
                product.compareAtPrice > product.price && (
                  <span className="text-sm text-[#A14573] line-through">
                    {formatEGP(product.compareAtPrice, lang)}
                  </span>
                )}
            </div>
            <p
              className={`text-xs mt-2 font-medium ${
                availableStock <= 0
                  ? 'text-[#B42318]'
                  : availableStock <= 5
                    ? 'text-[#B54708]'
                    : 'text-[#067647]'
              }`}
            >
              {availableStock <= 0
                ? t.outOfStock
                : availableStock <= 5
                  ? t.lowStock.replace('{n}', String(availableStock))
                  : `${t.inStock} (${availableStock})`}
            </p>
          </div>

          {product.colors && product.colors.length > 0 && (
            <div className="pt-4 border-t border-[#F7D0E1]">
              <p className="text-xs font-medium text-[#852E5B] mb-3">
                {t.selectColor}: <span className="text-[#590D35]">{pickLocalized(lang, activeColorObj?.nameEn, activeColorObj?.nameAr)}</span>
              </p>
              <div className="flex flex-wrap gap-2.5">
                {product.colors.map((c) => {
                  const active = c.nameEn === selectedColor;
                  return (
                    <button
                      key={c.nameEn}
                      type="button"
                      onClick={() => {
                        setSelectedColor(c.nameEn);
                        setQty(1);
                      }}
                      className={`inline-flex items-center gap-2 px-3 py-2 text-xs font-medium border cursor-pointer transition-colors ${
                        active
                          ? 'border-[#D81B78] bg-[#FAD4E5] text-[#590D35]'
                          : 'border-[#F2BCD3] bg-white text-[#852E5B] hover:border-[#D81B78]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 border border-black/15 shrink-0"
                        style={{ backgroundColor: c.hex || '#F48FB9' }}
                        aria-hidden="true"
                      />
                      <span>{pickLocalized(lang, c.nameEn, c.nameAr)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {product.sizes && product.sizes.length > 0 && (
            <div className="pt-4 border-t border-[#F7D0E1]">
              <p className="text-xs font-medium text-[#852E5B] mb-3">{t.selectSize}</p>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((sz) => {
                  const active = sz === selectedSize;
                  return (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        setSelectedSize(sz);
                        setQty(1);
                      }}
                      className={`min-w-[48px] px-3.5 py-2 text-xs font-medium border cursor-pointer transition-colors ${
                        active
                          ? 'border-[#D81B78] bg-[#D81B78] text-white'
                          : 'border-[#F2BCD3] bg-white text-[#590D35] hover:border-[#D81B78]'
                      }`}
                    >
                      {sz}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#F7D0E1] flex items-center gap-4">
            <div className="inline-flex items-center border border-[#F2BCD3]">
              <button
                type="button"
                onClick={() => setQty((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="p-3 text-[#852E5B] hover:text-[#590D35] cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="px-4 text-sm font-medium tabular-nums">{qty}</span>
              <button
                type="button"
                onClick={() => setQty((q) => Math.min(Math.max(1, availableStock), q + 1))}
                disabled={qty >= availableStock}
                aria-label="Increase quantity"
                className="p-3 text-[#852E5B] hover:text-[#590D35] disabled:opacity-40 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleAdd}
              disabled={!canAdd}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-6 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:bg-[#EFC0D4] disabled:text-[#A14573] transition-colors cursor-pointer"
            >
              {addedFeedback ? (
                <>
                  <Check className="w-4 h-4" />
                  <span>{t.addedToBag}</span>
                </>
              ) : availableStock <= 0 ? (
                <span>{t.outOfStock}</span>
              ) : (
                <span>{t.addToBag}</span>
              )}
            </button>
          </div>

          {description && (
            <div className="pt-5 border-t border-[#F7D0E1]">
              <h2 className="text-sm font-semibold text-[#590D35] mb-2">{t.description}</h2>
              <p className="text-sm text-[#852E5B] leading-relaxed whitespace-pre-line">
                {description}
              </p>
            </div>
          )}

          <div className="pt-4 border-t border-[#F7D0E1] text-xs text-[#A14573] space-y-1">
            <p>{t.codTitle}</p>
          </div>
        </div>
      </div>

      {/* Mobile sticky buy bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#F2BCD3] px-4 py-3 flex items-center justify-between gap-4">
        <div className="tabular-nums">
          <p className="text-xs text-[#A14573] truncate max-w-[140px]">{name}</p>
          <p className="text-sm font-semibold text-[#590D35]">{formatEGP(product.price, lang)}</p>
        </div>
        <button
          type="button"
          onClick={handleAdd}
          disabled={!canAdd}
          className="px-6 py-2.5 bg-[#D81B78] text-white text-sm font-medium disabled:bg-[#EFC0D4] cursor-pointer whitespace-nowrap shrink-0"
        >
          {availableStock <= 0 ? t.outOfStock : t.addToBag}
        </button>
      </div>
    </div>
  );
}
