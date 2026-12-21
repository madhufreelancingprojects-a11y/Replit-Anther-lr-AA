import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  Download,
  Eye,
  Lock,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  Bill,
  BillFormItem,
  BillFormValues,
  CompanySettings,
  GstType,
  LorryReceipt,
} from '../types';
import {
  cancelBillSoft,
  createBillAtomic,
  fetchBills,
  fetchLRs,
  peekNextBillNumber,
  updateBillAtomic,
} from '../lib/database';
import { isSupabaseConfigured } from '../lib/supabase';
import { amountInWordsINR } from '../lib/amountInWords';
import {
  extractErrorMessage,
  formatCurrency,
  formatDateDisplay,
  safeNumber,
  todayISO,
} from '../lib/format';
import { generateBillPdf } from '../lib/pdfGenerator';
import { BillDocumentPreview } from './BillDocumentPreview';
import { CancelModal } from './CancelModal';

interface GenerateBillsPageProps {
  settings: CompanySettings;
  refreshSignal: number;
  initialPreviewBill?: Bill | null;
  onClearInitialPreview?: () => void;
  onChanged: () => void;
}

function makeLocalId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeEmptyBillForm(): BillFormValues {
  return {
    bill_date: todayISO(),
    customer_name: '',
    customer_address: '',
    customer_gst: '',
    from_location: '',
    to_location: '',
    vehicle_number: '',
    description: '',
    freight_charges: '',
    loading_charges: '',
    unloading_charges: '',
    other_charges: '',
    is_gst_bill: true,
    gst_type: 'CGST_SGST',
    gst_percentage: '5',
    payment_terms: 'Payable within 15 days from bill date',
    remarks: '',
    items: [],
  };
}

function billToFormValues(bill: Bill): BillFormValues {
  return {
    bill_date: bill.bill_date || todayISO(),
    customer_name: bill.customer_name ?? '',
    customer_address: bill.customer_address ?? '',
    customer_gst: bill.customer_gst ?? '',
    from_location: bill.from_location ?? '',
    to_location: bill.to_location ?? '',
    vehicle_number: bill.vehicle_number ?? '',
    description: bill.description ?? '',
    freight_charges: bill.freight_charges ? String(bill.freight_charges) : '',
    loading_charges: bill.loading_charges ? String(bill.loading_charges) : '',
    unloading_charges: bill.unloading_charges ? String(bill.unloading_charges) : '',
    other_charges: bill.other_charges ? String(bill.other_charges) : '',
    is_gst_bill: bill.is_gst_bill,
    gst_type: bill.gst_type || 'CGST_SGST',
    gst_percentage: bill.is_gst_bill ? String(bill.gst_percentage) : '0',
    payment_terms: bill.payment_terms ?? '',
    remarks: bill.remarks ?? '',
    items: (bill.items ?? []).map((item) => ({
      localId: makeLocalId(),
      lr_id: item.lr_id,
      lr_number: item.lr_number ?? '',
      lr_date: item.lr_date ?? '',
      from_location: item.from_location ?? '',
      to_location: item.to_location ?? '',
      vehicle_number: item.vehicle_number ?? '',
      description: item.description ?? '',
      num_packages: item.num_packages ? String(item.num_packages) : '',
      weight: item.weight ? String(item.weight) : '',
      freight_charges: item.freight_charges ? String(item.freight_charges) : '',
      loading_charges: item.loading_charges ? String(item.loading_charges) : '',
      unloading_charges: item.unloading_charges ? String(item.unloading_charges) : '',
      other_charges: item.other_charges ? String(item.other_charges) : '',
    })),
  };
}

