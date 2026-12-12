import { Timestamp } from 'firebase/firestore';

export type Language = 'bn' | 'en';
export type NavView = 'overview' | 'collect' | 'tenants' | 'receipts' | 'settings';
export type TenantStatus = 'active' | 'vacated';
export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'bank' | 'other';
export type ReceiptStatus = 'paid' | 'partial' | 'void';

export const SCHEMA_LIMITS = {
  HOUSE_NAME_MAX: 100,
  LANDLORD_NAME_MAX: 80,
  PHONE_MAX: 30,
  ADDRESS_MAX: 200,
  CURRENCY_MAX: 5,
  RECEIPT_NOTE_MAX: 250,
  UNIT_NAME_MAX: 40,
  TENANT_NAME_MAX: 80,
  RECEIPT_UNIT_NAME_MAX: 150,
  RECEIPT_TENANT_NAME_MAX: 150,
  NID_MAX: 40,
  RECEIPT_NO_MAX: 40,
  TX_REF_MAX: 80,
  NOTES_MAX: 250,
} as const;

export interface AdvanceScheduleStep {
  fromMonth: string; // YYYY-MM
  toMonth: string;   // YYYY-MM
  amount: number;
}

export interface ReceiptUnitLine {
  tenantId: string;
  unitName: string;
  tenantName: string;
  baseRent: number;
  waterBill: number;
  gasBill: number;
  serviceCharge: number;
  advanceDeducted: number;
  advanceBalanceAfter: number;
}

export interface LandlordProfile {
  ownerId: string;
  houseName: string;
  landlordName: string;
  phone: string;
  address: string;
  currencySymbol: string;
  receiptNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Tenant {
  id: string;
  ownerId: string;
  unitName: string;
  tenantName: string;
  phone: string;
  nidOrId: string;
  baseRent: number;
  waterBill: number;
  gasBill: number;
  serviceCharge: number;
  securityDeposit: number;
  advanceBalance?: number;
  monthlyAdvanceDeduction?: number;
  advanceSchedule?: AdvanceScheduleStep[];
  moveInDate: string;
  status: TenantStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Receipt {
  id: string;
  ownerId: string;
  tenantId: string;
  tenantIds?: string[];
  unitBreakdown?: ReceiptUnitLine[];
  receiptNo: string;
  unitName: string;
  tenantName: string;
  tenantPhone: string;
  houseName: string;
  landlordName: string;
  landlordPhone: string;
  houseAddress: string;
  billingMonth: string;
  paymentDate: string;
  baseRent: number;
  waterBill: number;
  gasBill: number;
  electricityBill: number;
  serviceCharge: number;
  otherCharges: number;
  previousDue: number;
  discount: number;
  advanceDeducted?: number;
  advanceBalanceAfter?: number;
  totalPayable: number;
  amountPaid: number;
  balanceDue: number;
  paymentMethod: PaymentMethod;
  transactionRef: string;
  notes: string;
  status: ReceiptStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function sanitizeStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function sanitizeNonNeg(value: number | string): number {
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100) / 100;
}

export function getCurrentMonthStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function addMonthsToYM(ym: string, delta: number): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return getCurrentMonthStr();
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  if (!Number.isFinite(y) || !Number.isFinite(m)) return getCurrentMonthStr();
  const dt = new Date(y, m + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function getScheduledAdvanceDeduction(
  tenant: Tenant,
  billingMonth: string
): { amount: number; matchedRule: AdvanceScheduleStep | null } {
  const schedule = tenant.advanceSchedule ?? [];
  for (const rule of schedule) {
    if (
      rule.fromMonth &&
      rule.toMonth &&
      billingMonth >= rule.fromMonth &&
      billingMonth <= rule.toMonth
    ) {
      return { amount: sanitizeNonNeg(rule.amount), matchedRule: rule };
    }
  }
  return {
    amount: sanitizeNonNeg(tenant.monthlyAdvanceDeduction ?? 0),
    matchedRule: null,
  };
}

export function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateReceiptNo(billingMonth: string): string {
  const compactMonth = billingMonth.replace(/[^0-9]/g, '').slice(0, 6) || '000000';
  const rand = Math.floor(1000 + Math.random() * 9000);
  const ts = Date.now().toString(36).toUpperCase().slice(-3);
  return `RCP-${compactMonth}-${ts}${rand}`;
}
