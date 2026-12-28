export interface GovernorateRef {
  id: string;
  nameEn: string;
  nameAr: string;
  suggestedDaysEn: string;
  suggestedDaysAr: string;
}

/**
 * Official 27 Egyptian governorates (geographic reference data only).
 * Delivery fees are intentionally NOT pre-seeded into Firestore as fake data;
 * the store owner configures real EGP fees in Admin -> Shipping Settings.
 */
export const EGYPT_GOVERNORATES: GovernorateRef[] = [
  { id: 'cairo', nameEn: 'Cairo', nameAr: 'القاهرة', suggestedDaysEn: '1–2 business days', suggestedDaysAr: '١–٢ يوم عمل' },
  { id: 'giza', nameEn: 'Giza', nameAr: 'الجيزة', suggestedDaysEn: '1–2 business days', suggestedDaysAr: '١–٢ يوم عمل' },
  { id: 'alexandria', nameEn: 'Alexandria', nameAr: 'الإسكندرية', suggestedDaysEn: '2–3 business days', suggestedDaysAr: '٢–٣ أيام عمل' },
  { id: 'qalyubia', nameEn: 'Qalyubia', nameAr: 'القليوبية', suggestedDaysEn: '2–3 business days', suggestedDaysAr: '٢–٣ أيام عمل' },
  { id: 'sharqia', nameEn: 'Sharqia', nameAr: 'الشرقية', suggestedDaysEn: '2–4 business days', suggestedDaysAr: '٢–٤ أيام عمل' },
  { id: 'dakahlia', nameEn: 'Dakahlia', nameAr: 'الدقهلية', suggestedDaysEn: '2–4 business days', suggestedDaysAr: '٢–٤ أيام عمل' },
  { id: 'gharbia', nameEn: 'Gharbia', nameAr: 'الغربية', suggestedDaysEn: '2–4 business days', suggestedDaysAr: '٢–٤ أيام عمل' },
  { id: 'monufia', nameEn: 'Monufia', nameAr: 'المنوفية', suggestedDaysEn: '2–4 business days', suggestedDaysAr: '٢–٤ أيام عمل' },
  { id: 'beheira', nameEn: 'Beheira', nameAr: 'البحيرة', suggestedDaysEn: '2–4 business days', suggestedDaysAr: '٢–٤ أيام عمل' },
  { id: 'kafr-el-sheikh', nameEn: 'Kafr El Sheikh', nameAr: 'كفر الشيخ', suggestedDaysEn: '3–4 business days', suggestedDaysAr: '٣–٤ أيام عمل' },
  { id: 'damietta', nameEn: 'Damietta', nameAr: 'دمياط', suggestedDaysEn: '3–4 business days', suggestedDaysAr: '٣–٤ أيام عمل' },
  { id: 'port-said', nameEn: 'Port Said', nameAr: 'بورسعيد', suggestedDaysEn: '3–4 business days', suggestedDaysAr: '٣–٤ أيام عمل' },
  { id: 'ismailia', nameEn: 'Ismailia', nameAr: 'الإسماعيلية', suggestedDaysEn: '3–4 business days', suggestedDaysAr: '٣–٤ أيام عمل' },
  { id: 'suez', nameEn: 'Suez', nameAr: 'السويس', suggestedDaysEn: '3–4 business days', suggestedDaysAr: '٣–٤ أيام عمل' },
  { id: 'fayoum', nameEn: 'Fayoum', nameAr: 'الفيوم', suggestedDaysEn: '3–5 business days', suggestedDaysAr: '٣–٥ أيام عمل' },
  { id: 'beni-suef', nameEn: 'Beni Suef', nameAr: 'بني سويف', suggestedDaysEn: '3–5 business days', suggestedDaysAr: '٣–٥ أيام عمل' },
  { id: 'minya', nameEn: 'Minya', nameAr: 'المنيا', suggestedDaysEn: '3–5 business days', suggestedDaysAr: '٣–٥ أيام عمل' },
  { id: 'asyut', nameEn: 'Asyut', nameAr: 'أسيوط', suggestedDaysEn: '3–5 business days', suggestedDaysAr: '٣–٥ أيام عمل' },
  { id: 'sohag', nameEn: 'Sohag', nameAr: 'سوهاج', suggestedDaysEn: '4–6 business days', suggestedDaysAr: '٤–٦ أيام عمل' },
  { id: 'qena', nameEn: 'Qena', nameAr: 'قنا', suggestedDaysEn: '4–6 business days', suggestedDaysAr: '٤–٦ أيام عمل' },
  { id: 'luxor', nameEn: 'Luxor', nameAr: 'الأقصر', suggestedDaysEn: '4–6 business days', suggestedDaysAr: '٤–٦ أيام عمل' },
  { id: 'aswan', nameEn: 'Aswan', nameAr: 'أسوان', suggestedDaysEn: '4–6 business days', suggestedDaysAr: '٤–٦ أيام عمل' },
  { id: 'red-sea', nameEn: 'Red Sea', nameAr: 'البحر الأحمر', suggestedDaysEn: '4–6 business days', suggestedDaysAr: '٤–٦ أيام عمل' },
  { id: 'matrouh', nameEn: 'Matrouh', nameAr: 'مطروح', suggestedDaysEn: '4–6 business days', suggestedDaysAr: '٤–٦ أيام عمل' },
  { id: 'new-valley', nameEn: 'New Valley', nameAr: 'الوادي الجديد', suggestedDaysEn: '5–7 business days', suggestedDaysAr: '٥–٧ أيام عمل' },
  { id: 'north-sinai', nameEn: 'North Sinai', nameAr: 'شمال سيناء', suggestedDaysEn: '5–7 business days', suggestedDaysAr: '٥–٧ أيام عمل' },
  { id: 'south-sinai', nameEn: 'South Sinai', nameAr: 'جنوب سيناء', suggestedDaysEn: '4–6 business days', suggestedDaysAr: '٤–٦ أيام عمل' },
];
