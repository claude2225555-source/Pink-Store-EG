import { useState, type FormEvent } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { db } from '../../shared/firebase';
import type { Category, Language } from '../../shared/types';
import { slugify } from '../../shared/commerce';
import { pickLocalized } from '../../shared/i18n';

interface Props {
  lang: Language;
  categories: Category[];
}

export function CategoriesView({ lang, categories }: Props) {
  const [editing, setEditing] = useState<Category | 'new' | null>(null);
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [descriptionEn, setDescriptionEn] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [active, setActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing('new');
    setNameEn('');
    setNameAr('');
    setDescriptionEn('');
    setDescriptionAr('');
    setImageUrl('');
    setSortOrder(String(categories.length));
    setActive(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setNameEn(cat.nameEn);
    setNameAr(cat.nameAr);
    setDescriptionEn(cat.descriptionEn || '');
    setDescriptionAr(cat.descriptionAr || '');
    setImageUrl(cat.imageUrl || '');
    setSortOrder(String(cat.sortOrder));
    setActive(cat.active);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isNew = editing === 'new';
      const id = isNew ? `cat_${Date.now()}` : (editing as Category).id;
      await setDoc(doc(db, 'categories', id), {
        nameEn: nameEn.trim(),
        nameAr: nameAr.trim() || nameEn.trim(),
        slug: slugify(nameEn),
        descriptionEn: descriptionEn.trim(),
        descriptionAr: descriptionAr.trim(),
        imageUrl: imageUrl.trim(),
        sortOrder: Math.max(0, Math.floor(Number(sortOrder) || 0)),
        active,
        createdAt: isNew ? serverTimestamp() : (editing as Category).createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const sorted = [...categories].sort((a, b) => a.sortOrder - b.sortOrder);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-[#590D35]">
          {lang === 'ar' ? 'الأقسام' : 'Categories'}
        </h1>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{lang === 'ar' ? 'إضافة قسم' : 'Add Category'}</span>
        </button>
      </div>

      {editing && (
        <form onSubmit={handleSave} className="bg-white border border-[#F2BCD3] p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              placeholder="Category Name (English)"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
            <input
              type="text"
              required
              dir="rtl"
              placeholder="اسم القسم (بالعربية)"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
            <input
              type="url"
              placeholder="Image URL (optional HTTPS)"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
            <input
              type="number"
              min="0"
              placeholder="Sort Order"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm tabular-nums"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="accent-[#D81B78]" />
            <span>Active on storefront</span>
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="px-4 py-2 border border-[#F2BCD3] text-sm cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#D81B78] text-white text-sm font-medium cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {sorted.length === 0 ? (
        <div className="bg-white border border-[#F2BCD3] p-12 text-center text-sm text-[#852E5B]">
          {lang === 'ar' ? 'لا توجد أقسام بعد.' : 'No categories created yet.'}
        </div>
      ) : (
        <div className="bg-white border border-[#F2BCD3] overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
              <tr>
                <th className="py-3 px-4 text-start font-medium">Name</th>
                <th className="py-3 px-4 text-start font-medium">Slug</th>
                <th className="py-3 px-4 text-end font-medium">Order</th>
                <th className="py-3 px-4 text-start font-medium">Status</th>
                <th className="py-3 px-4 text-end font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F7D0E1]">
              {sorted.map((cat) => (
                <tr key={cat.id}>
                  <td className="py-3 px-4 font-medium text-[#590D35]">
                    {pickLocalized(lang, cat.nameEn, cat.nameAr)}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#A14573]">{cat.slug}</td>
                  <td className="py-3 px-4 text-end tabular-nums">{cat.sortOrder}</td>
                  <td className="py-3 px-4 text-xs text-[#852E5B]">
                    {cat.active ? 'Active' : 'Hidden'}
                  </td>
                  <td className="py-3 px-4 text-end">
                    <button type="button" onClick={() => openEdit(cat)} className="p-1.5 text-[#852E5B] hover:text-[#590D35] cursor-pointer">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => deleteDoc(doc(db, 'categories', cat.id))} className="p-1.5 text-[#852E5B] hover:text-[#B42318] ms-1 cursor-pointer">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
