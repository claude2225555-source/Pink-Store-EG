import { CheckCircle2, Circle } from 'lucide-react';
import type {
  Category,
  Customer,
  Expense,
  Language,
  Order,
  OrderStatus,
  Product,
  ShippingSetting,
  StoreSettings,
} from '../../shared/types';
import { formatEGP } from '../../shared/commerce';
import { STATUS_LABELS } from '../../shared/i18n';

interface Props {
  lang: Language;
  products: Product[];
  categories?: Category[];
  orders: Order[];
  customers: Customer[];
  expenses: Expense[];
  shippingSettings?: ShippingSetting[];
  storeSettings?: StoreSettings | null;
  onNavigate: (tab: string) => void;
  canProducts?: boolean;
  canShipping?: boolean;
  canBanners?: boolean;
  canOrders?: boolean;
  canCustomers?: boolean;
  canReports?: boolean;
}

const STATUS_KEYS: OrderStatus[] = [
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

export function OverviewView({
  lang,
  products,
  categories = [],
  orders,
  customers,
  expenses,
  shippingSettings = [],
  storeSettings = null,
  onNavigate,
  canProducts = true,
  canShipping = true,
  canBanners = true,
  canOrders = true,
  canCustomers = true,
  canReports = true,
}: Props) {
  const showOrders = canOrders || canReports;
  const checklist = [
    {
      id: 'categories',
      done: categories.length > 0,
      labelEn: 'Add at least one category',
      labelAr: 'إضافة قسم واحد على الأقل',
      tab: 'categories',
      allowed: canProducts,
    },
    {
      id: 'products',
      done: products.length > 0,
      labelEn: 'Publish your first product',
      labelAr: 'إضافة أول منتج للبيع',
      tab: 'products',
      allowed: canProducts,
    },
    {
      id: 'shipping',
      done: shippingSettings.length > 0,
      labelEn: 'Configure governorate shipping fees',
      labelAr: 'تحديد أسعار الشحن للمحافظات',
      tab: 'shipping',
      allowed: canShipping,
    },
    {
      id: 'whatsapp',
      done: Boolean(storeSettings?.whatsappNumber?.trim() || storeSettings?.contactPhone?.trim()),
      labelEn: 'Add WhatsApp or phone contact number',
      labelAr: 'إضافة رقم واتساب أو الهاتف للتواصل',
      tab: 'banners',
      allowed: canBanners,
    },
    {
      id: 'policies',
      done: Boolean(
        (storeSettings?.returnPolicyEn?.trim() || storeSettings?.returnPolicyAr?.trim()) &&
          (storeSettings?.privacyPolicyEn?.trim() || storeSettings?.privacyPolicyAr?.trim()),
      ),
      labelEn: 'Review custom return & privacy policies',
      labelAr: 'كتابة سياسات الاستبدال والخصوصية',
      tab: 'banners',
      allowed: canBanners,
    },
  ];
  const completedSteps = checklist.filter((c) => c.done).length;
  const nonCancelledOrders = orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = nonCancelledOrders.reduce((sum, o) => sum + (o.total || 0), 0);
  const deliveredRevenue = orders
    .filter((o) => o.status === 'delivered')
    .reduce((sum, o) => sum + (o.total || 0), 0);
  const totalExpenses = expenses.reduce((sum, e) => sum + (e.amount || 0), 0);
  const netProfit = totalRevenue - totalExpenses;
  const pendingOrders = orders.filter((o) => o.status === 'pending').length;
  const lowStockProducts = products.filter((p) => p.totalStock <= 5).length;

  const statusCounts = STATUS_KEYS.map((st) => ({
    status: st,
    count: orders.filter((o) => o.status === st).length,
  }));
  const maxFinancial = Math.max(totalRevenue, totalExpenses, 1);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#590D35]">
            {lang === 'ar' ? 'ملخص المتجر' : 'Store Overview'}
          </h1>
          <p className="text-sm text-[#852E5B] mt-1">
            {lang === 'ar'
              ? 'أرقام حقيقية ومباشرة من قاعدة بيانات Firebase حسب صلاحيات حسابك.'
              : 'Live operational figures read directly from Firebase within your role permissions.'}
          </p>
        </div>
        {(canProducts || canShipping) && (
          <div className="flex gap-2">
            {canProducts && (
              <button
                type="button"
                onClick={() => onNavigate('products')}
                className="px-4 py-2 bg-[#D81B78] text-white text-xs sm:text-sm font-medium hover:bg-[#B81264] cursor-pointer"
              >
                {lang === 'ar' ? 'إدارة المنتجات' : 'Manage Products'}
              </button>
            )}
            {canShipping && (
              <button
                type="button"
                onClick={() => onNavigate('shipping')}
                className="px-4 py-2 bg-white border border-[#F2BCD3] text-[#590D35] text-xs sm:text-sm font-medium hover:border-[#D81B78] cursor-pointer"
              >
                {lang === 'ar' ? 'إعدادات الشحن' : 'Shipping Fees'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Live Store Readiness Checklist (shown until all setup items are complete) */}
      {(canProducts || canShipping || canBanners) && completedSteps < checklist.length && (
        <div className="bg-white border border-[#F2BCD3] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-[#590D35]">
              {lang === 'ar' ? 'خطوات جاهزية المتجر للبيع' : 'Store Readiness Checklist'}
            </h2>
            <span className="text-xs font-medium text-[#D81B78] tabular-nums">
              {completedSteps} / {checklist.length}
            </span>
          </div>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {checklist.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  disabled={!item.allowed}
                  onClick={() => onNavigate(item.tab)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-start text-xs border border-[#F7D0E1] bg-[#FCE4EE]/60 hover:border-[#D81B78] disabled:opacity-60 disabled:cursor-default cursor-pointer"
                >
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-[#067647] shrink-0" />
                  ) : (
                    <Circle className="w-4 h-4 text-[#A14573] shrink-0" />
                  )}
                  <span className={item.done ? 'line-through text-[#A14573]' : 'text-[#590D35] font-medium'}>
                    {lang === 'ar' ? item.labelAr : item.labelEn}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {canReports && (
          <div className="bg-white border border-[#F2BCD3] p-5">
            <p className="text-xs text-[#A14573] mb-1">
              {lang === 'ar' ? 'إجمالي المبيعات (غير الملغاة)' : 'Order Revenue (Non-cancelled)'}
            </p>
            <p className="text-2xl font-semibold text-[#590D35] tabular-nums">
              {formatEGP(totalRevenue, lang)}
            </p>
            <p className="text-xs text-[#A14573] mt-1 tabular-nums">
              {lang === 'ar'
                ? `مُحصّل (تم التسليم): ${formatEGP(deliveredRevenue, lang)}`
                : `Delivered: ${formatEGP(deliveredRevenue, lang)}`}
            </p>
          </div>
        )}

        {showOrders && (
          <div className="bg-white border border-[#F2BCD3] p-5">
            <p className="text-xs text-[#A14573] mb-1">
              {lang === 'ar' ? 'إجمالي الطلبات' : 'Total Orders'}
            </p>
            <p className="text-2xl font-semibold text-[#590D35] tabular-nums">{orders.length}</p>
            <p className="text-xs text-[#D81B78] mt-1 tabular-nums">
              {pendingOrders} {lang === 'ar' ? 'في انتظار التأكيد' : 'pending confirmation'}
            </p>
          </div>
        )}

        <div className="bg-white border border-[#F2BCD3] p-5">
          <p className="text-xs text-[#A14573] mb-1">
            {lang === 'ar' ? 'المنتجات والمخزون' : 'Catalog & Stock'}
          </p>
          <p className="text-2xl font-semibold text-[#590D35] tabular-nums">{products.length}</p>
          <p className="text-xs text-[#A14573] mt-1 tabular-nums">
            {lowStockProducts} {lang === 'ar' ? 'منتج منخفض المخزون (≤5)' : 'low stock (≤5 units)'}
          </p>
        </div>

        {(canReports || canCustomers) && (
          <div className="bg-white border border-[#F2BCD3] p-5">
            {canReports ? (
              <>
                <p className="text-xs text-[#A14573] mb-1">
                  {lang === 'ar' ? 'صافي الربح التقديري' : 'Net Balance (Rev − Exp)'}
                </p>
                <p
                  className={`text-2xl font-semibold tabular-nums ${
                    netProfit < 0 ? 'text-[#B42318]' : 'text-[#590D35]'
                  }`}
                >
                  {formatEGP(netProfit, lang)}
                </p>
                {canCustomers && (
                  <p className="text-xs text-[#A14573] mt-1 tabular-nums">
                    {customers.length} {lang === 'ar' ? 'عميل مسجل' : 'registered customers'}
                  </p>
                )}
              </>
            ) : (
              <>
                <p className="text-xs text-[#A14573] mb-1">
                  {lang === 'ar' ? 'العملاء المسجلون' : 'Registered Customers'}
                </p>
                <p className="text-2xl font-semibold text-[#590D35] tabular-nums">{customers.length}</p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Revenue vs Expenses Chart + Order Status Breakdown */}
      {(canReports || showOrders) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {canReports && (
            <div className={`${showOrders ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-[#F2BCD3] p-6`}>
              <h2 className="text-sm font-semibold text-[#590D35] mb-5">
                {lang === 'ar' ? 'المبيعات مقابل المصروفات' : 'Revenue vs Expenses'}
              </h2>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#852E5B]">{lang === 'ar' ? 'إجمالي المبيعات' : 'Revenue'}</span>
                    <span className="font-mono font-medium text-[#590D35] tabular-nums">
                      {formatEGP(totalRevenue, lang)}
                    </span>
                  </div>
                  <div className="h-6 bg-[#F8CFE1] w-full overflow-hidden">
                    <div
                      className="h-full bg-[#D81B78] transition-all duration-300"
                      style={{ width: `${Math.min(100, (totalRevenue / maxFinancial) * 100)}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-[#852E5B]">{lang === 'ar' ? 'المصروفات' : 'Expenses'}</span>
                    <span className="font-mono font-medium text-[#590D35] tabular-nums">
                      {formatEGP(totalExpenses, lang)}
                    </span>
                  </div>
                  <div className="h-6 bg-[#F8CFE1] w-full overflow-hidden">
                    <div
                      className="h-full bg-[#852E5B] transition-all duration-300"
                      style={{ width: `${Math.min(100, (totalExpenses / maxFinancial) * 100)}%` }}
                    />
                  </div>
                </div>
                {totalRevenue === 0 && totalExpenses === 0 && (
                  <p className="text-xs text-[#A14573] pt-2">
                    {lang === 'ar'
                      ? 'لا توجد بيانات مالية بعد. تبدأ الإحصائيات تلقائياً عند تسجيل أول طلب أو مصروف.'
                      : 'No financial activity recorded yet. Metrics update automatically as real orders and expenses arrive.'}
                  </p>
                )}
              </div>
            </div>
          )}

          {showOrders && (
            <div className={`${canReports ? 'lg:col-span-5' : 'lg:col-span-12'} bg-white border border-[#F2BCD3] p-6`}>
              <h2 className="text-sm font-semibold text-[#590D35] mb-4">
                {lang === 'ar' ? 'الطلبات حسب الحالة' : 'Orders by Status'}
              </h2>
              <ul className="divide-y divide-[#F7D0E1]">
                {statusCounts.map(({ status, count }) => (
                  <li key={status} className="py-2.5 flex items-center justify-between text-sm">
                    <span className="text-[#852E5B]">{STATUS_LABELS[status][lang]}</span>
                    <span className="font-mono font-medium text-[#590D35] tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Recent Orders */}
      {showOrders && (
        <div className="bg-white border border-[#F2BCD3]">
          <div className="flex items-center justify-between px-6 py-4 border-b border-[#F2BCD3]">
            <h2 className="text-sm font-semibold text-[#590D35]">
              {lang === 'ar' ? 'أحدث الطلبات' : 'Recent Orders'}
            </h2>
            {canOrders && (
              <button
                type="button"
                onClick={() => onNavigate('orders')}
                className="text-xs font-medium text-[#D81B78] hover:underline cursor-pointer"
              >
                {lang === 'ar' ? 'عرض الكل' : 'View All'}
              </button>
            )}
          </div>

          {orders.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#852E5B]">
              {lang === 'ar'
                ? 'لا توجد طلبات حتى الآن. أضيفي أول منتج لبدء استقبال طلبات العملاء.'
                : 'No orders yet. Add your first product to start receiving customer orders.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#FCE4EE] border-b border-[#F2BCD3] text-xs text-[#852E5B]">
                  <tr>
                    <th className="py-2.5 px-5 text-start font-medium">#</th>
                    <th className="py-2.5 px-5 text-start font-medium">{lang === 'ar' ? 'العميل' : 'Customer'}</th>
                    <th className="py-2.5 px-5 text-start font-medium">{lang === 'ar' ? 'المحافظة' : 'Governorate'}</th>
                    <th className="py-2.5 px-5 text-start font-medium">{lang === 'ar' ? 'الحالة' : 'Status'}</th>
                    <th className="py-2.5 px-5 text-end font-medium">{lang === 'ar' ? 'الإجمالي' : 'Total'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F7D0E1]">
                  {orders.slice(0, 8).map((o) => (
                    <tr key={o.id} className="hover:bg-[#FCE4EE]">
                      <td className="py-3 px-5 font-mono text-xs text-[#590D35]">{o.orderNumber}</td>
                      <td className="py-3 px-5 text-[#590D35]">{o.customerName}</td>
                      <td className="py-3 px-5 text-[#852E5B]">
                        {lang === 'ar' ? o.governorateAr : o.governorateEn}
                      </td>
                      <td className="py-3 px-5 text-xs font-medium text-[#590D35]">
                        {STATUS_LABELS[o.status][lang]}
                      </td>
                      <td className="py-3 px-5 text-end font-mono tabular-nums text-[#590D35]">
                        {formatEGP(o.total, lang)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
