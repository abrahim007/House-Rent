import {
  Building2,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { Language, NavView } from '../types';
import { UI_COPY } from '../i18n';

interface SidebarProps {
  activeView: NavView;
  onSelectView: (view: NavView) => void;
  lang: Language;
  onChangeLang: (lang: Language) => void;
  houseName: string;
  userEmail: string;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeView,
  onSelectView,
  lang,
  onChangeLang,
  houseName,
  userEmail,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const t = UI_COPY[lang];

  const navItems: { id: NavView; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: t.navOverview, icon: LayoutDashboard },
    { id: 'collect', label: t.navCollect, icon: PlusCircle },
    { id: 'tenants', label: t.navTenants, icon: Users },
    { id: 'receipts', label: t.navReceipts, icon: FileCheck2 },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const handleNav = (id: NavView) => {
    onSelectView(id);
    onCloseMobile();
  };

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-64">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <Building2 className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="min-w-0">
            <p className="text-base font-bold tracking-tight text-slate-900 truncate">
              {t.brand}
            </p>
            {houseName && (
              <p className="text-xs text-slate-500 truncate">{houseName}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer text-left ${
                isActive
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-3">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => onChangeLang('bn')}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              lang === 'bn'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            বাংলা
          </button>
          <button
            type="button"
            onClick={() => onChangeLang('en')}
            className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              lang === 'en'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            English
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-xs text-slate-500 truncate">{userEmail}</span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 transition-colors shrink-0 cursor-pointer"
            title={t.signOut}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 no-print">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}