export function GenerateBillsPage({
  settings,
  refreshSignal,
  initialPreviewBill,
  onClearInitialPreview,
  onChanged,
}: GenerateBillsPageProps) {
  const [viewMode, setViewMode] = useState<'form' | 'list'>('form');
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [previewBill, setPreviewBill] = useState<Bill | null>(initialPreviewBill ?? null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [form, setForm] = useState<BillFormValues>(makeEmptyBillForm());
  const [nextBillPreview, setNextBillPreview] = useState('INV-0001');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [availableLrs, setAvailableLrs] = useState<LorryReceipt[]>([]);
  const [selectedLrId, setSelectedLrId] = useState('');
  const [lrPickerSearch, setLrPickerSearch] = useState('');

  const [bills, setBills] = useState<Bill[]>([]);
  const [billsSearch, setBillsSearch] = useState('');
  const [loadingBills, setLoadingBills] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Bill | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  useEffect(() => {
    if (initialPreviewBill) {
      setPreviewBill(initialPreviewBill);
    }
  }, [initialPreviewBill]);

  const loadReferenceData = async () => {
    if (!isSupabaseConfigured) {
      setAvailableLrs([]);
      setNextBillPreview('INV-0001');
      return;
    }
    try {
      const [lrsData, nextNum] = await Promise.all([
        fetchLRs({ status: 'Active' }),
        peekNextBillNumber(),
      ]);
      setAvailableLrs(lrsData);
      setNextBillPreview(nextNum);
    } catch {
      // handled gracefully when user saves
    }
  };

  const loadBillsList = async () => {
    if (!isSupabaseConfigured) {
      setBills([]);
      setLoadingBills(false);
      return;
    }
    setLoadingBills(true);
    setError(null);
    try {
      const data = await fetchBills(billsSearch);
      setBills(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load saved bills.'));
    } finally {
      setLoadingBills(false);
    }
  };

  useEffect(() => {
    void loadReferenceData();
  }, [refreshSignal]);

  useEffect(() => {
    if (viewMode === 'list') {
      const t = window.setTimeout(() => void loadBillsList(), 180);
      return () => window.clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, billsSearch, refreshSignal]);

  // Filtered LRs for LR-to-Bill selector
  const filteredLrs = useMemo(() => {
    const q = lrPickerSearch.trim().toLowerCase();
    if (!q) return availableLrs;
    return availableLrs.filter(
      (lr) =>
        lr.lr_number.toLowerCase().includes(q) ||
        lr.consignor_name.toLowerCase().includes(q) ||
        lr.consignee_name.toLowerCase().includes(q) ||
        lr.vehicle_number.toLowerCase().includes(q)
    );
  }, [availableLrs, lrPickerSearch]);

  const syncTotalsFromItems = (items: BillFormItem[], current: BillFormValues): BillFormValues => {
    if (items.length === 0) return { ...current, items };
    const freight = items.reduce((acc, i) => acc + safeNumber(i.freight_charges), 0);
    const loading = items.reduce((acc, i) => acc + safeNumber(i.loading_charges), 0);
    const unloading = items.reduce((acc, i) => acc + safeNumber(i.unloading_charges), 0);
    const other = items.reduce((acc, i) => acc + safeNumber(i.other_charges), 0);
    return {
      ...current,
      items,
      freight_charges: freight ? String(Math.round(freight * 100) / 100) : '',
      loading_charges: loading ? String(Math.round(loading * 100) / 100) : '',
      unloading_charges: unloading ? String(Math.round(unloading * 100) / 100) : '',
      other_charges: other ? String(Math.round(other * 100) / 100) : '',
    };
  };

  const handleAddLrReference = () => {
    if (!selectedLrId) return;
    const lr = availableLrs.find((x) => x.id === selectedLrId);
    if (!lr) return;

    if (form.items.some((item) => item.lr_id === lr.id)) {
      setError(`LR ${lr.lr_number} is already attached to this bill.`);
      return;
    }

    setError(null);
    const newItem: BillFormItem = {
      localId: makeLocalId(),
      lr_id: lr.id,
      lr_number: lr.lr_number,
      lr_date: lr.lr_date,
      from_location: lr.from_location,
      to_location: lr.to_location,
      vehicle_number: lr.vehicle_number,
      description: lr.description_of_goods,
      num_packages: String(lr.num_packages || 0),
      weight: String(lr.charged_weight || lr.actual_weight || 0),
      freight_charges: String(lr.freight_amount || 0),
      loading_charges: String(lr.loading_charges || 0),
      unloading_charges: String(lr.unloading_charges || 0),
      other_charges: String(lr.other_charges || 0),
    };

    const nextItems = [...form.items, newItem];
    const isFirst = form.items.length === 0;

    setForm((prev) => {
      const base: BillFormValues = isFirst
        ? {
            ...prev,
            customer_name: prev.customer_name || lr.consignor_name,
            customer_address: prev.customer_address || lr.consignor_address,
            customer_gst: prev.customer_gst || lr.consignor_gst,
            from_location: lr.from_location,
            to_location: lr.to_location,
            vehicle_number: lr.vehicle_number,
            description: lr.description_of_goods,
          }
        : prev;
      return syncTotalsFromItems(nextItems, base);
    });

    setSelectedLrId('');
  };

  const handleAddManualItem = () => {
    const emptyItem: BillFormItem = {
      localId: makeLocalId(),
      lr_id: null,
      lr_number: '',
      lr_date: todayISO(),
      from_location: form.from_location,
      to_location: form.to_location,
      vehicle_number: form.vehicle_number,
      description: '',
      num_packages: '',
      weight: '',
      freight_charges: '',
      loading_charges: '',
      unloading_charges: '',
      other_charges: '',
    };
    setForm((prev) => ({ ...prev, items: [...prev.items, emptyItem] }));
  };

  const handleUpdateItem = (localId: string, field: keyof BillFormItem, value: string) => {
    setForm((prev) => {
      const updated = prev.items.map((it) =>
        it.localId === localId ? { ...it, [field]: value } : it
      );
      if (
        field === 'freight_charges' ||
        field === 'loading_charges' ||
        field === 'unloading_charges' ||
        field === 'other_charges'
      ) {
        return syncTotalsFromItems(updated, prev);
      }
      return { ...prev, items: updated };
    });
  };

  const handleRemoveItem = (localId: string) => {
    setForm((prev) => {
      const updated = prev.items.filter((it) => it.localId !== localId);
      return syncTotalsFromItems(updated, prev);
    });
  };

  // Live financial summary
  const totals = useMemo(() => {
    const freight = safeNumber(form.freight_charges);
    const loading = safeNumber(form.loading_charges);
    const unloading = safeNumber(form.unloading_charges);
    const other = safeNumber(form.other_charges);
    const subtotal = Math.round((freight + loading + unloading + other) * 100) / 100;

    const pct = form.is_gst_bill ? Math.min(Math.max(safeNumber(form.gst_percentage), 0), 100) : 0;
    const cgst =
      form.is_gst_bill && form.gst_type === 'CGST_SGST'
        ? Math.round(((subtotal * (pct / 2)) / 100) * 100) / 100
        : 0;
    const sgst =
      form.is_gst_bill && form.gst_type === 'CGST_SGST'
        ? Math.round(((subtotal * (pct / 2)) / 100) * 100) / 100
        : 0;
    const igst =
      form.is_gst_bill && form.gst_type === 'IGST'
        ? Math.round(((subtotal * pct) / 100) * 100) / 100
        : 0;
    const grandTotal = Math.round((subtotal + cgst + sgst + igst) * 100) / 100;
    return { subtotal, cgst, sgst, igst, grandTotal, words: amountInWordsINR(grandTotal) };
  }, [form]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!form.customer_name.trim()) {
      setError('Customer Name is required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingBill) {
        const updated = await updateBillAtomic(editingBill.id, form);
        setPreviewBill(updated);
        setSuccessMsg(
          `Bill ${updated.bill_number} updated successfully in Supabase. Original bill number preserved.`
        );
        onChanged();
      } else {
        const created = await createBillAtomic(form);
        setPreviewBill(created);
        setSuccessMsg(`Bill ${created.bill_number} created and saved permanently to Supabase.`);
        onChanged();
        void loadReferenceData();
      }
    } catch (err) {
      setError(
        extractErrorMessage(
          err,
          editingBill
            ? 'Failed to update bill. Your changes were kept on screen.'
            : 'Failed to create bill. Your entered data was kept on screen.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancelBill = async (reason: string) => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelBillSoft(cancelTarget.id, reason);
      setCancelTarget(null);
      onChanged();
      await loadBillsList();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to cancel bill.'));
    } finally {
      setCancelling(false);
    }
  };

  if (previewBill) {
    return (
      <BillDocumentPreview
        bill={previewBill}
        settings={settings}
        successMessage={successMsg}
        onBack={() => {
          setPreviewBill(null);
          setSuccessMsg(null);
          onClearInitialPreview?.();
        }}
        onEdit={(b) => {
          setPreviewBill(null);
          setSuccessMsg(null);
          setEditingBill(b);
          setForm(billToFormValues(b));
          setViewMode('form');
          onClearInitialPreview?.();
        }}
        onNew={() => {
          setPreviewBill(null);
          setSuccessMsg(null);
          setEditingBill(null);
          setForm(makeEmptyBillForm());
          setViewMode('form');
          onClearInitialPreview?.();
          void loadReferenceData();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            {viewMode === 'list'
              ? 'Customer Bills'
              : editingBill
                ? `Edit Bill (${editingBill.bill_number})`
                : 'Generate Customer Bill'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Link one or more existing LRs to auto-fill customer, route, vehicle, and freight charges.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('form')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'form' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {editingBill ? 'Edit Bill' : 'New Bill'}
          </button>
          <button
            type="button"
            onClick={() => setViewMode('list')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Saved Bills
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {viewMode === 'list' ? (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={billsSearch}
                onChange={(e) => setBillsSearch(e.target.value)}
                placeholder="Search by bill number, customer name, LR number, or vehicle…"
                className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingBill(null);
                setForm(makeEmptyBillForm());
                setViewMode('form');
              }}
              className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              New Bill
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {loadingBills ? (
              <div className="p-6 space-y-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-11 bg-slate-100 rounded animate-pulse" />
                ))}
              </div>
            ) : bills.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700">No bills found.</p>
                <p className="text-xs text-slate-500">
                  Create a new GST or non-GST bill from the New Bill tab.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                      <th className="py-3 px-4 whitespace-nowrap">Bill No.</th>
                      <th className="py-3 px-3 whitespace-nowrap">Date</th>
                      <th className="py-3 px-3 whitespace-nowrap">Customer Name</th>
                      <th className="py-3 px-3 whitespace-nowrap">LR Reference(s)</th>
                      <th className="py-3 px-3 whitespace-nowrap">Tax Type</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">Grand Total</th>
                      <th className="py-3 px-3 whitespace-nowrap">Status</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {bills.map((bill) => (
                      <tr key={bill.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono font-bold text-brand-orange whitespace-nowrap">
                          {bill.bill_number}
                        </td>
                        <td className="py-3 px-3 tabular-nums text-slate-700 whitespace-nowrap">
                          {formatDateDisplay(bill.bill_date)}
                        </td>
                        <td className="py-3 px-3 font-medium text-slate-900 max-w-[180px] truncate">
                          {bill.customer_name}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-700 max-w-[160px] truncate">
                          {bill.primary_lr_number || '—'}
                        </td>
                        <td className="py-3 px-3 text-slate-600 whitespace-nowrap">
                          {bill.is_gst_bill ? `GST ${bill.gst_percentage}%` : 'Non-GST'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                          {formatCurrency(bill.grand_total)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              bill.status === 'Cancelled' ? 'text-red-600' : 'text-emerald-700'
                            }`}
                          >
                            {bill.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              title="View Bill"
                              onClick={() => setPreviewBill(bill)}
                              className="p-1.5 rounded-md text-slate-600 hover:text-brand-purple hover:bg-brand-purple-soft cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title="Edit Bill (keeps original bill number)"
                              onClick={() => {
                                setEditingBill(bill);
                                setForm(billToFormValues(bill));
                                setViewMode('form');
                              }}
                              className="p-1.5 rounded-md text-slate-600 hover:text-brand-orange hover:bg-brand-orange-soft cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title="Download PDF"
                              disabled={downloadingId === bill.id}
                              onClick={async () => {
                                setDownloadingId(bill.id);
                                try {
                                  await generateBillPdf(bill, settings);
                                } catch (err) {
                                  setError(extractErrorMessage(err, 'Failed to download bill PDF.'));
                                } finally {
                                  setDownloadingId(null);
                                }
                              }}
                              className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              title="Print Bill"
                              onClick={() => {
                                setPreviewBill(bill);
                                window.setTimeout(() => window.print(), 250);
                              }}
                              className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200 cursor-pointer"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            {bill.status === 'Active' && (
                              <button
                                type="button"
                                title="Cancel Bill"
                                onClick={() => setCancelTarget(bill)}
                                className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Ban className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Bill Header & LR-to-Bill Integration */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-900">
                Bill Number &amp; LR-to-Bill Link
              </h3>
              {editingBill ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBill(null);
                    setForm(makeEmptyBillForm());
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel Edit
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setForm(makeEmptyBillForm());
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Form
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bill Number {editingBill ? '(Locked)' : '(Auto-generated)'}
                </label>
                <div className="h-10 px-3 flex items-center justify-between bg-brand-orange-soft border border-brand-orange/25 rounded-lg font-mono font-bold text-sm text-brand-orange">
                  <span>{editingBill ? editingBill.bill_number : nextBillPreview}</span>
                  <Lock className="w-3.5 h-3.5" />
                </div>
              </div>
              <div>
                <label htmlFor="bill-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Bill Date *
                </label>
                <input
                  id="bill-date"
                  type="date"
                  required
                  value={form.bill_date}
                  onChange={(e) => setForm((p) => ({ ...p, bill_date: e.target.value }))}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                />
              </div>
              <div className="lg:col-span-2">
                <label htmlFor="lr-picker" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Select Existing LR to Auto-Fill (supports multiple LRs)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={lrPickerSearch}
                    onChange={(e) => setLrPickerSearch(e.target.value)}
                    placeholder="Filter LR…"
                    aria-label="Filter LR dropdown"
                    className="w-28 sm:w-32 h-10 px-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                  />
                  <select
                    id="lr-picker"
                    value={selectedLrId}
                    onChange={(e) => setSelectedLrId(e.target.value)}
                    className="flex-1 min-w-0 h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                  >
                    <option value="">Choose LR number…</option>
                    {filteredLrs.map((lr) => (
                      <option key={lr.id} value={lr.id}>
                        {lr.lr_number} — {lr.consignor_name} ({lr.from_location} → {lr.to_location}) · ₹
                        {lr.total_amount}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleAddLrReference}
                    disabled={!selectedLrId}
                    className="h-10 px-3.5 text-xs font-semibold rounded-lg bg-brand-orange text-white hover:bg-brand-orange-dark disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    Add LR
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Customer Details */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">Customer Details</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label htmlFor="bill-cust" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Customer Name *
                </label>
                <input
                  id="bill-cust"
                  type="text"
                  required
                  value={form.customer_name}
                  onChange={(e) => setForm((p) => ({ ...p, customer_name: e.target.value }))}
                  placeholder="Billing party name"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                />
              </div>
              <div>
                <label htmlFor="bill-gst" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Customer GST Number
                </label>
                <input
                  id="bill-gst"
                  type="text"
                  value={form.customer_gst}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, customer_gst: e.target.value.toUpperCase() }))
                  }
                  placeholder="e.g. 33AAAAA0000A1Z5"
                  className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                />
              </div>
              <div>
                <label htmlFor="bill-terms" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Payment Terms
                </label>
                <input
                  id="bill-terms"
                  type="text"
                  value={form.payment_terms}
                  onChange={(e) => setForm((p) => ({ ...p, payment_terms: e.target.value }))}
                  placeholder="e.g. Net 15 days"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                />
              </div>
              <div className="md:col-span-2 lg:col-span-3">
                <label htmlFor="bill-addr" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Customer Address
                </label>
                <textarea
                  id="bill-addr"
                  rows={2}
                  value={form.customer_address}
                  onChange={(e) => setForm((p) => ({ ...p, customer_address: e.target.value }))}
                  placeholder="Full billing address"
                  className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                />
              </div>
            </div>
          </section>

          {/* Attached LR References Table */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Bill Line Items &amp; LR References
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add multiple LRs or manual rows. Totals recalculate automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddManualItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Row
              </button>
            </div>

            {form.items.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No LR rows added yet. Use the LR selector above to attach existing LRs, or enter
                summary charges directly below.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs min-w-[820px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3 w-28">LR No.</th>
                      <th className="py-2.5 px-2 w-28">From</th>
                      <th className="py-2.5 px-2 w-28">To</th>
                      <th className="py-2.5 px-2 w-32">Vehicle No.</th>
                      <th className="py-2.5 px-2">Description</th>
                      <th className="py-2.5 px-2 w-24 text-right">Freight</th>
                      <th className="py-2.5 px-2 w-20 text-right">Loading</th>
                      <th className="py-2.5 px-2 w-20 text-right">Unload</th>
                      <th className="py-2.5 px-2 w-20 text-right">Other</th>
                      <th className="py-2.5 px-3 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {form.items.map((item) => (
                      <tr key={item.localId}>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.lr_number}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'lr_number', e.target.value)
                            }
                            placeholder="AA-0025"
                            className="w-full h-8 px-2 font-mono border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.from_location}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'from_location', e.target.value)
                            }
                            className="w-full h-8 px-2 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.to_location}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'to_location', e.target.value)
                            }
                            className="w-full h-8 px-2 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.vehicle_number}
                            onChange={(e) =>
                              handleUpdateItem(
                                item.localId,
                                'vehicle_number',
                                e.target.value.toUpperCase()
                              )
                            }
                            className="w-full h-8 px-2 font-mono uppercase border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'description', e.target.value)
                            }
                            className="w-full h-8 px-2 border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.freight_charges}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'freight_charges', e.target.value)
                            }
                            className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.loading_charges}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'loading_charges', e.target.value)
                            }
                            className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unloading_charges}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'unloading_charges', e.target.value)
                            }
                            className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.other_charges}
                            onChange={(e) =>
                              handleUpdateItem(item.localId, 'other_charges', e.target.value)
                            }
                            className="w-full h-8 px-2 text-right font-mono tabular-nums border border-slate-200 rounded"
                          />
                        </td>
                        <td className="p-2 text-center">
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => handleRemoveItem(item.localId)}
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Route Summary (when single/manual bill) & Tax Calculation */}
          <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_1fr] gap-6">
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <h3 className="text-sm font-bold text-slate-900">Charges &amp; Route Details</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="bill-from" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    From Location
                  </label>
                  <input
                    id="bill-from"
                    type="text"
                    value={form.from_location}
                    onChange={(e) => setForm((p) => ({ ...p, from_location: e.target.value }))}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                  />
                </div>
                <div>
                  <label htmlFor="bill-to" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    To Location
                  </label>
                  <input
                    id="bill-to"
                    type="text"
                    value={form.to_location}
                    onChange={(e) => setForm((p) => ({ ...p, to_location: e.target.value }))}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                  />
                </div>
                <div>
                  <label htmlFor="bill-veh" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Vehicle Number
                  </label>
                  <input
                    id="bill-veh"
                    type="text"
                    value={form.vehicle_number}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, vehicle_number: e.target.value.toUpperCase() }))
                    }
                    className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bill-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Description
                </label>
                <input
                  id="bill-desc"
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Summary description of transport service"
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="bill-freight" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Freight (₹)
                  </label>
                  <input
                    id="bill-freight"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.freight_charges}
                    onChange={(e) => setForm((p) => ({ ...p, freight_charges: e.target.value }))}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="bill-loading" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Loading (₹)
                  </label>
                  <input
                    id="bill-loading"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.loading_charges}
                    onChange={(e) => setForm((p) => ({ ...p, loading_charges: e.target.value }))}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="bill-unloading" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Unloading (₹)
                  </label>
                  <input
                    id="bill-unloading"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.unloading_charges}
                    onChange={(e) => setForm((p) => ({ ...p, unloading_charges: e.target.value }))}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="bill-other" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Other (₹)
                  </label>
                  <input
                    id="bill-other"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.other_charges}
                    onChange={(e) => setForm((p) => ({ ...p, other_charges: e.target.value }))}
                    className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="bill-remarks" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Remarks
                </label>
                <textarea
                  id="bill-remarks"
                  rows={2}
                  value={form.remarks}
                  onChange={(e) => setForm((p) => ({ ...p, remarks: e.target.value }))}
                  placeholder="Notes printed on the invoice"
                  className="w-full p-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </section>

            {/* GST & Grand Total Calculator */}
            <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">Tax &amp; Total Summary</h3>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          is_gst_bill: true,
                          gst_type: p.gst_type === 'NONE' ? 'CGST_SGST' : p.gst_type,
                          gst_percentage: p.gst_percentage === '0' ? '5' : p.gst_percentage,
                        }))
                      }
                      className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                        form.is_gst_bill ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      GST Bill
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          is_gst_bill: false,
                          gst_type: 'NONE',
                          gst_percentage: '0',
                        }))
                      }
                      className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer ${
                        !form.is_gst_bill ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Non-GST
                    </button>
                  </div>
                </div>

                {form.is_gst_bill && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="gst-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        GST Type
                      </label>
                      <select
                        id="gst-type"
                        value={form.gst_type}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, gst_type: e.target.value as GstType }))
                        }
                        className="w-full h-10 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="CGST_SGST">CGST + SGST (Intra-state)</option>
                        <option value="IGST">IGST (Inter-state)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="gst-pct" className="block text-xs font-semibold text-slate-700 mb-1.5">
                        GST Rate (%)
                      </label>
                      <select
                        id="gst-pct"
                        value={form.gst_percentage}
                        onChange={(e) =>
                          setForm((p) => ({ ...p, gst_percentage: e.target.value }))
                        }
                        className="w-full h-10 px-3 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="0">0%</option>
                        <option value="5">5%</option>
                        <option value="12">12%</option>
                        <option value="18">18%</option>
                        <option value="28">28%</option>
                      </select>
                    </div>
                  </div>
                )}

                <div className="divide-y divide-slate-100 text-sm pt-2">
                  <div className="flex justify-between py-2">
                    <span className="text-slate-600">Subtotal</span>
                    <span className="font-mono font-semibold tabular-nums">
                      {formatCurrency(totals.subtotal)}
                    </span>
                  </div>
                  {form.is_gst_bill && form.gst_type === 'CGST_SGST' && (
                    <>
                      <div className="flex justify-between py-2 text-xs text-slate-600">
                        <span>CGST ({safeNumber(form.gst_percentage) / 2}%)</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(totals.cgst)}
                        </span>
                      </div>
                      <div className="flex justify-between py-2 text-xs text-slate-600">
                        <span>SGST ({safeNumber(form.gst_percentage) / 2}%)</span>
                        <span className="font-mono tabular-nums">
                          {formatCurrency(totals.sgst)}
                        </span>
                      </div>
                    </>
                  )}
                  {form.is_gst_bill && form.gst_type === 'IGST' && (
                    <div className="flex justify-between py-2 text-xs text-slate-600">
                      <span>IGST ({safeNumber(form.gst_percentage)}%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(totals.igst)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-center py-3 text-slate-900 font-bold">
                    <span>Grand Total</span>
                    <span className="font-mono text-2xl text-brand-purple tabular-nums">
                      {formatCurrency(totals.grandTotal)}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                  {totals.words}
                </p>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {submitting
                  ? editingBill
                    ? 'Updating Bill…'
                    : 'Generating Bill…'
                  : editingBill
                    ? 'Update Bill'
                    : 'Generate & Save Bill'}
              </button>
            </section>
          </div>
        </form>
      )}

      {cancelTarget && (
        <CancelModal
          title="Cancel Customer Bill"
          documentNumber={cancelTarget.bill_number}
          description="This marks the bill as Cancelled without deleting it from Supabase. Its bill number will never be reused."
          confirmLabel="Confirm Cancellation"
          submitting={cancelling}
          onClose={() => setCancelTarget(null)}
          onConfirm={handleConfirmCancelBill}
        />
      )}
    </div>
  );
}
