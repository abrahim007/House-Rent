import { Language, PaymentMethod, Receipt, ReceiptStatus } from './types';

export const MONTH_NAMES_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const MONTH_NAMES_BN = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
];

export function formatBillingMonth(ym: string, lang: Language): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const year = parts[0];
  const monthIdx = parseInt(parts[1], 10) - 1;
  if (monthIdx < 0 || monthIdx > 11) return ym;
  if (lang === 'bn') {
    return `${MONTH_NAMES_BN[monthIdx]} ${year}`;
  }
  return `${MONTH_NAMES_EN[monthIdx]} ${year}`;
}

export function formatMoney(amount: number, currencySymbol = '৳'): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currencySymbol}${formatted}`;
}

export function getPaymentMethodLabel(method: PaymentMethod, lang: Language): string {
  const labels: Record<PaymentMethod, { bn: string; en: string }> = {
    cash: { bn: 'নগদ (Cash)', en: 'Cash' },
    bkash: { bn: 'বিকাশ (bKash)', en: 'bKash' },
    nagad: { bn: 'নগদ (Nagad)', en: 'Nagad' },
    bank: { bn: 'ব্যাংক ট্রান্সফার', en: 'Bank Transfer' },
    other: { bn: 'অন্যান্য', en: 'Other' },
  };
  return labels[method]?.[lang] ?? method;
}

export function getReceiptStatusLabel(status: ReceiptStatus, lang: Language): string {
  const labels: Record<ReceiptStatus, { bn: string; en: string }> = {
    paid: { bn: 'পরিশোধিত', en: 'Paid' },
    partial: { bn: 'আংশিক পরিশোধ', en: 'Partial' },
    void: { bn: 'বাতিল', en: 'Void' },
  };
  return labels[status]?.[lang] ?? status;
}

export function buildShareableReceiptText(
  receipt: Receipt,
  currencySymbol: string,
  lang: Language
): string {
  const monthText = formatBillingMonth(receipt.billingMonth, lang);
  const methodText = getPaymentMethodLabel(receipt.paymentMethod, lang);
  const statusText = getReceiptStatusLabel(receipt.status, lang);

  if (lang === 'bn') {
    const lines = [
      `*বাড়িভাড়ার রসিদ (${receipt.houseName})*`,
      `রসিদ নং: ${receipt.receiptNo}`,
      `মাস: ${monthText} | তারিখ: ${receipt.paymentDate}`,
      `ফ্ল্যাট: ${receipt.unitName} | ভাড়াটিয়া: ${receipt.tenantName}`,
      `--------------------------------`,
      ...(receipt.unitBreakdown && receipt.unitBreakdown.length > 1
        ? [
            ...receipt.unitBreakdown.map(
              (u) =>
                `• ${u.unitName}: মূল ভাড়া ${formatMoney(u.baseRent, currencySymbol)}`
            ),
            `--------------------------------`,
          ]
        : []),
      `মূল ভাড়া: ${formatMoney(receipt.baseRent, currencySymbol)}`,
    ];
    if (receipt.waterBill > 0) lines.push(`পানির বিল: ${formatMoney(receipt.waterBill, currencySymbol)}`);
    if (receipt.gasBill > 0) lines.push(`গ্যাস বিল: ${formatMoney(receipt.gasBill, currencySymbol)}`);
    if (receipt.electricityBill > 0) lines.push(`বিদ্যুৎ বিল: ${formatMoney(receipt.electricityBill, currencySymbol)}`);
    if (receipt.serviceCharge > 0) lines.push(`সার্ভিস চার্জ: ${formatMoney(receipt.serviceCharge, currencySymbol)}`);
    if (receipt.otherCharges > 0) lines.push(`অন্যান্য চার্জ: ${formatMoney(receipt.otherCharges, currencySymbol)}`);
    if (receipt.previousDue > 0) lines.push(`পূর্বের বকেয়া: ${formatMoney(receipt.previousDue, currencySymbol)}`);
    if (receipt.discount > 0) lines.push(`ছাড় / সমন্বয়: -${formatMoney(receipt.discount, currencySymbol)}`);
    if ((receipt.advanceDeducted ?? 0) > 0) {
      lines.push(`অগ্রিম থেকে সমন্বয়: -${formatMoney(receipt.advanceDeducted ?? 0, currencySymbol)}`);
    }
    lines.push(`--------------------------------`);
    lines.push(`মোট প্রদেয়: ${formatMoney(receipt.totalPayable, currencySymbol)}`);
    lines.push(`পরিশোধিত: ${formatMoney(receipt.amountPaid, currencySymbol)} (${methodText})`);
    if (receipt.balanceDue > 0) {
      lines.push(`অবশিষ্ট বকেয়া: ${formatMoney(receipt.balanceDue, currencySymbol)}`);
    }
    if ((receipt.advanceDeducted ?? 0) > 0 || (receipt.advanceBalanceAfter ?? 0) > 0) {
      lines.push(`অবশিষ্ট অগ্রিম ব্যালেন্স: ${formatMoney(receipt.advanceBalanceAfter ?? 0, currencySymbol)}`);
    }
    lines.push(`অবস্থা: ${statusText}`);
    if (receipt.transactionRef) lines.push(`ট্রানজেকশন আইডি: ${receipt.transactionRef}`);
    if (receipt.notes) lines.push(`মন্তব্য: ${receipt.notes}`);
    lines.push(`বাড়ির মালিক: ${receipt.landlordName}${receipt.landlordPhone ? ` (${receipt.landlordPhone})` : ''}`);
    return lines.join('\n');
  }

  const lines = [
    `*HOUSE RENT RECEIPT (${receipt.houseName})*`,
    `Receipt No: ${receipt.receiptNo}`,
    `Month: ${monthText} | Date: ${receipt.paymentDate}`,
    `Unit: ${receipt.unitName} | Tenant: ${receipt.tenantName}`,
    `--------------------------------`,
    ...(receipt.unitBreakdown && receipt.unitBreakdown.length > 1
      ? [
          ...receipt.unitBreakdown.map(
            (u) => `• ${u.unitName}: Base Rent ${formatMoney(u.baseRent, currencySymbol)}`
          ),
          `--------------------------------`,
        ]
      : []),
    `Base Rent: ${formatMoney(receipt.baseRent, currencySymbol)}`,
  ];
  if (receipt.waterBill > 0) lines.push(`Water Bill: ${formatMoney(receipt.waterBill, currencySymbol)}`);
  if (receipt.gasBill > 0) lines.push(`Gas Bill: ${formatMoney(receipt.gasBill, currencySymbol)}`);
  if (receipt.electricityBill > 0) lines.push(`Electricity Bill: ${formatMoney(receipt.electricityBill, currencySymbol)}`);
  if (receipt.serviceCharge > 0) lines.push(`Service Charge: ${formatMoney(receipt.serviceCharge, currencySymbol)}`);
  if (receipt.otherCharges > 0) lines.push(`Other Charges: ${formatMoney(receipt.otherCharges, currencySymbol)}`);
  if (receipt.previousDue > 0) lines.push(`Previous Due: ${formatMoney(receipt.previousDue, currencySymbol)}`);
  if (receipt.discount > 0) lines.push(`Discount / Adj.: -${formatMoney(receipt.discount, currencySymbol)}`);
  if ((receipt.advanceDeducted ?? 0) > 0) {
    lines.push(`Advance Adjusted: -${formatMoney(receipt.advanceDeducted ?? 0, currencySymbol)}`);
  }
  lines.push(`--------------------------------`);
  lines.push(`Total Payable: ${formatMoney(receipt.totalPayable, currencySymbol)}`);
  lines.push(`Amount Paid: ${formatMoney(receipt.amountPaid, currencySymbol)} (${methodText})`);
  if (receipt.balanceDue > 0) {
    lines.push(`Balance Due: ${formatMoney(receipt.balanceDue, currencySymbol)}`);
  }
  if ((receipt.advanceDeducted ?? 0) > 0 || (receipt.advanceBalanceAfter ?? 0) > 0) {
    lines.push(`Remaining Advance Balance: ${formatMoney(receipt.advanceBalanceAfter ?? 0, currencySymbol)}`);
  }
  lines.push(`Status: ${statusText}`);
  if (receipt.transactionRef) lines.push(`Ref: ${receipt.transactionRef}`);
  if (receipt.notes) lines.push(`Note: ${receipt.notes}`);
  lines.push(`Landlord: ${receipt.landlordName}${receipt.landlordPhone ? ` (${receipt.landlordPhone})` : ''}`);
  return lines.join('\n');
}

export const UI_COPY = {
  bn: {
    brand: 'বাসাভাড়া',
    navOverview: 'ড্যাশবোর্ড',
    navCollect: 'ভাড়া সংগ্রহ ও রসিদ',
    navTenants: 'ফ্ল্যাট ও ভাড়াটিয়া',
    navReceipts: 'রসিদ তালিকা',
    navSettings: 'বাড়ির তথ্য',
    primaryCta: 'নতুন রসিদ তৈরি',
    signOut: 'লগআউট',
    signInTitle: 'বাড়িভাড়া সংগ্রহ ও রসিদ সিস্টেম',
    signInDesc: 'আপনার বাড়ির প্রতিটি ফ্ল্যাটের ভাড়া, গ্যাস-পানি-বিদ্যুৎ বিল হিসাব রাখুন এবং কয়েক সেকেন্ডে প্রিন্টযোগ্য বা হোয়াটসঅ্যাপ রসিদ তৈরি করুন।',
    signInBtn: 'Google দিয়ে প্রবেশ করুন',
    loadingAccount: 'তথ্য লোড হচ্ছে...',
    setupBannerTitle: 'আপনার বাড়ির তথ্য যুক্ত করুন',
    setupBannerDesc: 'রসিদে আপনার বাড়ির নাম, ঠিকানা ও মালিকের নাম দেখাতে বাড়ির তথ্য সেভ করুন।',
    setupBannerBtn: 'বাড়ির তথ্য সেট করুন',
    kpiCollected: 'চলতি মাসে আদায়',
    kpiPendingDue: 'মোট বকেয়া',
    kpiActiveUnits: 'সক্রিয় ফ্ল্যাট',
    kpiReceiptsIssued: 'মোট রসিদ (এই মাস)',
    monthlyStatusTitle: 'মাসিক ভাড়া আদায়ের অবস্থা',
    collectNow: 'ভাড়া নিন ও রসিদ দিন',
    viewReceipt: 'রসিদ দেখুন',
    paidLabel: 'পরিশোধিত',
    partialLabel: 'আংশিক',
    unpaidLabel: 'বকেয়া',
    voidLabel: 'বাতিল',
    noTenantsYet: 'এখনো কোনো ফ্ল্যাট বা ভাড়াটিয়া যোগ করা হয়নি',
    noTenantsSub: 'প্রথমে আপনার বাড়ির ফ্ল্যাট ও ভাড়াটিয়ার তথ্য যোগ করুন, তারপর সহজেই মাসিক ভাড়ার রসিদ দিতে পারবেন।',
    addFirstTenant: 'প্রথম ভাড়াটিয়া যোগ করুন',
    addTenant: 'নতুন ভাড়াটিয়া যোগ করুন',
    editTenant: 'ভাড়াটিয়ার তথ্য পরিবর্তন',
    unitName: 'ফ্ল্যাট / ইউনিট নং',
    tenantName: 'ভাড়াটিয়ার নাম',
    phone: 'মোবাইল নম্বর',
    nidOrId: 'এনআইডি / আইডি (ঐচ্ছিক)',
    baseRent: 'মূল বাড়িভাড়া',
    waterBill: 'পানির বিল',
    gasBill: 'গ্যাস বিল',
    electricityBill: 'বিদ্যুৎ বিল',
    serviceCharge: 'সার্ভিস চার্জ',
    otherCharges: 'অন্যান্য চার্জ',
    previousDue: 'পূর্বের বকেয়া',
    discount: 'ছাড়',
    securityDeposit: 'ফেরতযোগ্য জামানত',
    advanceBalance: 'সমন্বয়যোগ্য অগ্রিম (Advance)',
    monthlyAdvanceDeduction: 'প্রতি মাসে অগ্রিম থেকে সমন্বয়',
    advanceDeducted: 'অগ্রিম থেকে সমন্বয়',
    advanceBalanceAfter: 'সমন্বয়ের পর অবশিষ্ট অগ্রিম',
    moveInDate: 'ওঠার তারিখ',
    status: 'অবস্থা',
    active: 'সক্রিয়',
    vacated: 'ছেড়ে দিয়েছেন',
    save: 'সংরক্ষণ করুন',
    cancel: 'বাতিল',
    delete: 'মুছুন',
    confirmDelete: 'নিশ্চিত মুছুন',
    searchPlaceholder: 'নাম, ফ্ল্যাট বা নম্বর দিয়ে খুঁজুন...',
    all: 'সব',
    selectTenant: 'রসিদে অন্তর্ভুক্ত ফ্ল্যাট / ইউনিট',
    addUnitToReceipt: 'আরেকটি ইউনিট যোগ করুন...',
    recipientOrCompany: 'কোম্পানি / প্রাপকের নাম',
    billingMonth: 'ভাড়ার মাস',
    paymentDate: 'পরিশোধের তারিখ',
    totalPayable: 'মোট প্রদেয়',
    amountPaid: 'জমা দিয়েছেন',
    balanceDue: 'অবশিষ্ট বকেয়া',
    paymentMethod: 'পরিশোধের মাধ্যম',
    transactionRef: 'ট্রানজেকশন আইডি / রেফারেন্স (ঐচ্ছিক)',
    notes: 'মন্তব্য (ঐচ্ছিক)',
    issueReceipt: 'অফিসিয়াল রসিদ তৈরি করুন',
    printReceipt: 'প্রিন্ট / PDF সেভ করুন',
    copyText: 'WhatsApp / SMS টেক্সট কপি',
    copiedText: 'কপি হয়েছে!',
    singleCopy: 'একক কপি',
    dualCopy: 'দ্বৈত কপি (মালিক + ভাড়াটিয়া)',
    settleDue: 'বকেয়া পরিশোধ নিন',
    voidReceipt: 'রসিদ বাতিল করুন',
    confirmVoid: 'নিশ্চিত বাতিল করুন',
    close: 'বন্ধ করুন',
    houseSettingsTitle: 'বাড়ি ও মালিকের তথ্য',
    houseName: 'বাড়ির নাম',
    landlordName: 'বাড়ির মালিকের নাম',
    address: 'বাড়ির পূর্ণ ঠিকানা',
    currencySymbol: 'মুদ্রার চিহ্ন',
    receiptNote: 'রসিদের নিচের নোট (ঐচ্ছিক)',
    savedSuccess: 'তথ্য সফলভাবে সংরক্ষিত হয়েছে।',
    receiptsTitle: 'প্রদানকৃত সকল রসিদ',
    noReceiptsYet: 'কোনো রসিদ পাওয়া যায়নি',
    noReceiptsSub: 'নতুন ভাড়া সংগ্রহ করলে এখানে সকল রসিদের তালিকা ও প্রিন্ট অপশন দেখতে পাবেন।',
    actions: 'কার্যক্রম',
    monthFilter: 'মাস অনুযায়ী',
    allMonths: 'সব মাস',
    receiptNo: 'রসিদ নং',
    receiptLangLabel: 'রসিদের ভাষা',
    tenantSignature: 'ভাড়াটিয়ার স্বাক্ষর',
    landlordSignature: 'বাড়ির মালিকের স্বাক্ষর',
    tenantCopyBadge: 'ভাড়াটিয়ার কপি',
    landlordCopyBadge: 'মালিকের কপি',
    receiptHeading: 'বাড়িভাড়ার রসিদ',
  },
  en: {
    brand: 'BashaVara',
    navOverview: 'Overview',
    navCollect: 'Collect Rent',
    navTenants: 'Flats & Tenants',
    navReceipts: 'Receipts',
    navSettings: 'House Settings',
    primaryCta: 'New Receipt',
    signOut: 'Sign Out',
    signInTitle: 'House Rent & Receipt Management',
    signInDesc: 'Track flat-by-flat monthly rent, utility bills, and dues, and issue clean printable or WhatsApp-ready receipts in seconds.',
    signInBtn: 'Continue with Google',
    loadingAccount: 'Loading your ledger...',
    setupBannerTitle: 'Complete your house details',
    setupBannerDesc: 'Add your building name, address, and landlord name so every printed receipt carries your header.',
    setupBannerBtn: 'Configure House Info',
    kpiCollected: 'Collected This Month',
    kpiPendingDue: 'Outstanding Dues',
    kpiActiveUnits: 'Active Units',
    kpiReceiptsIssued: 'Receipts This Month',
    monthlyStatusTitle: 'Monthly Rent Collection Status',
    collectNow: 'Collect & Issue Receipt',
    viewReceipt: 'View Receipt',
    paidLabel: 'Paid',
    partialLabel: 'Partial',
    unpaidLabel: 'Unpaid',
    voidLabel: 'Void',
    noTenantsYet: 'No flats or tenants added yet',
    noTenantsSub: 'Add your first flat and tenant profile to start recording monthly rent payments and issuing receipts.',
    addFirstTenant: 'Add First Tenant',
    addTenant: 'Add Tenant',
    editTenant: 'Edit Tenant',
    unitName: 'Flat / Unit',
    tenantName: 'Tenant Name',
    phone: 'Phone Number',
    nidOrId: 'NID / Reference ID (Optional)',
    baseRent: 'Base House Rent',
    waterBill: 'Water Bill',
    gasBill: 'Gas Bill',
    electricityBill: 'Electricity Bill',
    serviceCharge: 'Service Charge',
    otherCharges: 'Other Charges',
    previousDue: 'Previous Due',
    discount: 'Discount',
    securityDeposit: 'Refundable Deposit',
    advanceBalance: 'Adjustable Advance Balance',
    monthlyAdvanceDeduction: 'Monthly Advance Deduction',
    advanceDeducted: 'Advance Adjusted',
    advanceBalanceAfter: 'Remaining Advance Balance',
    moveInDate: 'Move-In Date',
    status: 'Status',
    active: 'Active',
    vacated: 'Vacated',
    save: 'Save Changes',
    cancel: 'Cancel',
    delete: 'Delete',
    confirmDelete: 'Confirm Delete',
    searchPlaceholder: 'Search by tenant, unit, or receipt...',
    all: 'All',
    selectTenant: 'Units Included in Receipt',
    addUnitToReceipt: 'Add another unit...',
    recipientOrCompany: 'Company / Recipient Name',
    billingMonth: 'Billing Month',
    paymentDate: 'Payment Date',
    totalPayable: 'Total Payable',
    amountPaid: 'Amount Paid',
    balanceDue: 'Balance Due',
    paymentMethod: 'Payment Method',
    transactionRef: 'Transaction ID / Ref (Optional)',
    notes: 'Notes (Optional)',
    issueReceipt: 'Issue Official Receipt',
    printReceipt: 'Print / Save PDF',
    copyText: 'Copy WhatsApp / SMS Text',
    copiedText: 'Copied!',
    singleCopy: 'Single Copy',
    dualCopy: 'Dual Copy (Landlord + Tenant)',
    settleDue: 'Record Balance Payment',
    voidReceipt: 'Void Receipt',
    confirmVoid: 'Confirm Void',
    close: 'Close',
    houseSettingsTitle: 'House & Landlord Details',
    houseName: 'House / Building Name',
    landlordName: 'Landlord Full Name',
    address: 'House Address',
    currencySymbol: 'Currency Symbol',
    receiptNote: 'Default Receipt Footer Note (Optional)',
    savedSuccess: 'House settings saved.',
    receiptsTitle: 'Issued Receipt History',
    noReceiptsYet: 'No receipts issued yet',
    noReceiptsSub: 'Collect a tenant rent payment to generate and archive an official receipt here.',
    actions: 'Actions',
    monthFilter: 'Filter by month',
    allMonths: 'All Months',
    receiptNo: 'Receipt No',
    receiptLangLabel: 'Receipt Language',
    tenantSignature: 'Tenant Signature',
    landlordSignature: 'Landlord Signature',
    tenantCopyBadge: 'Tenant Copy',
    landlordCopyBadge: 'Landlord Copy',
    receiptHeading: 'HOUSE RENT RECEIPT',
  },
} as const;
