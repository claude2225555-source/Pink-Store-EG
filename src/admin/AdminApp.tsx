import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { collection, doc, getDoc, limit, onSnapshot, query } from 'firebase/firestore';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Boxes,
  ShoppingCart,
  Users,
  TicketPercent,
  Truck,
  Image as ImageIcon,
  Receipt,
  ShieldCheck,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { auth, db, testFirestoreConnection } from '../shared/firebase';
import {
  createInviteKey,
  getRoleLabel,
  hasAdminPermission,
  normalizePermissions,
} from '../shared/permissions';
import type {
  AdminInvite,
  AdminPermissions,
  AdminRole,
  AdminUser,
  Banner,
  Category,
  Coupon,
  Customer,
  Expense,
  InventoryRecord,
  Language,
  Order,
  Product,
  ShippingSetting,
  StoreSettings,
} from '../shared/types';
import { AdminAuthGate } from './components/AdminAuthGate';
import { OverviewView } from './views/OverviewView';
import { ProductsView } from './views/ProductsView';
import { CategoriesView } from './views/CategoriesView';
import { InventoryView } from './views/InventoryView';
import { OrdersView } from './views/OrdersView';
import { CustomersView } from './views/CustomersView';
import { CouponsView } from './views/CouponsView';
import { ShippingView } from './views/ShippingView';
import { BannersView } from './views/BannersView';
import { ExpensesReportsView } from './views/ExpensesReportsView';
import { AdminTeamView } from './views/AdminTeamView';

interface NavItem {
  id: string;
  en: string;
  ar: string;
  Icon: typeof LayoutDashboard;
  requiredPerm?: keyof AdminPermissions;
  ownerOrTeam?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', en: 'Overview', ar: 'نظرة عامة', Icon: LayoutDashboard },
  { id: 'orders', en: 'Orders', ar: 'الطلبات', Icon: ShoppingCart, requiredPerm: 'manageOrders' },
  { id: 'products', en: 'Products', ar: 'المنتجات', Icon: Package, requiredPerm: 'manageProducts' },
  { id: 'inventory', en: 'Inventory', ar: 'المخزون', Icon: Boxes, requiredPerm: 'manageInventory' },
  { id: 'categories', en: 'Categories', ar: 'الأقسام', Icon: FolderTree, requiredPerm: 'manageProducts' },
  { id: 'customers', en: 'Customers', ar: 'العملاء', Icon: Users, requiredPerm: 'manageCustomers' },
  { id: 'coupons', en: 'Coupons', ar: 'الكوبونات', Icon: TicketPercent, requiredPerm: 'manageCoupons' },
  { id: 'shipping', en: 'Shipping', ar: 'الشحن', Icon: Truck, requiredPerm: 'manageShipping' },
  { id: 'banners', en: 'Banners', ar: 'البانرات', Icon: ImageIcon, requiredPerm: 'manageBanners' },
  { id: 'reports', en: 'Expenses & Reports', ar: 'المصروفات والتقارير', Icon: Receipt, requiredPerm: 'manageReports' },
  { id: 'team', en: 'Admin Users', ar: 'فريق الإدارة', Icon: ShieldCheck, ownerOrTeam: true },
];

