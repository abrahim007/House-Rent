import { Language, Receipt } from '../types';
import {
  UI_COPY,
  formatBillingMonth,
  formatMoney,
  getPaymentMethodLabel,
  getReceiptStatusLabel,
} from '../i18n';

interface PrintableReceiptProps {
  receipt: Receipt;
  currencySymbol: string;
  receiptLang: Language;
  copyLabel?: string;
}

export function PrintableReceipt({
  receipt,
  currencySymbol,
  receiptLang,
  copyLabel,
}: PrintableReceiptProps) {
  const t = UI_COPY[receiptLang];

  const lineItems: { label: string; amount: number; isDiscount?: boolean }[] = [
    { label: t.baseRent, amount: receipt.baseRent },
  ];
  if (receipt.waterBill > 0) lineItems.push({ label: t.waterBill, amount: receipt.waterBill });
  if (receipt.gasBill > 0) lineItems.push({ label: t.gasBill, amount: receipt.gasBill });
  if (receipt.electricityBill > 0) lineItems.push({ label: t.electricityBill, amount: receipt.electricityBill });
  if (receipt.serviceCharge > 0) lineItems.push({ label: t.serviceCharge, amount: receipt.serviceCharge });
  if (receipt.otherCharges > 0) lineItems.push({ label: t.otherCharges, amount: receipt.otherCharges });
  if (receipt.previousDue > 0) lineItems.push({ label: t.previousDue, amount: receipt.previousDue });
  if (receipt.discount > 0) lineItems.push({ label: t.discount, amount: receipt.discount, isDiscount: true });
  if ((receipt.advanceDeducted ?? 0) > 0) {
    lineItems.push({
      label: t.advanceDeducted,
      amount: receipt.advanceDeducted ?? 0,
      isDiscount: true,
    });
  }

  const statusColorClass =
    receipt.status === 'paid'
      ? 'text-emerald-700 border-emerald-600'
      : receipt.status === 'partial'
      ? 'text-amber-700 border-amber-600'
      : 'text-rose-700 border-rose-600';

  return (
    <div className="bg-white border border-slate-300 rounded-lg p-6 text-slate-900 print-break-inside-avoid">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-300">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <h3 className="text-xl font-bold tracking-tight text-slate-900">
              {receipt.houseName}
            </h3>
            {copyLabel && (
              <span className="text-xs font-medium text-slate-500 border border-slate-300 px-2 py-0.5 rounded">
                {copyLabel}
              </span>
            )}
          </div>
          {receipt.houseAddress && (
            <p className="text-xs text-slate-600">{receipt.houseAddress}</p>
          )}
          <p className="text-xs text-slate-600">
            {receipt.landlordName}
            {receipt.landlordPhone ? ` · ${receipt.landlordPhone}` : ''}
          </p>
        </div>

        <div className="text-right space-y-1">
          <p className="text-xs font-semibold tracking-wider text-slate-500">
            {t.receiptHeading}
          </p>
          <p className="text-sm font-bold font-mono-tabular text-slate-900">
            {receipt.receiptNo}
          </p>
          <div
            className={`inline-block border px-2 py-0.5 rounded text-xs font-bold tracking-wide uppercase tabular-nums mt-1 ${statusColorClass}`}
          >
            {getReceiptStatusLabel(receipt.status, receiptLang)}
          </div>
        </div>
      </div>

      {/* Tenant & Billing Metadata */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-b border-slate-200 text-sm">
        <div>
          <p className="text-xs text-slate-500">{t.tenantName}</p>
          <p className="font-semibold text-slate-900 mt-0.5">{receipt.tenantName}</p>
          {receipt.tenantPhone && (
            <p className="text-xs text-slate-500 font-mono-tabular">{receipt.tenantPhone}</p>
          )}
        </div>
        <div>
          <p className="text-xs text-slate-500">{t.unitName}</p>
          <p className="font-semibold text-slate-900 mt-0.5">{receipt.unitName}</p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{t.billingMonth}</p>
          <p className="font-semibold text-slate-900 mt-0.5">
            {formatBillingMonth(receipt.billingMonth, receiptLang)}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">{t.paymentDate}</p>
          <p className="font-semibold font-mono-tabular text-slate-900 mt-0.5">
            {receipt.paymentDate}
          </p>
        </div>
      </div>

      {/* Multi-Unit Breakdown if >1 unit */}
      {receipt.unitBreakdown && receipt.unitBreakdown.length > 1 && (
        <div className="py-3 border-b border-slate-200 space-y-1.5">
          <p className="text-xs font-medium text-slate-500">
            {receiptLang === 'bn'
              ? `অন্তর্ভুক্ত ইউনিটসমূহ (${receipt.unitBreakdown.length}টি)`
              : `Included Units (${receipt.unitBreakdown.length})`}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs">
            {receipt.unitBreakdown.map((u) => (
              <div
                key={u.tenantId}
                className="flex justify-between text-slate-700 py-0.5"
              >
                <span>
                  {u.unitName} ({u.tenantName})
                </span>
                <span className="font-mono-tabular text-slate-900">
                  {formatMoney(
                    u.baseRent + u.waterBill + u.gasBill + u.serviceCharge,
                    currencySymbol
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Itemized Breakdown Table */}
      <div className="py-3">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2 text-left font-medium">
                {receiptLang === 'bn' ? 'বিবরণ' : 'Description'}
              </th>
              <th className="py-2 text-right font-medium">
                {receiptLang === 'bn' ? 'পরিমাণ' : 'Amount'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {lineItems.map((item) => (
              <tr key={item.label}>
                <td className="py-2 text-slate-700">{item.label}</td>
                <td className="py-2 text-right font-mono-tabular text-slate-900">
                  {item.isDiscount ? '-' : ''}
                  {formatMoney(item.amount, currencySymbol)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals & Payment Summary */}
      <div className="border-t border-slate-300 pt-3 space-y-1.5 text-sm">
        <div className="flex justify-between text-slate-700">
          <span>{t.totalPayable}</span>
          <span className="font-semibold font-mono-tabular text-slate-900">
            {formatMoney(receipt.totalPayable, currencySymbol)}
          </span>
        </div>
        <div className="flex justify-between items-center text-base font-bold text-slate-900 pt-1">
          <span>{t.amountPaid}</span>
          <span className="font-mono-tabular text-emerald-700">
            {formatMoney(receipt.amountPaid, currencySymbol)}
          </span>
        </div>
        {receipt.balanceDue > 0 && (
          <div className="flex justify-between text-sm font-semibold text-amber-700">
            <span>{t.balanceDue}</span>
            <span className="font-mono-tabular">
              {formatMoney(receipt.balanceDue, currencySymbol)}
            </span>
          </div>
        )}
        {((receipt.advanceDeducted ?? 0) > 0 || (receipt.advanceBalanceAfter ?? 0) > 0) && (
          <div className="mt-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded flex justify-between text-xs text-slate-700">
            <span>{t.advanceBalanceAfter}</span>
            <span className="font-mono-tabular font-semibold text-slate-900">
              {formatMoney(receipt.advanceBalanceAfter ?? 0, currencySymbol)}
            </span>
          </div>
        )}
        <div className="pt-2 text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            {t.paymentMethod}:{' '}
            <strong className="font-medium text-slate-800">
              {getPaymentMethodLabel(receipt.paymentMethod, receiptLang)}
            </strong>
          </span>
          {receipt.transactionRef && (
            <span className="font-mono-tabular">
              Ref: {receipt.transactionRef}
            </span>
          )}
        </div>
        {receipt.notes && (
          <p className="text-xs text-slate-600 pt-1">
            {t.notes}: {receipt.notes}
          </p>
        )}
      </div>

      {/* Signatures */}
      <div className="mt-8 pt-4 border-t border-slate-200 grid grid-cols-2 gap-8">
        <div className="pt-6">
          <div className="border-t border-slate-400 pt-1.5 text-xs text-slate-600">
            {t.tenantSignature}
          </div>
        </div>
        <div className="pt-6 text-right">
          <div className="border-t border-slate-400 pt-1.5 text-xs text-slate-600">
            {t.landlordSignature}
          </div>
        </div>
      </div>
    </div>
  );
}
