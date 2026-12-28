import type { AdminPermissions, AdminRole } from './types';

export const PERMISSION_KEYS: (keyof AdminPermissions)[] = [
  'manageProducts',
  'manageInventory',
  'manageOrders',
  'manageCustomers',
  'manageCoupons',
  'manageShipping',
  'manageBanners',
  'manageReports',
  'manageTeam',
];

export const PERMISSION_META: {
  key: keyof AdminPermissions;
  labelEn: string;
  labelAr: string;
  descEn: string;
  descAr: string;
}[] = [
  {
    key: 'manageProducts',
    labelEn: 'Products & Categories',
    labelAr: 'المنتجات والأقسام',
    descEn: 'Create, edit, publish, and delete catalog items and categories.',
    descAr: 'إضافة وتعديل وحذف المنتجات والأقسام.',
  },
  {
    key: 'manageInventory',
    labelEn: 'Inventory & Stock',
    labelAr: 'المخزون والكميات',
    descEn: 'Update variant quantities, SKUs, and low-stock thresholds.',
    descAr: 'تحديث كميات المقاسات والألوان وتنبيهات النفاد.',
  },
  {
    key: 'manageOrders',
    labelEn: 'Orders & Fulfillment',
    labelAr: 'الطلبات والتنفيذ',
    descEn: 'View orders, confirm, ship, cancel, and sync stock.',
    descAr: 'عرض الطلبات وتأكيدها وشحنها وإلغائها مع تحديث المخزون.',
  },
  {
    key: 'manageCustomers',
    labelEn: 'Customers Directory',
    labelAr: 'دليل العملاء',
    descEn: 'View registered customer profiles and export customer CSVs.',
    descAr: 'عرض بيانات العملاء وتصديرها.',
  },
  {
    key: 'manageCoupons',
    labelEn: 'Discount Coupons',
    labelAr: 'كوبونات الخصم',
    descEn: 'Create, pause, and remove promotional discount codes.',
    descAr: 'إنشاء وتفعيل وإيقاف أكواد الخصم.',
  },
  {
    key: 'manageShipping',
    labelEn: 'Shipping & Delivery',
    labelAr: 'الشحن والمحافظات',
    descEn: 'Configure governorate delivery fees and return window.',
    descAr: 'إعداد أسعار الشحن لجميع المحافظات وسياسة الاسترجاع.',
  },
  {
    key: 'manageBanners',
    labelEn: 'Banners & Storefront',
    labelAr: 'البانرات وواجهة المتجر',
    descEn: 'Manage homepage campaign banners, announcement bar, and contact info.',
    descAr: 'إدارة بانرات الرئيسية وشريط الإعلانات وبيانات التواصل.',
  },
  {
    key: 'manageReports',
    labelEn: 'Expenses & Reports',
    labelAr: 'المصروفات والتقارير',
    descEn: 'Record expenses, view revenue/profit, and export financial CSVs.',
    descAr: 'تسجيل المصروفات وعرض الأرباح وتصدير التقارير المالية.',
  },
  {
    key: 'manageTeam',
    labelEn: 'Admin Users & Invites',
    labelAr: 'إدارة الفريق والصلاحيات',
    descEn: 'Manage employee invitations and access (Owners only for Owner/Admin roles).',
    descAr: 'دعوة الموظفين وإدارة صلاحياتهم.',
  },
];

export function getDefaultPermissions(role: AdminRole): AdminPermissions {
  if (role === 'owner') {
    return {
      manageProducts: true,
      manageInventory: true,
      manageOrders: true,
      manageCustomers: true,
      manageCoupons: true,
      manageShipping: true,
      manageBanners: true,
      manageReports: true,
      manageTeam: true,
    };
  }
  if (role === 'admin') {
    return {
      manageProducts: true,
      manageInventory: true,
      manageOrders: true,
      manageCustomers: true,
      manageCoupons: true,
      manageShipping: true,
      manageBanners: true,
      manageReports: true,
      manageTeam: false,
    };
  }
  return {
    manageProducts: false,
    manageInventory: true,
    manageOrders: true,
    manageCustomers: false,
    manageCoupons: false,
    manageShipping: false,
    manageBanners: false,
    manageReports: false,
    manageTeam: false,
  };
}

export function normalizePermissions(
  role: AdminRole,
  raw?: Partial<AdminPermissions> | null,
): AdminPermissions {
  if (role === 'owner') {
    return getDefaultPermissions('owner');
  }
  const base = getDefaultPermissions(role);
  const out: AdminPermissions = { ...base };
  for (const key of PERMISSION_KEYS) {
    if (raw && typeof raw[key] === 'boolean') {
      out[key] = raw[key]!;
    }
  }
  return out;
}

export function hasAdminPermission(
  role: AdminRole | undefined,
  permissions: Partial<AdminPermissions> | undefined,
  active: boolean | undefined,
  key: keyof AdminPermissions,
): boolean {
  if (!active || !role) return false;
  if (role === 'owner') return true;
  return permissions?.[key] === true;
}

export function getRoleLabel(role: AdminRole, lang: 'en' | 'ar'): string {
  if (role === 'owner') return lang === 'ar' ? 'المالك' : 'Owner';
  if (role === 'admin') return lang === 'ar' ? 'مدير' : 'Admin';
  return lang === 'ar' ? 'موظف' : 'Employee';
}

export function canManageTargetUser(
  actorRole: AdminRole,
  actorUid: string,
  actorCanManageTeam: boolean,
  targetRole: AdminRole,
  targetUid?: string,
): boolean {
  if (targetUid && actorUid === targetUid) return false;
  if (actorRole === 'owner') return true;
  if (actorCanManageTeam && targetRole === 'employee') return true;
  return false;
}

export async function createInviteKey(rawEmail: string): Promise<string> {
  const normalized = rawEmail.trim().toLowerCase();
  const encoder = new TextEncoder();
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoder.encode(normalized));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function isValidEmailFormat(raw: string): boolean {
  const clean = raw.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) && clean.length <= 200;
}

export function countActivePermissions(permissions: AdminPermissions): number {
  return PERMISSION_KEYS.filter((k) => permissions[k]).length;
}
