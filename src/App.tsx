import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { Menu, PlusCircle } from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { LandlordProfile, Language, NavView, Receipt, Tenant } from './types';
import { UI_COPY } from './i18n';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { Sidebar } from './components/Sidebar';
import { OverviewView } from './components/OverviewView';
import { CollectRentView } from './components/CollectRentView';
import { TenantsView } from './components/TenantsView';
import { ReceiptsView } from './components/ReceiptsView';
import { HouseSettingsView } from './components/HouseSettingsView';
import { ReceiptPreviewModal } from './components/ReceiptPreviewModal';

function RentManagerApp() {
  const [lang, setLang] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('bashavara_lang');
      return saved === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [activeView, setActiveView] = useState<NavView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [profile, setProfile] = useState<LandlordProfile | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [preselectTenantId, setPreselectTenantId] = useState<string | null>(null);
  const [preselectMonth, setPreselectMonth] = useState<string | null>(null);
  const [activeReceiptId, setActiveReceiptId] = useState<string | null>(null);

  function handleChangeLang(next: Language) {
    setLang(next);
    try {
      localStorage.setItem('bashavara_lang', next);
    } catch {
      // Ignore storage failures
    }
  }

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setTenants([]);
        setReceipts([]);
        setDataLoading(false);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid) return;
    setDataLoading(true);

    const profilePath = `landlordProfiles/${uid}`;
    const unsubProfile = onSnapshot(
      doc(db, 'landlordProfiles', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as LandlordProfile);
        } else {
          setProfile(null);
        }
      },
      (err) => {
        handleFirestoreError(err, OperationType.GET, profilePath);
      }
    );

    const tenantsQuery = query(
      collection(db, 'tenants'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const unsubTenants = onSnapshot(
      tenantsQuery,
      (snap) => {
        const list: Tenant[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Tenant, 'id'>),
          }))
          .sort((a, b) => a.unitName.localeCompare(b.unitName));
        setTenants(list);
        setDataLoading(false);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'tenants');
      }
    );

    const receiptsQuery = query(
      collection(db, 'receipts'),
      where('ownerId', '==', uid),
      limit(300)
    );
    const unsubReceipts = onSnapshot(
      receiptsQuery,
      (snap) => {
        const list: Receipt[] = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<Receipt, 'id'>),
          }))
          .sort((a, b) => {
            const ta = a.createdAt?.toMillis?.() ?? 0;
            const tb = b.createdAt?.toMillis?.() ?? 0;
            return tb - ta;
          });
        setReceipts(list);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'receipts');
      }
    );

    return () => {
      unsubProfile();
      unsubTenants();
      unsubReceipts();
    };
  }, [authReady, uid]);

  const activeReceipt = useMemo(
    () => receipts.find((r) => r.id === activeReceiptId) || null,
    [receipts, activeReceiptId]
  );

  const t = UI_COPY[lang];
  const currencySymbol = profile?.currencySymbol || '৳';

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm text-slate-500">{t.loadingAccount}</p>
      </div>
    );
  }

  if (!user) {
    return <AuthGate lang={lang} onChangeLang={handleChangeLang} />;
  }

  const pageTitleMap: Record<NavView, string> = {
    overview: t.navOverview,
    collect: t.navCollect,
    tenants: t.navTenants,
    receipts: t.navReceipts,
    settings: t.navSettings,
  };

  function handleCollectForTenant(tenant: Tenant, month?: string) {
    setPreselectTenantId(tenant.id);
    setPreselectMonth(month || null);
    setActiveView('collect');
  }

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        activeView={activeView}
        onSelectView={(v) => {
          if (v === 'collect') {
            setPreselectTenantId(null);
            setPreselectMonth(null);
          }
          setActiveView(v);
        }}
        lang={lang}
        onChangeLang={handleChangeLang}
        houseName={profile?.houseName || ''}
        userEmail={user.email || ''}
        onSignOut={() => signOut(auth)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract (Hidden when printing receipt) */}
        <header className="no-print bg-white border-b border-slate-200 px-5 lg:px-8 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                {profile?.houseName || t.brand}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {pageTitleMap[activeView]}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setPreselectTenantId(null);
              setPreselectMonth(null);
              setActiveView('collect');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t.primaryCta}</span>
          </button>
        </header>

        <main className="no-print flex-1 p-5 lg:p-8 max-w-7xl w-full mx-auto">
          {activeView === 'overview' && (
            <OverviewView
              profile={profile}
              tenants={tenants}
              receipts={receipts}
              loading={dataLoading}
              currencySymbol={currencySymbol}
              lang={lang}
              onGoToSettings={() => setActiveView('settings')}
              onGoToTenants={() => setActiveView('tenants')}
              onCollectForTenant={handleCollectForTenant}
              onViewReceipt={(r) => setActiveReceiptId(r.id)}
            />
          )}

          {activeView === 'collect' && (
            <CollectRentView
              ownerId={user.uid}
              defaultDisplayName={user.displayName || ''}
              profile={profile}
              tenants={tenants}
              receipts={receipts}
              currencySymbol={currencySymbol}
              lang={lang}
              preselectedTenantId={preselectTenantId}
              preselectedMonth={preselectMonth}
              onGoToTenants={() => setActiveView('tenants')}
              onReceiptIssued={(created) => {
                setActiveReceiptId(created.id);
                setActiveView('receipts');
              }}
            />
          )}

          {activeView === 'tenants' && (
            <TenantsView
              ownerId={user.uid}
              tenants={tenants}
              loading={dataLoading}
              currencySymbol={currencySymbol}
              lang={lang}
              onCollectForTenant={(tenant) => handleCollectForTenant(tenant)}
            />
          )}

          {activeView === 'receipts' && (
            <ReceiptsView
              receipts={receipts}
              loading={dataLoading}
              currencySymbol={currencySymbol}
              lang={lang}
              onSelectReceipt={(r) => setActiveReceiptId(r.id)}
              onGoToCollect={() => setActiveView('collect')}
            />
          )}

          {activeView === 'settings' && (
            <HouseSettingsView
              ownerId={user.uid}
              profile={profile}
              defaultDisplayName={user.displayName || ''}
              lang={lang}
            />
          )}
        </main>
      </div>

      {activeReceipt && (
        <ReceiptPreviewModal
          receipt={activeReceipt}
          currencySymbol={currencySymbol}
          uiLang={lang}
          onClose={() => setActiveReceiptId(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <RentManagerApp />
    </ErrorBoundary>
  );
}
