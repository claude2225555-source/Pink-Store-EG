import { useEffect, useState, type FormEvent } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Plus, Trash2, Upload } from 'lucide-react';
import { db } from '../../shared/firebase';
import type { Banner, Language, StoreSettings } from '../../shared/types';
import { formatUploadError, uploadStoreImage } from '../../shared/imageUpload';
import { pickLocalized } from '../../shared/i18n';

interface Props {
  lang: Language;
  currentUid: string;
  banners: Banner[];
  storeSettings: StoreSettings | null;
}

export function BannersView({ lang, currentUid, banners, storeSettings }: Props) {
  const [titleEn, setTitleEn] = useState('');
  const [titleAr, setTitleAr] = useState('');
  const [subtitleEn, setSubtitleEn] = useState('');
  const [subtitleAr, setSubtitleAr] = useState('');
  const [ctaLabelEn, setCtaLabelEn] = useState('Shop Now');
  const [ctaLabelAr, setCtaLabelAr] = useState('تسوقي الآن');
  const [imageUrl, setImageUrl] = useState('');
  const [placement, setPlacement] = useState<'hero' | 'secondary'>('hero');
  const [showForm, setShowForm] = useState(false);

  const [announcementEn, setAnnouncementEn] = useState('');
  const [announcementAr, setAnnouncementAr] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [instagramHandle, setInstagramHandle] = useState('');
  const [returnPolicyEn, setReturnPolicyEn] = useState('');
  const [returnPolicyAr, setReturnPolicyAr] = useState('');
  const [privacyPolicyEn, setPrivacyPolicyEn] = useState('');
  const [privacyPolicyAr, setPrivacyPolicyAr] = useState('');
  const [cloudinaryCloudName, setCloudinaryCloudName] = useState('');
  const [cloudinaryUploadPreset, setCloudinaryUploadPreset] = useState('');
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (storeSettings) {
      setAnnouncementEn(storeSettings.announcementEn || '');
      setAnnouncementAr(storeSettings.announcementAr || '');
      setContactPhone(storeSettings.contactPhone || '');
      setWhatsappNumber(storeSettings.whatsappNumber || '');
      setContactEmail(storeSettings.contactEmail || '');
      setInstagramHandle(storeSettings.instagramHandle || '');
      setReturnPolicyEn(storeSettings.returnPolicyEn || '');
      setReturnPolicyAr(storeSettings.returnPolicyAr || '');
      setPrivacyPolicyEn(storeSettings.privacyPolicyEn || '');
      setPrivacyPolicyAr(storeSettings.privacyPolicyAr || '');
      setCloudinaryCloudName(storeSettings.cloudinaryCloudName || '');
      setCloudinaryUploadPreset(storeSettings.cloudinaryUploadPreset || '');
    }
  }, [storeSettings]);

  const handleBannerUpload = async (file: File) => {
    setUploadingBanner(true);
    setError('');
    try {
      const effectiveSettings =
        cloudinaryCloudName.trim() && cloudinaryUploadPreset.trim()
          ? {
              cloudinaryCloudName: cloudinaryCloudName.trim(),
              cloudinaryUploadPreset: cloudinaryUploadPreset.trim(),
            }
          : storeSettings;

      const url = await uploadStoreImage({
        file,
        db,
        uploadedBy: currentUid,
        storeSettings: effectiveSettings,
        folder: 'pink-store-eg/banners',
      });
      setImageUrl(url);
    } catch (err) {
      setError(formatUploadError(err, lang));
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSaveBanner = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const id = `ban_${Date.now()}`;
      await setDoc(doc(db, 'banners', id), {
        titleEn: titleEn.trim(),
        titleAr: titleAr.trim() || titleEn.trim(),
        subtitleEn: subtitleEn.trim(),
        subtitleAr: subtitleAr.trim(),
        ctaLabelEn: ctaLabelEn.trim(),
        ctaLabelAr: ctaLabelAr.trim(),
        ctaLink: '/shop',
        imageUrl: imageUrl.trim(),
        placement,
        sortOrder: banners.length,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitleEn('');
      setTitleAr('');
      setSubtitleEn('');
      setSubtitleAr('');
      setImageUrl('');
      setShowForm(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save banner.');
    }
  };

  const handleDeleteBanner = async (bannerId: string) => {
    setError('');
    try {
      await deleteDoc(doc(db, 'banners', bannerId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete banner.');
    }
  };

  const handleSaveStoreInfo = async (e: FormEvent) => {
    e.preventDefault();
    setSavedNotice('');
    setError('');
    try {
      await setDoc(
        doc(db, 'storeSettings', 'general'),
        {
          storeNameEn: storeSettings?.storeNameEn || 'Pink Store EG',
          storeNameAr: storeSettings?.storeNameAr || 'بينك ستور إيجيبت',
          freeShippingThreshold: storeSettings?.freeShippingThreshold ?? 0,
          defaultShippingFee: storeSettings?.defaultShippingFee ?? 0,
          returnWindowDays: storeSettings?.returnWindowDays ?? 14,
          announcementEn: announcementEn.trim(),
          announcementAr: announcementAr.trim(),
          contactPhone: contactPhone.trim(),
          contactEmail: contactEmail.trim(),
          whatsappNumber: whatsappNumber.trim(),
          instagramHandle: instagramHandle.trim(),
          returnPolicyEn: returnPolicyEn.trim(),
          returnPolicyAr: returnPolicyAr.trim(),
          privacyPolicyEn: privacyPolicyEn.trim(),
          privacyPolicyAr: privacyPolicyAr.trim(),
          cloudinaryCloudName: cloudinaryCloudName.trim(),
          cloudinaryUploadPreset: cloudinaryUploadPreset.trim(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      setSavedNotice(
        lang === 'ar'
          ? 'تم حفظ بيانات المتجر والتواصل بنجاح.'
          : 'Storefront announcement and contact info saved.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save storefront settings.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-[#590D35]">
          {lang === 'ar' ? 'البانرات وإعدادات الواجهة' : 'Banners & Storefront'}
        </h1>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Banner</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSaveBanner} className="bg-white border border-[#F2BCD3] p-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input required placeholder="Headline (EN)" value={titleEn} onChange={(e) => setTitleEn(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
            <input required dir="rtl" placeholder="العنوان (AR)" value={titleAr} onChange={(e) => setTitleAr(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
            <input placeholder="Subtitle (EN)" value={subtitleEn} onChange={(e) => setSubtitleEn(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
            <input dir="rtl" placeholder="الوصف المختصر (AR)" value={subtitleAr} onChange={(e) => setSubtitleAr(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
            <div className="flex gap-2">
              <input type="text" placeholder="Banner Image URL (or click Upload)" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} className="flex-1 min-w-0 px-3 py-2 border border-[#F2BCD3] text-sm" />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#D81B78] text-white text-xs font-medium hover:bg-[#B81264] cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingBanner ? '...' : lang === 'ar' ? 'رفع' : 'Upload'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={uploadingBanner}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleBannerUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
            <select value={placement} onChange={(e) => setPlacement(e.target.value as 'hero' | 'secondary')} className="px-3 py-2 border border-[#F2BCD3] bg-white text-sm">
              <option value="hero">Hero Banner</option>
              <option value="secondary">Secondary Banner</option>
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 border border-[#F2BCD3] text-sm cursor-pointer">Cancel</button>
            <button type="submit" className="px-5 py-2 bg-[#D81B78] text-white text-sm font-medium cursor-pointer">Save Banner</button>
          </div>
        </form>
      )}

      <div className="bg-white border border-[#F2BCD3]">
        <div className="px-6 py-4 border-b border-[#F2BCD3]">
          <h2 className="text-sm font-semibold text-[#590D35]">Active Banners</h2>
        </div>
        {banners.length === 0 ? (
          <p className="p-8 text-sm text-[#852E5B] text-center">
            No custom banners configured. The storefront displays the default Pink Store EG editorial campaign hero.
          </p>
        ) : (
          <ul className="divide-y divide-[#F7D0E1]">
            {banners.map((b) => (
              <li key={b.id} className="px-6 py-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#590D35]">
                    {pickLocalized(lang, b.titleEn, b.titleAr)}
                  </p>
                  <p className="text-xs text-[#A14573]">
                    {b.placement} · {b.active ? 'Active' : 'Hidden'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteBanner(b.id)}
                  className="p-1.5 text-[#852E5B] hover:text-[#B42318] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={handleSaveStoreInfo} className="bg-white border border-[#F2BCD3] p-6 space-y-4">
        <h2 className="text-sm font-semibold text-[#590D35]">Top Announcement & Store Contact</h2>
        {error && (
          <div role="alert" className="p-3 bg-[#FEF3F2] border border-[#FECDCA] text-xs text-[#B42318]">
            {error}
          </div>
        )}
        {savedNotice && <p className="text-xs text-[#067647]">{savedNotice}</p>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input placeholder="Announcement bar (EN, optional)" value={announcementEn} onChange={(e) => setAnnouncementEn(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
          <input dir="rtl" placeholder="شريط الإعلان العلوي (AR، اختياري)" value={announcementAr} onChange={(e) => setAnnouncementAr(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
          <input placeholder="Contact Phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
          <input placeholder="WhatsApp Number (e.g. +2010...)" value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
          <input type="email" placeholder="Contact Email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
          <input placeholder="Instagram Handle (e.g. @pinkstoreeg)" value={instagramHandle} onChange={(e) => setInstagramHandle(e.target.value)} className="px-3 py-2 border border-[#F2BCD3] text-sm" />
        </div>
        <div className="pt-4 border-t border-[#F7D0E1] space-y-4">
          <h3 className="text-xs font-semibold text-[#590D35]">
            {lang === 'ar' ? 'نصوص السياسات (اختياري)' : 'Store Policies (Optional Custom Text)'}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <textarea
              rows={4}
              maxLength={4000}
              placeholder="Return & Exchange Policy (English)"
              value={returnPolicyEn}
              onChange={(e) => setReturnPolicyEn(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
            <textarea
              rows={4}
              dir="rtl"
              maxLength={4000}
              placeholder="سياسة الاستبدال والاسترجاع (بالعربية)"
              value={returnPolicyAr}
              onChange={(e) => setReturnPolicyAr(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
            <textarea
              rows={4}
              maxLength={4000}
              placeholder="Privacy Policy (English)"
              value={privacyPolicyEn}
              onChange={(e) => setPrivacyPolicyEn(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
            <textarea
              rows={4}
              dir="rtl"
              maxLength={4000}
              placeholder="سياسة الخصوصية (بالعربية)"
              value={privacyPolicyAr}
              onChange={(e) => setPrivacyPolicyAr(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
          </div>
        </div>
        <div className="pt-4 border-t border-[#F7D0E1] space-y-3">
          <div>
            <h3 className="text-xs font-semibold text-[#590D35]">
              {lang === 'ar'
                ? 'رفع الصور المباشر (اختياري: Cloudinary)'
                : 'External Image Hosting (Optional: Cloudinary)'}
            </h3>
            <p className="text-[11px] text-[#A14573] mt-0.5">
              {lang === 'ar'
                ? 'رفع الصور من الموبايل شغال مباشرة وبدون أي إعدادات. الحقول دي اختيارية تماماً لو حبيتي مستقبلاً تستخدمي حساب Cloudinary.'
                : 'Direct image upload already works out of the box with no setup. These fields are completely optional if you ever want external Cloudinary hosting.'}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              maxLength={80}
              placeholder="Cloudinary Cloud Name (e.g. dxyz1234)"
              value={cloudinaryCloudName}
              onChange={(e) => setCloudinaryCloudName(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
            <input
              maxLength={80}
              placeholder="Unsigned Upload Preset (e.g. pink_store)"
              value={cloudinaryUploadPreset}
              onChange={(e) => setCloudinaryUploadPreset(e.target.value)}
              className="px-3 py-2 border border-[#F2BCD3] text-sm"
            />
          </div>
        </div>
        <button type="submit" className="px-5 py-2 bg-[#D81B78] text-white text-sm font-medium hover:bg-[#B81264] cursor-pointer">
          Save Storefront Info
        </button>
      </form>
    </div>
  );
}
