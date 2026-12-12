import { useMemo, useState } from 'react';
import { Ban, CheckCircle2, Clock, FileText, Printer, Search } from 'lucide-react';
import { Language, Receipt, ReceiptStatus } from '../types';
import {
  UI_COPY,
  formatBillingMonth,
  formatMoney,
  getPaymentMethodLabel,
  getReceiptStatusLabel,
} from '../i18n';

interface ReceiptsViewProps {
  receipts: Receipt[];
  loading: boolean;
  currencySymbol: string;
  lang: Language;
  onSelectReceipt: (receipt: Receipt) => void;
  onGoToCollect: () => void;
}

export function ReceiptsView({
  receipts,
  loading,
  currencySymbol,
  lang,
  onSelectReceipt,
  onGoToCollect,
}: ReceiptsViewProps) {
  const t = UI_COPY[lang];
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ReceiptStatus>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return receipts.filter((r) => {
      if (monthFilter && r.billingMonth !== monthFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.receiptNo.toLowerCase().includes(q) ||
        r.tenantName.toLowerCase().includes(q) ||
        r.unitName.toLowerCase().includes(q)
      );
    });
  }, [receipts, search, monthFilter, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          <input
            type="month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label={t.monthFilter}
            className="px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
          {monthFilter && (
            <button
              type="button"
              onClick={() => setMonthFilter('')}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              {t.allMonths}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start">
          {(['all', 'paid', 'partial', 'void'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all'
                ? t.all
                : st === 'paid'
                ? t.paidLabel
                : st === 'partial'
                ? t.partialLabel
                : t.voidLabel}
            </button>
          ))}
        </div>
      </div>

      {/* Table / Loading / Empty */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 bg-slate-100 rounded" />
          ))}
        </div>
      ) : receipts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <FileText className="w-8 h-8 text-slate-400 mx-auto" />
          <div className="space-y-1 max-w-md mx-auto">
            <h3 className="text-base font-semibold text-slate-900">{t.noReceiptsYet}</h3>
            <p className="text-sm text-slate-500">{t.noReceiptsSub}</p>
          </div>
          <button
            type="button"
            onClick={onGoToCollect}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <span>{t.primaryCta}</span>
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-3 px-4 text-left font-medium">{t.receiptNo}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.unitName}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.tenantName}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.billingMonth}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.paymentMethod}</th>
                  <th className="py-3 px-4 text-right font-medium">{t.amountPaid}</th>
                  <th className="py-3 px-4 text-left font-medium">{t.status}</th>
                  <th className="py-3 px-4 text-right font-medium">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((receipt) => (
                  <tr
                    key={receipt.id}
                    onClick={() => onSelectReceipt(receipt)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 font-mono-tabular text-xs font-semibold text-slate-900 whitespace-nowrap">
                      {receipt.receiptNo}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {receipt.unitName}
                    </td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                      {receipt.tenantName}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {formatBillingMonth(receipt.billingMonth, lang)}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {getPaymentMethodLabel(receipt.paymentMethod, lang)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {formatMoney(receipt.amountPaid, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {receipt.status === 'paid' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{getReceiptStatusLabel(receipt.status, lang)}</span>
                        </span>
                      ) : receipt.status === 'partial' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{getReceiptStatusLabel(receipt.status, lang)}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700">
                          <Ban className="w-3.5 h-3.5" />
                          <span>{getReceiptStatusLabel(receipt.status, lang)}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectReceipt(receipt);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 bg-white text-slate-800 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>{t.viewReceipt}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
