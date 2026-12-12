import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building,
  CheckCircle2,
  Clock,
  FilePlus2,
  Users,
} from 'lucide-react';
import {
  LandlordProfile,
  Language,
  Receipt,
  Tenant,
  getCurrentMonthStr,
} from '../types';
import { UI_COPY, formatBillingMonth, formatMoney } from '../i18n';

interface OverviewViewProps {
  profile: LandlordProfile | null;
  tenants: Tenant[];
  receipts: Receipt[];
  loading: boolean;
  currencySymbol: string;
  lang: Language;
  onGoToSettings: () => void;
  onGoToTenants: () => void;
  onCollectForTenant: (tenant: Tenant, month: string) => void;
  onViewReceipt: (receipt: Receipt) => void;
}

export function OverviewView({
  profile,
  tenants,
  receipts,
  loading,
  currencySymbol,
  lang,
  onGoToSettings,
  onGoToTenants,
  onCollectForTenant,
  onViewReceipt,
}: OverviewViewProps) {
  const t = UI_COPY[lang];
  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonthStr());

  const activeTenants = useMemo(
    () => tenants.filter((item) => item.status === 'active'),
    [tenants]
  );

  const monthReceipts = useMemo(
    () =>
      receipts.filter(
        (r) => r.billingMonth === selectedMonth && r.status !== 'void'
      ),
    [receipts, selectedMonth]
  );

  const totalCollectedThisMonth = useMemo(
    () => monthReceipts.reduce((sum, r) => sum + r.amountPaid, 0),
    [monthReceipts]
  );

  const totalOutstandingDues = useMemo(
    () =>
      receipts
        .filter((r) => r.status === 'partial')
        .reduce((sum, r) => sum + r.balanceDue, 0),
    [receipts]
  );

  const receiptByTenantForMonth = useMemo(() => {
    const map = new Map<string, Receipt>();
    for (const r of monthReceipts) {
      const ids = r.tenantIds && r.tenantIds.length > 0 ? r.tenantIds : [r.tenantId];
      for (const tid of ids) {
        if (!map.has(tid)) {
          map.set(tid, r);
        }
      }
    }
    return map;
  }, [monthReceipts]);

  return (
    <div className="space-y-6">
      {/* Prompt to configure House Profile if missing */}
      {!loading && !profile && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Building className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                {t.setupBannerTitle}
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">{t.setupBannerDesc}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoToSettings}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>{t.setupBannerBtn}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.kpiCollected}</p>
          <p className="text-2xl font-bold font-mono-tabular text-emerald-700">
            {formatMoney(totalCollectedThisMonth, currencySymbol)}
          </p>
          <p className="text-xs text-slate-400">
            {formatBillingMonth(selectedMonth, lang)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.kpiPendingDue}</p>
          <p
            className={`text-2xl font-bold font-mono-tabular ${
              totalOutstandingDues > 0 ? 'text-amber-600' : 'text-slate-900'
            }`}
          >
            {formatMoney(totalOutstandingDues, currencySymbol)}
          </p>
          <p className="text-xs text-slate-400">
            {lang === 'bn' ? 'আংশিক পরিশোধিত রসিদ থেকে' : 'Across partial receipts'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.kpiActiveUnits}</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900">
            {activeTenants.length}
          </p>
          <p className="text-xs text-slate-400">
            {lang === 'bn' ? `মোট নথিভুক্ত ${tenants.length}টি` : `${tenants.length} total registered`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-1">
          <p className="text-xs font-medium text-slate-500">{t.kpiReceiptsIssued}</p>
          <p className="text-2xl font-bold font-mono-tabular text-slate-900">
            {monthReceipts.length}
          </p>
          <p className="text-xs text-slate-400">
            {formatBillingMonth(selectedMonth, lang)}
          </p>
        </div>
      </div>

      {/* Monthly Rent Collection Status */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {t.monthlyStatusTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {formatBillingMonth(selectedMonth, lang)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-slate-500" htmlFor="overview-month">
              {t.billingMonth}:
            </label>
            <input
              id="overview-month"
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || getCurrentMonthStr())}
              className="px-3 py-1.5 text-sm font-mono-tabular border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded" />
            ))}
          </div>
        ) : activeTenants.length === 0 ? (
          <div className="p-10 text-center space-y-4">
            <Users className="w-8 h-8 text-slate-400 mx-auto" />
            <div className="space-y-1 max-w-md mx-auto">
              <h3 className="text-base font-semibold text-slate-900">{t.noTenantsYet}</h3>
              <p className="text-sm text-slate-500">{t.noTenantsSub}</p>
            </div>
            <button
              type="button"
              onClick={onGoToTenants}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span>{t.addFirstTenant}</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">{t.unitName}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.tenantName}</th>
                  <th className="py-3 px-4 text-right font-medium">
                    {lang === 'bn' ? 'নির্ধারিত ভাড়া ও বিল' : 'Fixed Rent + Utilities'}
                  </th>
                  <th className="py-3 px-4 text-right font-medium">{t.amountPaid}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.status}</th>
                  <th className="py-3 px-4 text-right font-medium">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {activeTenants.map((tenant) => {
                  const receipt = receiptByTenantForMonth.get(tenant.id);
                  const expectedFixed =
                    tenant.baseRent +
                    tenant.waterBill +
                    tenant.gasBill +
                    tenant.serviceCharge;
                  return (
                    <tr key={tenant.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {tenant.unitName}
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900">{tenant.tenantName}</p>
                        {tenant.phone && (
                          <p className="text-xs text-slate-500 font-mono-tabular">
                            {tenant.phone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-slate-700">
                        <div>{formatMoney(expectedFixed, currencySymbol)}</div>
                        {(tenant.advanceBalance ?? 0) > 0 && (
                          <div className="text-xs text-emerald-700">
                            {lang === 'bn' ? 'অগ্রিম:' : 'Adv:'}{' '}
                            {formatMoney(tenant.advanceBalance ?? 0, currencySymbol)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                        {receipt ? formatMoney(receipt.amountPaid, currencySymbol) : '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {!receipt ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
                            <AlertCircle className="w-3.5 h-3.5" />
                            <span>{t.unpaidLabel}</span>
                          </span>
                        ) : receipt.status === 'paid' ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.paidLabel}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {t.partialLabel} ({formatMoney(receipt.balanceDue, currencySymbol)})
                            </span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {receipt ? (
                          <button
                            type="button"
                            onClick={() => onViewReceipt(receipt)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            <span>{t.viewReceipt}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onCollectForTenant(tenant, selectedMonth)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 transition-colors cursor-pointer"
                          >
                            <FilePlus2 className="w-3.5 h-3.5" />
                            <span>{t.collectNow}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
