import { useState } from 'react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../../shared/firebase';
import type { InventoryRecord, InventoryVariant, Language, Product } from '../../shared/types';
import { computeTotalStock, makeVariantKey } from '../../shared/commerce';
import { pickLocalized } from '../../shared/i18n';

interface Props {
  lang: Language;
  products: Product[];
  inventory: InventoryRecord[];
}

export function InventoryView({ lang, products, inventory }: Props) {
  const [selectedId, setSelectedId] = useState<string>('');
  const [draftVariants, setDraftVariants] = useState<InventoryVariant[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  const invMap = new Map(inventory.map((r) => [r.productId, r]));

  const openEditor = (p: Product) => {
    setMessage('');
    setSelectedId(p.id);
    const existing = invMap.get(p.id);
    if (existing?.variants?.length) {
      setDraftVariants(existing.variants.map((v) => ({ ...v })));
      return;
    }
    const generated: InventoryVariant[] = [];
    const sizes = p.sizes?.length ? p.sizes : ['One Size'];
    const colors = p.colors?.length ? p.colors : [{ nameEn: 'Default', nameAr: 'افتراضي', hex: '#E8B0C8' }];
    for (const sz of sizes) {
      for (const col of colors) {
        generated.push({
          variantKey: makeVariantKey(sz, col.nameEn),
          size: sz,
          color: col.nameEn,
          colorHex: col.hex,
          sku: `${p.sku || p.id}-${sz}-${col.nameEn.slice(0, 3).toUpperCase()}`,
          stock: 0,
          lowStockThreshold: 5,
        });
      }
    }
    setDraftVariants(generated);
  };

  const handleSave = async () => {
    const product = products.find((p) => p.id === selectedId);
    if (!product) return;
    setSaving(true);
    setMessage('');
    try {
      const totalStock = computeTotalStock(draftVariants);
      const batch = writeBatch(db);
      batch.set(doc(db, 'inventory', product.id), {
        productId: product.id,
        productNameEn: product.nameEn,
        productNameAr: product.nameAr,
        variants: draftVariants.map((v) => ({
          ...v,
          stock: Math.max(0, Math.floor(Number(v.stock) || 0)),
          lowStockThreshold: Math.max(0, Math.floor(Number(v.lowStockThreshold) || 0)),
        })),
        totalStock,
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'products', product.id), {
        totalStock,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setMessage(lang === 'ar' ? 'تم تحديث المخزون بنجاح.' : 'Inventory updated and synced to storefront.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-[#590D35]">
          {lang === 'ar' ? 'المخزون والكميات' : 'Inventory & Stock'}
        </h1>
        <p className="text-sm text-[#852E5B] mt-1">
          {lang === 'ar'
            ? 'إدارة كميات كل مقاس ولون مع تحديث تلقائي للمتجر.'
            : 'Edit stock quantities per size and color variant. Totals sync immediately to the storefront.'}
        </p>
      </div>

      {message && (
        <div className="p-3 bg-[#ECFDF3] border border-[#ABEFC6] text-xs text-[#067647]">
          {message}
        </div>
      )}

      {products.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-12 text-center text-sm text-[#852E5B]">
          {lang === 'ar' ? 'لا توجد منتجات لإدارة مخزونها بعد.' : 'No products available yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white border border-[#F2BCD3] divide-y divide-[#F7D0E1]">
            {products.map((p) => {
              const selected = p.id === selectedId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => openEditor(p)}
                  className={`w-full px-4 py-3.5 text-start flex items-center justify-between cursor-pointer transition-colors ${
                    selected ? 'bg-[#FAD4E5]' : 'hover:bg-[#FCE4EE]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#590D35] truncate">
                      {pickLocalized(lang, p.nameEn, p.nameAr)}
                    </p>
                    <p className="text-xs font-mono text-[#A14573]">{p.sku}</p>
                  </div>
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums shrink-0 ms-3 ${
                      p.totalStock <= 0
                        ? 'text-[#B42318]'
                        : p.totalStock <= 5
                          ? 'text-[#B54708]'
                          : 'text-[#067647]'
                    }`}
                  >
                    {p.totalStock} pcs
                  </span>
                </button>
              );
            })}
          </div>

          <div className="lg:col-span-7 bg-white border border-[#F2BCD3] p-6">
            {!selectedId ? (
              <p className="text-sm text-[#A14573] py-12 text-center">
                {lang === 'ar'
                  ? 'اختاري منتجاً من القائمة لتعديل كمياته.'
                  : 'Select a product from the list to manage variant stock levels.'}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-[#F2BCD3]">
                  <h2 className="text-sm font-semibold text-[#590D35]">
                    Variant Matrix · Total: <span className="font-mono tabular-nums">{computeTotalStock(draftVariants)}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="px-4 py-2 bg-[#D81B78] text-white text-xs font-medium hover:bg-[#B81264] disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Stock'}
                  </button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-[#852E5B]">
                      <tr>
                        <th className="py-2 px-3 text-start font-medium">Size</th>
                        <th className="py-2 px-3 text-start font-medium">Color</th>
                        <th className="py-2 px-3 text-start font-medium">SKU</th>
                        <th className="py-2 px-3 text-end font-medium">Stock</th>
                        <th className="py-2 px-3 text-end font-medium">Low Alert</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F7D0E1]">
                      {draftVariants.map((v, idx) => (
                        <tr key={v.variantKey}>
                          <td className="py-2 px-3 font-medium">{v.size}</td>
                          <td className="py-2 px-3">{v.color}</td>
                          <td className="py-2 px-3 font-mono text-[#A14573]">{v.sku}</td>
                          <td className="py-2 px-3 text-end">
                            <input
                              type="number"
                              min="0"
                              value={v.stock}
                              onChange={(e) =>
                                setDraftVariants((prev) =>
                                  prev.map((row, i) =>
                                    i === idx ? { ...row, stock: Number(e.target.value) } : row,
                                  ),
                                )
                              }
                              className="w-20 px-2 py-1 border border-[#F2BCD3] text-end font-mono tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-3 text-end">
                            <input
                              type="number"
                              min="0"
                              value={v.lowStockThreshold}
                              onChange={(e) =>
                                setDraftVariants((prev) =>
                                  prev.map((row, i) =>
                                    i === idx
                                      ? { ...row, lowStockThreshold: Number(e.target.value) }
                                      : row,
                                  ),
                                )
                              }
                              className="w-16 px-2 py-1 border border-[#F2BCD3] text-end font-mono tabular-nums"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
