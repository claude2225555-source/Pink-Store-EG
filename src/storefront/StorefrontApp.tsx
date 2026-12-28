import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, testFirestoreConnection } from '../shared/firebase';
import type {
  Banner,
  CartItem,
  Category,
  Language,
  Product,
  ShippingSetting,
  StoreSettings,
} from '../shared/types';
import { pickLocalized } from '../shared/i18n';
import { detectInitialLanguage } from '../shared/commerce';
import { routeToSearch, searchToRoute } from '../shared/routing';
import { Header, type StorefrontRoute } from './components/Header';
import { Footer } from './components/Footer';
import { CartDrawer } from './components/CartDrawer';
import { WhatsAppFloat } from './components/WhatsAppFloat';
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { ContactPage } from './pages/ContactPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderSuccessPage } from './pages/OrderSuccessPage';
import { TrackOrderPage } from './pages/TrackOrderPage';
import { AccountPage } from './pages/AccountPage';
import { PolicyPage } from './pages/PolicyPage';

const CART_STORAGE_KEY = 'pink_store_eg_cart_v1';
const LANG_STORAGE_KEY = 'pink_store_eg_lang_v1';

export default function StorefrontApp() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
      const browserLangs = navigator.languages?.length
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : [];
      return detectInitialLanguage(saved, browserLangs);
    } catch {
      return 'en';
    }
  });
  const [route, setRoute] = useState<StorefrontRoute>(() => {
    try {
      return searchToRoute(window.location.search);
    } catch {
      return { page: 'home' };
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as CartItem[]) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [user, setUser] = useState<User | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [shippingSettings, setShippingSettings] = useState<ShippingSetting[]>([]);
  const [storeSettings, setStoreSettings] = useState<StoreSettings | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage errors
    }
  }, [cart]);

  useEffect(() => {
    testFirestoreConnection();
    const unsubAuth = onAuthStateChanged(auth, (u) => setUser(u));

    const unsubProducts = onSnapshot(
      query(collection(db, 'products'), where('active', '==', true), limit(100)),
      (snap) => {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) })));
        setLoadingCatalog(false);
      },
      (err) => {
        console.error('Products listener error:', err);
        setLoadingCatalog(false);
      },
    );

    const unsubCategories = onSnapshot(
      query(collection(db, 'categories'), where('active', '==', true), limit(50)),
      (snap) => {
        setCategories(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) })));
      },
      (err) => console.error('Categories listener error:', err),
    );

    const unsubBanners = onSnapshot(
      query(collection(db, 'banners'), where('active', '==', true), limit(20)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Banner, 'id'>) }));
        list.sort((a, b) => a.sortOrder - b.sortOrder);
        setBanners(list);
      },
      (err) => console.error('Banners listener error:', err),
    );

    const unsubShipping = onSnapshot(
      query(collection(db, 'shippingSettings'), where('active', '==', true), limit(50)),
      (snap) => {
        setShippingSettings(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ShippingSetting, 'id'>) })),
        );
      },
      (err) => console.error('Shipping settings listener error:', err),
    );

    const unsubSettings = onSnapshot(
      doc(db, 'storeSettings', 'general'),
      (snap) => {
        if (snap.exists()) {
          setStoreSettings(snap.data() as StoreSettings);
        }
      },
      (err) => console.error('Store settings listener error:', err),
    );

    return () => {
      unsubAuth();
      unsubProducts();
      unsubCategories();
      unsubBanners();
      unsubShipping();
      unsubSettings();
    };
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(searchToRoute(window.location.search));
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (next: StorefrontRoute) => {
    setRoute(next);
    try {
      const nextSearch = routeToSearch(next);
      const nextUrl = `${window.location.pathname}${nextSearch}`;
      const curUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== curUrl) {
        window.history.pushState(null, '', nextUrl);
      }
    } catch {
      // Ignore history API errors in restricted iframes
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAddToCart = (incoming: CartItem) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.key === incoming.key);
      if (existing) {
        return prev.map((i) =>
          i.key === incoming.key
            ? { ...i, quantity: Math.min(incoming.maxStock, i.quantity + incoming.quantity) }
            : i,
        );
      }
      return [...prev, incoming];
    });
    setCartOpen(true);
  };

  const handleUpdateQty = (key: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setCart((prev) => prev.map((i) => (i.key === key ? { ...i, quantity: nextQty } : i)));
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((i) => i.key !== key));
  };

  const cartCount = cart.reduce((s, i) => s + i.quantity, 0);
  const announcement = storeSettings
    ? pickLocalized(lang, storeSettings.announcementEn, storeSettings.announcementAr)
    : '';

  return (
    <div className="min-h-screen flex flex-col bg-[#FCE4EE] text-[#590D35]">
      <Header
        lang={lang}
        onToggleLang={() => setLang((l) => (l === 'en' ? 'ar' : 'en'))}
        route={route}
        onNavigate={navigate}
        cartCount={cartCount}
        onOpenCart={() => setCartOpen(true)}
        announcement={announcement}
      />

      <main className="flex-1">
        {route.page === 'home' && (
          <HomePage
            lang={lang}
            banners={banners}
            categories={categories}
            products={products}
            loading={loadingCatalog}
            onNavigate={navigate}
          />
        )}

        {route.page === 'shop' && (
          <CatalogPage
            key={`${route.categoryId || 'all'}-${route.filter || 'all'}`}
            lang={lang}
            products={products}
            categories={categories}
            loading={loadingCatalog}
            initialCategoryId={route.categoryId}
            initialFilter={route.filter}
            onSelectProduct={(productId) => navigate({ page: 'product', productId })}
          />
        )}

        {route.page === 'categories' && (
          <CategoriesPage
            lang={lang}
            categories={categories}
            onSelectCategory={(categoryId) => navigate({ page: 'shop', categoryId })}
          />
        )}

        {route.page === 'contact' && (
          <ContactPage lang={lang} settings={storeSettings} />
        )}

        {route.page === 'product' && (
          <ProductDetailPage
            productId={route.productId}
            products={products}
            categories={categories}
            lang={lang}
            onBack={() => navigate({ page: 'shop' })}
            onAddToCart={handleAddToCart}
          />
        )}

        {route.page === 'checkout' && (
          <CheckoutPage
            lang={lang}
            user={user}
            items={cart}
            shippingSettings={shippingSettings}
            storeSettings={storeSettings}
            onOrderComplete={(orderNumber, phone, total) => {
              setCart([]);
              navigate({ page: 'order-success', orderNumber, phone, total });
            }}
            onBackToShop={() => navigate({ page: 'shop' })}
          />
        )}

        {route.page === 'order-success' && (
          <OrderSuccessPage
            lang={lang}
            orderNumber={route.orderNumber}
            phone={route.phone}
            total={route.total}
            whatsappNumber={storeSettings?.whatsappNumber}
            onTrack={() => navigate({ page: 'track' })}
            onContinue={() => navigate({ page: 'shop' })}
          />
        )}

        {route.page === 'track' && <TrackOrderPage lang={lang} />}

        {route.page === 'account' && <AccountPage lang={lang} user={user} />}

        {route.page === 'policy' && (
          <PolicyPage
            lang={lang}
            kind={route.kind}
            shippingSettings={shippingSettings}
            storeSettings={storeSettings}
          />
        )}
      </main>

      <Footer lang={lang} settings={storeSettings} onNavigate={navigate} />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        lang={lang}
        items={cart}
        freeShippingThreshold={storeSettings?.freeShippingThreshold ?? 0}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onCheckout={() => {
          setCartOpen(false);
          navigate({ page: 'checkout' });
        }}
      />

      <WhatsAppFloat whatsappNumber={storeSettings?.whatsappNumber} lang={lang} />
    </div>
  );
}
