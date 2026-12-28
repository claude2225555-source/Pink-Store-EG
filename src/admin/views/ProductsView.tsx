import { useState, type FormEvent } from 'react';
import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Plus, Pencil, Trash2, Upload, X } from 'lucide-react';
import { db } from '../../shared/firebase';
import type { Category, InventoryRecord, InventoryVariant, Language, Product, ProductColor, StoreSettings } from '../../shared/types';
import { computeTotalStock, formatEGP, isSafeHttpUrl, makeVariantKey, slugify } from '../../shared/commerce';
import { formatUploadError, uploadStoreImage } from '../../shared/imageUpload';
import { ImageWithFallback } from '../../shared/ImageWithFallback';
import { pickLocalized } from '../../shared/i18n';

interface Props {
  lang: Language;
  currentUid: string;
  products: Product[];
  categories: Category[];
  storeSettings?: StoreSettings | null;
}

export function ProductsView({ lang, currentUid, products, categories, storeSettings = null }: Props) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Product | 'new' | null>(null);

  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [price, setPrice] = useState('');
  const [compareAtPrice, setCompareAtPrice] = useState('');
  const [sizesText, setSizesText] = useState('S, M, L, XL');
  const [colors, setColors] = useState<ProductColor[]>([
    { nameEn: 'Blush Pink', nameAr: 'وردي فاتح', hex: '#EE9BC0' },
  ]);
  const [images, setImages] = useState<string[]>([]);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [defaultStockPerVariant, setDefaultStockPerVariant] = useState('10');
  const [featured, setFeatured] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [active, setActive] = useState(true);

  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const openNew = () => {
    setEditing('new');
    setNameEn('');
    setNameAr('');
    setDescriptionEn('');
    setDescriptionAr('');
    setSku('');
    setCategoryId(categories[0]?.id || 'uncategorized');
    setPrice('');
    setCompareAtPrice('');
    setSizesText('S, M, L, XL');
    setColors([{ nameEn: 'Blush Pink', nameAr: 'وردي فاتح', hex: '#EE9BC0' }]);
    setImages([]);
    setImageUrlInput('');
    setDefaultStockPerVariant('10');
    setFeatured(false);
    setIsNewArrival(true);
    setActive(true);
    setError('');
    setInfo('');
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setNameEn(p.nameEn);
    setNameAr(p.nameAr);
    setDescriptionEn(p.descriptionEn || '');
    setDescriptionAr(p.descriptionAr || '');
    setSku(p.sku || '');
    setCategoryId(p.categoryId);
    setPrice(String(p.price));
    setCompareAtPrice(p.compareAtPrice ? String(p.compareAtPrice) : '');
    setSizesText((p.sizes || []).join(', '));
    setColors(p.colors?.length ? p.colors : [{ nameEn: 'Default', nameAr: 'افتراضي', hex: '#E8B0C8' }]);
    setImages(p.images || []);
    setImageUrlInput('');
    setDefaultStockPerVariant(String(p.totalStock));
    setFeatured(p.featured);
    setIsNewArrival(p.isNewArrival);
    setActive(p.active);
    setError('');
    setInfo('');
  };

  const handleUploadFiles = async (fileList: FileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const remainingSlots = Math.max(0, 12 - images.length);
    if (remainingSlots === 0) {
      setError(lang === 'ar' ? 'الحد الأقصى 12 صورة للمنتج الواحد.' : 'Maximum of 12 images per product.');
      return;
    }

    const toUpload = files.slice(0, remainingSlots);
    setUploading(true);
    setError('');
    setInfo('');

    const uploadedUrls: string[] = [];
    let lastError: unknown = null;

    for (const file of toUpload) {
      try {
        const url = await uploadStoreImage({
          file,
          db,
          uploadedBy: currentUid,
          storeSettings,
          folder: 'pink-store-eg/products',
        });
        uploadedUrls.push(url);
      } catch (err) {
        lastError = err;
      }
    }

    if (uploadedUrls.length > 0) {
      setImages((prev) => [...prev, ...uploadedUrls].slice(0, 12));
      setInfo(
        lang === 'ar'
          ? `تم رفع ${uploadedUrls.length} صورة بنجاح.`
          : `Uploaded ${uploadedUrls.length} image${uploadedUrls.length === 1 ? '' : 's'} successfully.`,
      );
    }
    if (lastError) {
      setError(formatUploadError(lastError, lang));
    }
    setUploading(false);
  };

  const addImageUrl = () => {
    const u = imageUrlInput.trim();
    if (!isSafeHttpUrl(u)) {
      setError(lang === 'ar' ? 'يرجى إدخال رابط صورة صحيح يبدأ بـ https://' : 'Please enter a valid http(s) image URL.');
      return;
    }
    setError('');
    setImages((prev) => [...prev.slice(0, 11), u]);
    setImageUrlInput('');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    const numPrice = Number(price);
    if (!Number.isFinite(numPrice) || numPrice < 0) {
      setError('Enter a valid non-negative price in EGP.');
      return;
    }
    const parsedSizes = sizesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 20);
    const validSizes = parsedSizes.length > 0 ? parsedSizes : ['One Size'];
    const validColors = colors.filter((c) => c.nameEn.trim().length > 0).slice(0, 20);
    if (validColors.length === 0) {
      setError('Add at least one color option.');
      return;
    }

    const baseSku = sku.trim() || slugify(nameEn).toUpperCase().slice(0, 12);
    const perVariantQty = Math.max(0, Math.floor(Number(defaultStockPerVariant) || 0));

    setSaving(true);
    try {
      const isNew = editing === 'new';
      const id = isNew ? `prod_${Date.now()}` : (editing as Product).id;

      // Preserve existing per-variant stock when editing so newly added sizes/colors sync cleanly.
      let existingVariantMap = new Map<string, InventoryVariant>();
      if (!isNew) {
        const invSnap = await getDoc(doc(db, 'inventory', id));
        if (invSnap.exists()) {
          const invData = invSnap.data() as InventoryRecord;
          existingVariantMap = new Map(
            (invData.variants || []).map((v) => [
              makeVariantKey(v.size, v.color),
              v,
            ]),
          );
        }
      }

      const variants: InventoryVariant[] = [];
      for (const sz of validSizes) {
        for (const col of validColors) {
          const vKey = makeVariantKey(sz, col.nameEn);
          const prev = existingVariantMap.get(vKey);
          variants.push({
            variantKey: vKey,
            size: sz,
            color: col.nameEn.trim(),
            colorHex: col.hex || '#E8B0C8',
            sku:
              prev?.sku ||
              `${baseSku}-${sz.replace(/\s+/g, '')}-${col.nameEn.slice(0, 3).toUpperCase()}`,
            stock: isNew ? perVariantQty : Math.max(0, Math.floor(prev?.stock ?? 0)),
            lowStockThreshold: prev?.lowStockThreshold ?? 5,
          });
        }
      }

      const totalStock = computeTotalStock(variants);

      const productPayload: Record<string, unknown> = {
        nameEn: nameEn.trim(),
        nameAr: nameAr.trim() || nameEn.trim(),
        descriptionEn: descriptionEn.trim(),
        descriptionAr: descriptionAr.trim(),
        slug: slugify(nameEn),
        sku: baseSku,
        categoryId: categoryId || 'uncategorized',
        price: Math.round(numPrice * 100) / 100,
        images: images.slice(0, 12),
        sizes: validSizes,
        colors: validColors.map((c) => ({
          nameEn: c.nameEn.trim(),
          nameAr: c.nameAr.trim() || c.nameEn.trim(),
          hex: c.hex || '#E8B0C8',
        })),
        totalStock,
        featured,
        isNewArrival,
        active,
        createdAt: isNew ? serverTimestamp() : (editing as Product).createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (compareAtPrice.trim() && Number(compareAtPrice) > 0) {
        productPayload.compareAtPrice = Number(compareAtPrice);
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'products', id), productPayload);
      batch.set(doc(db, 'inventory', id), {
        productId: id,
        productNameEn: productPayload.nameEn,
        productNameAr: productPayload.nameAr,
        variants,
        totalStock,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();

      setEditing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    setError('');
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'products', id));
      batch.delete(doc(db, 'inventory', id));
      await batch.commit();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete product.');
    }
  };

  const filtered = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${p.nameEn} ${p.nameAr} ${p.sku || ''}`.toLowerCase().includes(q);
  });

  const catMap = new Map(categories.map((c) => [c.id, c]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#590D35]">
            {lang === 'ar' ? 'المنتجات' : 'Products'}
          </h1>
          <p className="text-sm text-[#852E5B] tabular-nums">{products.length} total</p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إضافة منتج' : 'Add Product'}</span>
        </button>
      </div>

      {editing ? (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#F2BCD3] p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-center justify-between pb-4 border-b border-[#F2BCD3]">
            <h2 className="text-lg font-semibold text-[#590D35]">
              {editing === 'new'
                ? lang === 'ar' ? 'منتج جديد' : 'Add New Product'
                : lang === 'ar' ? 'تعديل منتج' : 'Edit Product'}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="p-1.5 text-[#852E5B] hover:text-[#590D35] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {error && (
            <div role="alert" className="p-3 bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
              {error}
            </div>
          )}
          {info && (
            <div className="p-3 bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647]">
              {info}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">
                Product Name (English) *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">
                اسم المنتج (بالعربية) *
              </label>
              <input
                type="text"
                required
                dir="rtl"
                maxLength={140}
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">
                Description (English)
              </label>
              <textarea
                rows={3}
                maxLength={4000}
                value={descriptionEn}
                onChange={(e) => setDescriptionEn(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">
                الوصف (بالعربية)
              </label>
              <textarea
                rows={3}
                dir="rtl"
                maxLength={4000}
                value={descriptionAr}
                onChange={(e) => setDescriptionAr(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">Price (EGP) *</label>
              <input
                type="number"
                required
                min="0"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums focus:outline-none focus:border-[#D81B78]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">Compare-at (EGP)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={compareAtPrice}
                onChange={(e) => setCompareAtPrice(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums focus:outline-none focus:border-[#D81B78]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">Category *</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] bg-white text-sm focus:outline-none focus:border-[#D81B78]"
              >
                <option value="uncategorized">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {pickLocalized(lang, c.nameEn, c.nameAr)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">SKU</label>
              <input
                type="text"
                maxLength={64}
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm font-mono focus:outline-none focus:border-[#D81B78]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#852E5B] mb-1">
                Sizes (comma-separated)
              </label>
              <input
                type="text"
                value={sizesText}
                onChange={(e) => setSizesText(e.target.value)}
                placeholder="XS, S, M, L, XL"
                className="w-full px-3 py-2 border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
              />
            </div>
            {editing === 'new' && (
              <div>
                <label className="block text-xs font-medium text-[#852E5B] mb-1">
                  Initial Stock per Size/Color Variant
                </label>
                <input
                  type="number"
                  min="0"
                  value={defaultStockPerVariant}
                  onChange={(e) => setDefaultStockPerVariant(e.target.value)}
                  className="w-full px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums focus:outline-none focus:border-[#D81B78]"
                />
              </div>
            )}
          </div>

          {/* Colors Editor */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-[#852E5B]">Colors</label>
              <button
                type="button"
                onClick={() =>
                  setColors((prev) => [...prev, { nameEn: '', nameAr: '', hex: '#E792B5' }])
                }
                className="text-xs font-medium text-[#D81B78] hover:underline cursor-pointer"
              >
                + Add Color
              </button>
            </div>
            {colors.map((c, idx) => (
              <div key={idx} className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <input
                  type="color"
                  value={c.hex}
                  onChange={(e) =>
                    setColors((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, hex: e.target.value } : row)),
                    )
                  }
                  className="w-10 h-9 border border-[#F2BCD3] p-0.5 bg-white shrink-0"
                />
                <input
                  type="text"
                  placeholder="Color EN"
                  value={c.nameEn}
                  onChange={(e) =>
                    setColors((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, nameEn: e.target.value } : row)),
                    )
                  }
                  className="flex-1 min-w-[120px] px-3 py-2 border border-[#F2BCD3] text-sm"
                />
                <input
                  type="text"
                  dir="rtl"
                  placeholder="اللون بالعربي"
                  value={c.nameAr}
                  onChange={(e) =>
                    setColors((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, nameAr: e.target.value } : row)),
                    )
                  }
                  className="flex-1 min-w-[120px] px-3 py-2 border border-[#F2BCD3] text-sm"
                />
                {colors.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setColors((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-2 text-[#A14573] hover:text-[#B42318] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Images Manager */}
          <div className="space-y-3 pt-4 border-t border-[#F7D0E1]">
            <label className="block text-xs font-medium text-[#852E5B]">
              Product Images (up to 12)
            </label>
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 px-4 py-2 bg-[#D81B78] text-white text-xs font-medium hover:bg-[#B81264] cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploading
                    ? lang === 'ar' ? 'جاري رفع الصور...' : 'Uploading...'
                    : lang === 'ar' ? 'رفع صور من الموبايل / الجهاز' : 'Upload Images'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploading}
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      void handleUploadFiles(e.target.files);
                    }
                    e.target.value = '';
                  }}
                />
              </label>
              <input
                type="text"
                placeholder={lang === 'ar' ? 'أو الصقي رابط صورة (HTTPS)...' : 'Or paste HTTPS image URL...'}
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                className="flex-1 min-w-[200px] px-3 py-2 border border-[#F2BCD3] text-sm"
              />
              <button
                type="button"
                onClick={addImageUrl}
                className="px-4 py-2 border border-[#D81B78] text-[#B81264] text-xs font-medium hover:bg-[#FAD4E5] cursor-pointer"
              >
                {lang === 'ar' ? 'إضافة رابط' : 'Add URL'}
              </button>
            </div>
            {images.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-3 pt-2">
                {images.map((url, idx) => (
                  <div key={`${url}-${idx}`} className="relative border border-[#F2BCD3] aspect-[3/4]">
                    <ImageWithFallback src={url} alt={`Product ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="Remove image"
                      className="absolute top-1 end-1 bg-white/90 p-1 text-[#B42318] border border-[#F2BCD3] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-6 pt-3 border-t border-[#F7D0E1] text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-[#D81B78]" />
              <span>Active (visible on storefront)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} className="accent-[#D81B78]" />
              <span>Featured</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isNewArrival} onChange={(e) => setIsNewArrival(e.target.checked)} className="accent-[#D81B78]" />
              <span>New Arrival</span>
            </label>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#F2BCD3]">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-5 py-2.5 border border-[#F2BCD3] text-sm text-[#852E5B] hover:text-[#590D35] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Product'}
            </button>
          </div>
        </form>
      ) : (
        <>
          <input
            type="search"
            placeholder={lang === 'ar' ? 'ابحثي بالاسم أو SKU...' : 'Search products by name or SKU...'}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:w-80 px-3.5 py-2 bg-white border border-[#F2BCD3] text-sm focus:outline-none focus:border-[#D81B78]"
          />

          {filtered.length === 0 ? (
            <div className="bg-white border border-[#F2BCD3] p-12 text-center">
              <p className="text-sm text-[#852E5B] mb-5">
                {lang === 'ar'
                  ? 'لا توجد منتجات بعد. ابدئي بإضافة أول منتج لمتجرك.'
                  : 'No products in your catalog yet. Add your first product to publish it to the storefront.'}
              </p>
              <button
                type="button"
                onClick={openNew}
                className="px-5 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
              >
                {lang === 'ar' ? 'إضافة أول منتج' : 'Add First Product'}
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
                  <tr>
                    <th className="py-3 px-4 text-start font-medium">Product</th>
                    <th className="py-3 px-4 text-start font-medium">Category</th>
                    <th className="py-3 px-4 text-end font-medium">Price</th>
                    <th className="py-3 px-4 text-end font-medium">Stock</th>
                    <th className="py-3 px-4 text-start font-medium">Status</th>
                    <th className="py-3 px-4 text-end font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7D0E1]">
                  {filtered.map((p) => {
                    const cat = catMap.get(p.categoryId);
                    return (
                      <tr key={p.id} className="hover:bg-[#FCE4EE]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <ImageWithFallback
                              src={p.images?.[0]}
                              alt={p.nameEn}
                              className="w-10 h-12 object-cover bg-[#F8CFE1] shrink-0"
                            />
                            <div>
                              <p className="font-medium text-[#590D35]">
                                {pickLocalized(lang, p.nameEn, p.nameAr)}
                              </p>
                              <p className="text-xs font-mono text-[#A14573]">{p.sku}</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#852E5B]">
                          {cat ? pickLocalized(lang, cat.nameEn, cat.nameAr) : '—'}
                        </td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums text-[#590D35]">
                          {formatEGP(p.price, lang)}
                        </td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums text-[#590D35]">
                          {p.totalStock}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#852E5B]">
                          {[
                            p.active ? 'Active' : 'Draft',
                            p.featured ? 'Featured' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </td>
                        <td className="py-3 px-4 text-end whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            aria-label={`Edit ${p.nameEn}`}
                            className="p-1.5 text-[#852E5B] hover:text-[#590D35] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p.id)}
                            aria-label={`Delete ${p.nameEn}`}
                            className="p-1.5 text-[#852E5B] hover:text-[#B42318] cursor-pointer ms-1"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
