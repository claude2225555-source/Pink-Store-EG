export type Language = 'en' | 'ar';

export type OrderStatus =
  | 'pending'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export type PaymentMethod = 'cod';
export type PaymentStatus = 'pending' | 'collected' | 'refunded';

export type CouponType = 'percentage' | 'fixed';

export type ExpenseCategory =
  | 'inventory'
  | 'marketing'
  | 'shipping'
  | 'packaging'
  | 'rent'
  | 'salaries'
  | 'software'
  | 'other';

export type AdminRole = 'owner' | 'admin' | 'employee';

export interface AdminPermissions {
  manageProducts: boolean;
  manageInventory: boolean;
  manageOrders: boolean;
  manageCustomers: boolean;
  manageCoupons: boolean;
  manageShipping: boolean;
  manageBanners: boolean;
  manageReports: boolean;
  manageTeam: boolean;
}

export type InviteStatus = 'pending' | 'accepted' | 'revoked';

export interface ProductColor {
  nameEn: string;
  nameAr: string;
  hex: string;
}

export interface Product {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  slug: string;
  sku: string;
  categoryId: string;
  price: number;
  compareAtPrice?: number;
  images: string[];
  sizes: string[];
  colors: ProductColor[];
  totalStock: number;
  featured: boolean;
  isNewArrival: boolean;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryVariant {
  variantKey: string;
  size: string;
  color: string;
  colorHex: string;
  sku: string;
  stock: number;
  lowStockThreshold: number;
}

export interface InventoryRecord {
  id: string;
  productId: string;
  productNameEn: string;
  productNameAr: string;
  variants: InventoryVariant[];
  totalStock: number;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  nameEn: string;
  nameAr: string;
  slug: string;
  descriptionEn: string;
  descriptionAr: string;
  imageUrl: string;
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Customer {
  id: string;
  uid: string;
  displayName: string;
  email: string;
  phone: string;
  defaultGovernorate: string;
  defaultAddress: string;
  orderCount: number;
  totalSpent: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderItem {
  id?: string;
  productId: string;
  productNameEn: string;
  productNameAr: string;
  imageUrl: string;
  size: string;
  color: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerUid?: string;
  isGuest: boolean;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  governorateId: string;
  governorateEn: string;
  governorateAr: string;
  city: string;
  address: string;
  notes?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  subtotal: number;
  discount: number;
  couponCode?: string;
  shippingFee: number;
  total: number;
  itemCount: number;
  stockDeducted: boolean;
  trackingKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OrderTrackingDoc {
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  governorateEn: string;
  governorateAr: string;
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  itemCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Coupon {
  id: string;
  code: string;
  type: CouponType;
  value: number;
  minOrderAmount: number;
  maxDiscount?: number;
  usageLimit: number;
  usedCount: number;
  expiresAt?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShippingSetting {
  id: string;
  governorateId: string;
  governorateEn: string;
  governorateAr: string;
  fee: number;
  estimatedDaysEn: string;
  estimatedDaysAr: string;
  active: boolean;
  updatedAt?: unknown;
}

export interface Banner {
  id: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string;
  subtitleAr: string;
  ctaLabelEn: string;
  ctaLabelAr: string;
  ctaLink: string;
  imageUrl: string;
  placement: 'hero' | 'secondary';
  sortOrder: number;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminUser {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermissions;
  active: boolean;
  invitedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminInvite {
  id: string;
  inviteKey: string;
  email: string;
  displayName: string;
  role: AdminRole;
  permissions: AdminPermissions;
  status: InviteStatus;
  invitedBy: string;
  acceptedUid?: string;
  acceptedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OwnerSetup {
  initialized: boolean;
  ownerUid: string;
  ownerEmail: string;
  initializedAt?: unknown;
}

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  notes: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreSettings {
  storeNameEn: string;
  storeNameAr: string;
  announcementEn: string;
  announcementAr: string;
  freeShippingThreshold: number;
  defaultShippingFee: number;
  returnWindowDays: number;
  contactPhone: string;
  contactEmail: string;
  whatsappNumber: string;
  instagramHandle: string;
  returnPolicyEn?: string;
  returnPolicyAr?: string;
  privacyPolicyEn?: string;
  privacyPolicyAr?: string;
  cloudinaryCloudName?: string;
  cloudinaryUploadPreset?: string;
  updatedAt?: unknown;
}

export interface CartItem {
  key: string;
  productId: string;
  nameEn: string;
  nameAr: string;
  imageUrl: string;
  size: string;
  color: string;
  colorHex: string;
  sku: string;
  unitPrice: number;
  quantity: number;
  maxStock: number;
}