function parseAdminDoc(id: string, data: Record<string, unknown>): AdminUser {
  const rawRole = String(data.role || 'employee');
  const role: AdminRole =
    rawRole === 'owner' || rawRole === 'admin' || rawRole === 'employee'
      ? rawRole
      : 'employee';
  return {
    id,
    uid: String(data.uid || id),
    email: String(data.email || ''),
    displayName: String(data.displayName || data.email || ''),
    role,
    permissions: normalizePermissions(role, data.permissions as Partial<AdminPermissions> | undefined),
    active: data.active === true,
    invitedBy: typeof data.invitedBy === 'string' ? data.invitedBy : undefined,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export default function AdminApp() {
  const [lang, setLang] = useState<Language>('en');
  const [tab, setTab] = useState<string>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<AdminInvite | null>(null);
  const [currentAdmin, setCurrentAdmin] = useState<AdminUser | null>(null);
  const [revoked, setRevoked] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [shippingSettings, setShippingSettings] = useState<ShippingSetting[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const clearOperationalState = useCallback(() => {
    setProducts([]);
    setInventory([]);
    setCategories([]);
    setOrders([]);
    setCustomers([]);
    setCoupons([]);
    setShippingSettings([]);
    setBanners([]);
    setExpenses([]);
    setAdmins([]);
    setInvites([]);
    setStoreSettings(null);
  }, []);

  const resolveAuthAccess = useCallback(
    async (u: User | null) => {
      if (!u) {
        setSetupNeeded(false);
        setPendingInvite(null);
        setCurrentAdmin(null);
        setRevoked(false);
        clearOperationalState();
        setCheckingAuth(false);
        return;
      }

      setCheckingAuth(true);
      try {
        const setupSnap = await getDoc(doc(db, 'systemConfig', 'ownerSetup'));
        if (!setupSnap.exists()) {
          setSetupNeeded(true);
          setPendingInvite(null);
          setCurrentAdmin(null);
          setRevoked(false);
          clearOperationalState();
          return;
        }

        setSetupNeeded(false);

        if (!u.emailVerified) {
          setCurrentAdmin(null);
          setPendingInvite(null);
          setRevoked(false);
          clearOperationalState();
          return;
        }

        const adminSnap = await getDoc(doc(db, 'admins', u.uid));
        if (adminSnap.exists()) {
          const parsed = parseAdminDoc(adminSnap.id, adminSnap.data() as Record<string, unknown>);
          if (parsed.active) {
            setCurrentAdmin(parsed);
            setRevoked(false);
            setPendingInvite(null);
          } else {
            setCurrentAdmin(null);
            setRevoked(true);
            setPendingInvite(null);
            clearOperationalState();
          }
          return;
        }

        // Check for a pending invitation keyed by SHA-256 of lowercase verified email
        if (u.email) {
          const inviteKey = await createInviteKey(u.email);
          try {
            const invSnap = await getDoc(doc(db, 'adminInvites', inviteKey));
            if (invSnap.exists() && invSnap.data()?.status === 'pending') {
              const raw = invSnap.data() as Omit<AdminInvite, 'id'>;
              setPendingInvite({
                id: invSnap.id,
                ...raw,
                permissions: normalizePermissions(raw.role, raw.permissions),
              });
              setCurrentAdmin(null);
              setRevoked(false);
              clearOperationalState();
              return;
            }
          } catch {
            // No matching invite or permission denied; treat as unauthorized
          }
        }

        setPendingInvite(null);
        setCurrentAdmin(null);
        setRevoked(false);
        clearOperationalState();
      } catch (err) {
        console.error('Auth resolution error:', err);
        setCurrentAdmin(null);
        setPendingInvite(null);
        setRevoked(false);
        clearOperationalState();
      } finally {
        setCheckingAuth(false);
      }
    },
    [clearOperationalState],
  );

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      void resolveAuthAccess(u);
    });
    return () => unsub();
  }, [resolveAuthAccess]);

  // Live watch own admin doc so role edits and instant revocation take effect immediately
  const activeUid = currentAdmin?.uid;
  useEffect(() => {
    if (!activeUid) return;
    const unsub = onSnapshot(
      doc(db, 'admins', activeUid),
      (snap) => {
        if (!snap.exists()) {
          setCurrentAdmin(null);
          setRevoked(true);
          clearOperationalState();
          return;
        }
        const parsed = parseAdminDoc(snap.id, snap.data() as Record<string, unknown>);
        if (!parsed.active) {
          setCurrentAdmin(null);
          setRevoked(true);
          clearOperationalState();
        } else {
          setCurrentAdmin(parsed);
          setRevoked(false);
        }
      },
      (err) => {
        console.error('Admin profile listener error:', err);
      },
    );
    return () => unsub();
  }, [activeUid, clearOperationalState]);

  const canOrders = hasAdminPermission(currentAdmin?.role, currentAdmin?.permissions, currentAdmin?.active, 'manageOrders');
  const canReports = hasAdminPermission(currentAdmin?.role, currentAdmin?.permissions, currentAdmin?.active, 'manageReports');
  const canCustomers = hasAdminPermission(currentAdmin?.role, currentAdmin?.permissions, currentAdmin?.active, 'manageCustomers');
  const canCoupons = hasAdminPermission(currentAdmin?.role, currentAdmin?.permissions, currentAdmin?.active, 'manageCoupons');
  const canTeam =
    Boolean(currentAdmin?.active) &&
    (currentAdmin?.role === 'owner' ||
      hasAdminPermission(currentAdmin?.role, currentAdmin?.permissions, currentAdmin?.active, 'manageTeam'));

  // Permission-gated Firestore listeners to avoid unauthorized reads & console errors
  useEffect(() => {
    if (!currentAdmin || !currentAdmin.active) return;

    const onErr = (label: string) => (err: Error) => {
      console.error(`Firestore listener (${label}) error:`, err);
    };

    const unsubs: (() => void)[] = [
      onSnapshot(
        query(collection(db, 'products'), limit(200)),
        (s) => setProducts(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))),
        onErr('products'),
      ),
      onSnapshot(
        query(collection(db, 'inventory'), limit(200)),
        (s) => setInventory(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InventoryRecord, 'id'>) }))),
        onErr('inventory'),
      ),
      onSnapshot(
        query(collection(db, 'categories'), limit(100)),
        (s) => setCategories(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))),
        onErr('categories'),
      ),
      onSnapshot(
        query(collection(db, 'shippingSettings'), limit(50)),
        (s) => setShippingSettings(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingSetting, 'id'>) }))),
        onErr('shippingSettings'),
      ),
      onSnapshot(
        query(collection(db, 'banners'), limit(50)),
        (s) => setBanners(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, 'id'>) }))),
        onErr('banners'),
      ),
      onSnapshot(
        doc(db, 'storeSettings', 'general'),
        (s) => {
          if (s.exists()) setStoreSettings(s.data() as StoreSettings);
        },
        onErr('storeSettings'),
      ),
    ];

    if (canOrders || canReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'orders'), limit(300)),
          (s) => {
            const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));
            list.sort((a, b) => String(b.orderNumber).localeCompare(String(a.orderNumber)));
            setOrders(list);
          },
          onErr('orders'),
        ),
      );
    } else {
      setOrders([]);
    }

    if (canCustomers) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'customers'), limit(300)),
          (s) => setCustomers(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Customer, 'id'>) }))),
          onErr('customers'),
        ),
      );
    } else {
      setCustomers([]);
    }

    if (canCoupons) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'coupons'), limit(100)),
          (s) => setCoupons(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Coupon, 'id'>) }))),
          onErr('coupons'),
        ),
      );
    } else {
      setCoupons([]);
    }

    if (canReports) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'expenses'), limit(300)),
          (s) => {
            const list = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, 'id'>) }));
            list.sort((a, b) => b.date.localeCompare(a.date));
            setExpenses(list);
          },
          onErr('expenses'),
        ),
      );
    } else {
      setExpenses([]);
    }

    if (canTeam) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'admins'), limit(100)),
          (s) => setAdmins(s.docs.map((d) => parseAdminDoc(d.id, d.data() as Record<string, unknown>))),
          onErr('admins'),
        ),
        onSnapshot(
          query(collection(db, 'adminInvites'), limit(100)),
          (s) =>
            setInvites(
              s.docs.map((d) => {
                const raw = d.data() as Omit<AdminInvite, 'id'>;
                return {
                  id: d.id,
                  ...raw,
                  permissions: normalizePermissions(raw.role, raw.permissions),
                };
              }),
            ),
          onErr('adminInvites'),
        ),
      );
    } else {
      setAdmins([]);
      setInvites([]);
    }

    return () => unsubs.forEach((u) => u());
  }, [currentAdmin?.uid, currentAdmin?.active, canOrders, canReports, canCustomers, canCoupons, canTeam]);

  const visibleNavItems = useMemo(() => {
    if (!currentAdmin) return [];
    return NAV_ITEMS.filter((item) => {
      if (item.ownerOrTeam) return canTeam;
      if (!item.requiredPerm) return true;
      return hasAdminPermission(
        currentAdmin.role,
        currentAdmin.permissions,
        currentAdmin.active,
        item.requiredPerm,
      );
    });
  }, [currentAdmin, canTeam]);

  useEffect(() => {
    if (!currentAdmin || visibleNavItems.length === 0) return;
    if (!visibleNavItems.some((item) => item.id === tab)) {
      setTab(visibleNavItems[0].id);
    }
  }, [currentAdmin, visibleNavItems, tab]);

  if (!user || checkingAuth || setupNeeded || pendingInvite || !currentAdmin || !currentAdmin.active) {
    return (
      <AdminAuthGate
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
        user={user}
        checking={checkingAuth}
        setupNeeded={setupNeeded}
        pendingInvite={pendingInvite}
        revoked={revoked}
        denied={Boolean(user && !checkingAuth && !setupNeeded && !pendingInvite && !revoked && !currentAdmin)}
        onAuthComplete={() => resolveAuthAccess(auth.currentUser)}
      />
    );
  }

  const activeNav = visibleNavItems.find((i) => i.id === tab) || visibleNavItems[0] || NAV_ITEMS[0];

  const handleSelectTab = (id: string) => {
    if (visibleNavItems.some((i) => i.id === id)) {
      setTab(id);
    }
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-[#FCE4EE] text-[#590D35]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#FFE8F2] border-e border-[#F2BCD3] print:hidden">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-[#F2BCD3]">
          <img
            src="/assets/aistudio/image_98bdcf9b.png"
            alt="Pink Store EG"
            className="w-8 h-8 object-contain shrink-0"
          />
          <span className="text-sm font-semibold tracking-tight text-[#590D35]">
            Pink Store EG
          </span>
        </div>
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {visibleNavItems.map(({ id, en, ar, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTab(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FAD4E5] text-[#B81264]'
                    : 'text-[#852E5B] hover:bg-[#FCE4EE] hover:text-[#590D35]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.7} />
                <span className="truncate">{lang === 'ar' ? ar : en}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-[#F2BCD3]">
          <p className="text-xs font-medium text-[#590D35] truncate">
            {currentAdmin.displayName}
          </p>
          <p className="text-[11px] text-[#A14573] truncate mb-2">
            {getRoleLabel(currentAdmin.role, lang)} · {currentAdmin.email}
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#F2BCD3] text-xs font-medium text-[#590D35] hover:border-[#D81B78] cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
            className="fixed inset-0 bg-black/35 cursor-pointer"
          />
          <aside className="relative z-10 w-64 bg-[#FFE8F2] h-full flex flex-col border-e border-[#F2BCD3]">
            <div className="h-16 px-5 flex items-center justify-between border-b border-[#F2BCD3]">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/image_98bdcf9b.png"
                  alt="Pink Store EG"
                  className="w-7 h-7 object-contain shrink-0"
                />
                <span className="text-sm font-semibold text-[#590D35]">Pink Store EG</span>
              </div>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
              {visibleNavItems.map(({ id, en, ar, Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTab(id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium cursor-pointer ${
                    tab === id ? 'bg-[#FAD4E5] text-[#B81264]' : 'text-[#852E5B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{lang === 'ar' ? ar : en}</span>
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-[#F2BCD3]">
              <p className="text-xs font-medium text-[#590D35] truncate">{currentAdmin.displayName}</p>
              <p className="text-[11px] text-[#A14573] truncate mb-2">
                {getRoleLabel(currentAdmin.role, lang)}
              </p>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 border border-[#F2BCD3] text-xs font-medium cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{lang === 'ar' ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-[#FFE8F2] border-b border-[#F2BCD3] px-4 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30 print:hidden">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-1.5 text-[#590D35] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <p className="text-sm text-[#A14573] truncate">
              {getRoleLabel(currentAdmin.role, lang)} <span className="mx-1.5">/</span>
              <span className="text-[#590D35] font-medium">
                {lang === 'ar' ? activeNav.ar : activeNav.en}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
              className="px-2.5 py-1.5 border border-[#F2BCD3] text-xs font-medium text-[#852E5B] hover:text-[#590D35] cursor-pointer"
            >
              {lang === 'en' ? 'العربية' : 'EN'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {tab === 'overview' && (
            <OverviewView
              lang={lang}
              products={products}
              categories={categories}
              orders={orders}
              customers={customers}
              expenses={expenses}
              shippingSettings={shippingSettings}
              storeSettings={storeSettings}
              onNavigate={handleSelectTab}
              canProducts={hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageProducts')}
              canShipping={hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageShipping')}
              canBanners={hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageBanners')}
              canOrders={canOrders}
              canCustomers={canCustomers}
              canReports={canReports}
            />
          )}
          {tab === 'products' &&
            hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageProducts') && (
              <ProductsView
                lang={lang}
                currentUid={user.uid}
                products={products}
                categories={categories}
                storeSettings={storeSettings}
              />
            )}
          {tab === 'inventory' &&
            hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageInventory') && (
              <InventoryView lang={lang} products={products} inventory={inventory} />
            )}
          {tab === 'categories' &&
            hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageProducts') && (
              <CategoriesView
                lang={lang}
                currentUid={user.uid}
                categories={categories}
                storeSettings={storeSettings}
              />
            )}
          {tab === 'orders' && canOrders && (
            <OrdersView
              lang={lang}
              orders={orders}
              canCustomers={canCustomers}
              canCoupons={canCoupons}
            />
          )}
          {tab === 'customers' && canCustomers && (
            <CustomersView lang={lang} customers={customers} orders={orders} />
          )}
          {tab === 'coupons' && canCoupons && <CouponsView lang={lang} coupons={coupons} />}
          {tab === 'shipping' &&
            hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageShipping') && (
              <ShippingView
                lang={lang}
                shippingSettings={shippingSettings}
                storeSettings={storeSettings}
              />
            )}
          {tab === 'banners' &&
            hasAdminPermission(currentAdmin.role, currentAdmin.permissions, currentAdmin.active, 'manageBanners') && (
              <BannersView
                lang={lang}
                currentUid={user.uid}
                banners={banners}
                storeSettings={storeSettings}
              />
            )}
          {tab === 'reports' && canReports && (
            <ExpensesReportsView
              lang={lang}
              currentUid={user.uid}
              expenses={expenses}
              orders={orders}
              products={products}
            />
          )}
          {tab === 'team' && canTeam && (
            <AdminTeamView
              lang={lang}
              currentAdmin={currentAdmin}
              admins={admins}
              invites={invites}
            />
          )}
        </main>
      </div>
    </div>
  );
}
