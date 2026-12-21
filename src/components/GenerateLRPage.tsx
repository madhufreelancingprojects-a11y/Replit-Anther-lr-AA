import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Lock, RotateCcw, Save } from 'lucide-react';
import type {
  CompanySettings,
  LRFormValues,
  LorryReceipt,
  PaymentType,
  RiskType,
  WeightUnit,
} from '../types';
import { createLRAtomic, peekNextLRNumber, updateLRExisting } from '../lib/database';
import { isSupabaseConfigured } from '../lib/supabase';
import { amountInWordsINR } from '../lib/amountInWords';
import { extractErrorMessage, formatCurrency, safeNumber, todayISO } from '../lib/format';
import { LRDocumentPreview } from './LRDocumentPreview';

interface GenerateLRPageProps {
  settings: CompanySettings;
  editingLr: LorryReceipt | null;
  onClearEditing: () => void;
  onSaved: (lr: LorryReceipt) => void;
}

function makeEmptyForm(): LRFormValues {
  return {
    lr_date: todayISO(),
    consignor_name: '',
    consignor_address: '',
    consignor_gst: '',
    consignee_name: '',
    consignee_address: '',
    consignee_gst: '',
    from_location: '',
    to_location: '',
    vehicle_number: '',
    vehicle_type: '',
    driver_name: '',
    driver_mobile: '',
    invoice_number: '',
    invoice_date: '',
    invoice_value: '',
    eway_bill_number: '',
    num_packages: '',
    packing_method: '',
    description_of_goods: '',
    hsn_code: '',
    actual_weight: '',
    charged_weight: '',
    weight_unit: 'KG',
    freight_amount: '',
    loading_charges: '',
    unloading_charges: '',
    other_charges: '',
    payment_type: 'To Pay',
    risk_type: 'Owner Risk',
    remarks: '',
  };
}

function lrToFormValues(lr: LorryReceipt): LRFormValues {
  return {
    lr_date: lr.lr_date || todayISO(),
    consignor_name: lr.consignor_name ?? '',
    consignor_address: lr.consignor_address ?? '',
    consignor_gst: lr.consignor_gst ?? '',
    consignee_name: lr.consignee_name ?? '',
    consignee_address: lr.consignee_address ?? '',
    consignee_gst: lr.consignee_gst ?? '',
    from_location: lr.from_location ?? '',
    to_location: lr.to_location ?? '',
    vehicle_number: lr.vehicle_number ?? '',
    vehicle_type: lr.vehicle_type ?? '',
    driver_name: lr.driver_name ?? '',
    driver_mobile: lr.driver_mobile ?? '',
    invoice_number: lr.invoice_number ?? '',
    invoice_date: lr.invoice_date ?? '',
    invoice_value: lr.invoice_value ? String(lr.invoice_value) : '',
    eway_bill_number: lr.eway_bill_number ?? '',
    num_packages: lr.num_packages ? String(lr.num_packages) : '',
    packing_method: lr.packing_method ?? '',
    description_of_goods: lr.description_of_goods ?? '',
    hsn_code: lr.hsn_code ?? '',
    actual_weight: lr.actual_weight ? String(lr.actual_weight) : '',
    charged_weight: lr.charged_weight ? String(lr.charged_weight) : '',
    weight_unit: lr.weight_unit || 'KG',
    freight_amount: lr.freight_amount ? String(lr.freight_amount) : '',
    loading_charges: lr.loading_charges ? String(lr.loading_charges) : '',
    unloading_charges: lr.unloading_charges ? String(lr.unloading_charges) : '',
    other_charges: lr.other_charges ? String(lr.other_charges) : '',
    payment_type: lr.payment_type || 'To Pay',
    risk_type: lr.risk_type || 'Owner Risk',
    remarks: lr.remarks ?? '',
  };
}

export function GenerateLRPage({
  settings,
  editingLr,
  onClearEditing,
  onSaved,
}: GenerateLRPageProps) {
  const [form, setForm] = useState<LRFormValues>(() =>
    editingLr ? lrToFormValues(editingLr) : makeEmptyForm()
  );
  const [nextLrPreview, setNextLrPreview] = useState<string>('AA-0025');
  const [loadingPreviewNum, setLoadingPreviewNum] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedLr, setSavedLr] = useState<LorryReceipt | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isEditing = Boolean(editingLr);

  useEffect(() => {
    setError(null);
    setSuccessMsg(null);
    setSavedLr(null);
    if (editingLr) {
      setForm(lrToFormValues(editingLr));
    } else {
      setForm(makeEmptyForm());
      void refreshNextNumber();
    }
  }, [editingLr]);

  const refreshNextNumber = async () => {
    if (!isSupabaseConfigured) {
      setNextLrPreview('AA-0025');
      return;
    }
    setLoadingPreviewNum(true);
    try {
      const next = await peekNextLRNumber();
      setNextLrPreview(next);
    } catch {
      setNextLrPreview('Auto-assigned');
    } finally {
      setLoadingPreviewNum(false);
    }
  };

  const totalAmount = useMemo(() => {
    return (
      Math.round(
        (safeNumber(form.freight_amount) +
          safeNumber(form.loading_charges) +
          safeNumber(form.unloading_charges) +
          safeNumber(form.other_charges)) *
          100
      ) / 100
    );
  }, [form.freight_amount, form.loading_charges, form.unloading_charges, form.other_charges]);

  const setField = <K extends keyof LRFormValues>(key: K, val: LRFormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: val }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!form.consignor_name.trim()) {
      setError('Consignor Name is required.');
      return;
    }
    if (!form.consignee_name.trim()) {
      setError('Consignee Name is required.');
      return;
    }
    if (!form.from_location.trim() || !form.to_location.trim()) {
      setError('Both From Location and To Location are required.');
      return;
    }
    if (!form.description_of_goods.trim()) {
      setError('Description of Goods is required.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingLr) {
        const updated = await updateLRExisting(editingLr.id, form);
        setSavedLr(updated);
        setSuccessMsg(
          `LR ${updated.lr_number} updated successfully in Supabase. Original number preserved.`
        );
        onSaved(updated);
      } else {
        const created = await createLRAtomic(form);
        setSavedLr(created);
        setSuccessMsg(`LR ${created.lr_number} generated and saved permanently to Supabase.`);
        onSaved(created);
        void refreshNextNumber();
      }
    } catch (err) {
      setError(
        extractErrorMessage(
          err,
          editingLr
            ? 'Failed to update LR in Supabase. Your changes were kept on screen.'
            : 'Failed to generate LR in Supabase. Your entered data was kept on screen.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (savedLr) {
    return (
      <LRDocumentPreview
        lr={savedLr}
        settings={settings}
        successMessage={successMsg}
        onBack={() => {
          setSavedLr(null);
          if (editingLr) onClearEditing();
        }}
        onEdit={(lr) => {
          setSavedLr(null);
          setForm(lrToFormValues(lr));
          setSuccessMsg(null);
        }}
        onNew={() => {
          onClearEditing();
          setSavedLr(null);
          setSuccessMsg(null);
          setForm(makeEmptyForm());
          void refreshNextNumber();
        }}
      />
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            {isEditing ? `Edit Lorry Receipt (${editingLr!.lr_number})` : 'Generate New Lorry Receipt'}
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            {isEditing
              ? 'Changes update the existing database record without altering its LR number.'
              : 'LR number is reserved atomically by PostgreSQL only when you click Generate LR.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isEditing && (
            <button
              type="button"
              onClick={onClearEditing}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Cancel Edit
            </button>
          )}
          {!isEditing && (
            <button
              type="button"
              onClick={() => {
                setForm(makeEmptyForm());
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Form
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Document Meta */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Document Details</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              LR Number {isEditing ? '(Locked)' : '(Auto-generated)'}
            </label>
            <div className="h-10 px-3 flex items-center justify-between bg-brand-purple-soft border border-brand-purple/25 rounded-lg font-mono font-bold text-sm text-brand-purple">
              <span>
                {isEditing
                  ? editingLr!.lr_number
                  : loadingPreviewNum
                    ? 'Loading…'
                    : nextLrPreview}
              </span>
              <Lock className="w-3.5 h-3.5 shrink-0" />
            </div>
          </div>

          <div>
            <label htmlFor="lr-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              LR Date *
            </label>
            <input
              id="lr-date"
              type="date"
              required
              value={form.lr_date}
              onChange={(e) => setField('lr_date', e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>

          <div>
            <label htmlFor="lr-payment" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Payment Type
            </label>
            <select
              id="lr-payment"
              value={form.payment_type}
              onChange={(e) => setField('payment_type', e.target.value as PaymentType)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            >
              <option value="To Pay">To Pay</option>
              <option value="Paid">Paid</option>
              <option value="TBB">TBB (To Be Billed)</option>
            </select>
          </div>

          <div>
            <label htmlFor="lr-risk" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Risk Type
            </label>
            <select
              id="lr-risk"
              value={form.risk_type}
              onChange={(e) => setField('risk_type', e.target.value as RiskType)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            >
              <option value="Owner Risk">Owner Risk</option>
              <option value="Carrier Risk">Carrier Risk</option>
            </select>
          </div>
        </div>
      </section>

      {/* Consignor & Consignee */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Consignor (Sender)</h3>
          <div>
            <label htmlFor="cnor-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consignor Name *
            </label>
            <input
              id="cnor-name"
              type="text"
              required
              value={form.consignor_name}
              onChange={(e) => setField('consignor_name', e.target.value)}
              placeholder="Sender company or customer name"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="cnor-addr" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consignor Address
            </label>
            <textarea
              id="cnor-addr"
              rows={2}
              value={form.consignor_address}
              onChange={(e) => setField('consignor_address', e.target.value)}
              placeholder="Full pickup address"
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="cnor-gst" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consignor GST Number
            </label>
            <input
              id="cnor-gst"
              type="text"
              value={form.consignor_gst}
              onChange={(e) => setField('consignor_gst', e.target.value.toUpperCase())}
              placeholder="e.g. 33AAAAA0000A1Z5"
              className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Consignee (Receiver)</h3>
          <div>
            <label htmlFor="cnee-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consignee Name *
            </label>
            <input
              id="cnee-name"
              type="text"
              required
              value={form.consignee_name}
              onChange={(e) => setField('consignee_name', e.target.value)}
              placeholder="Receiver company or customer name"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="cnee-addr" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consignee Address
            </label>
            <textarea
              id="cnee-addr"
              rows={2}
              value={form.consignee_address}
              onChange={(e) => setField('consignee_address', e.target.value)}
              placeholder="Full delivery address"
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="cnee-gst" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consignee GST Number
            </label>
            <input
              id="cnee-gst"
              type="text"
              value={form.consignee_gst}
              onChange={(e) => setField('consignee_gst', e.target.value.toUpperCase())}
              placeholder="e.g. 33BBBBB0000B1Z5"
              className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
        </section>
      </div>

      {/* Route, Vehicle & Driver */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Route, Vehicle &amp; Driver</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="lr-from" className="block text-xs font-semibold text-slate-700 mb-1.5">
              From Location *
            </label>
            <input
              id="lr-from"
              type="text"
              required
              value={form.from_location}
              onChange={(e) => setField('from_location', e.target.value)}
              placeholder="Origin city / town"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-to" className="block text-xs font-semibold text-slate-700 mb-1.5">
              To Location *
            </label>
            <input
              id="lr-to"
              type="text"
              required
              value={form.to_location}
              onChange={(e) => setField('to_location', e.target.value)}
              placeholder="Destination city / town"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-veh-no" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Vehicle Number
            </label>
            <input
              id="lr-veh-no"
              type="text"
              value={form.vehicle_number}
              onChange={(e) => setField('vehicle_number', e.target.value.toUpperCase())}
              placeholder="e.g. TN-01-AB-1234"
              className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-veh-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Vehicle Type
            </label>
            <input
              id="lr-veh-type"
              type="text"
              value={form.vehicle_type}
              onChange={(e) => setField('vehicle_type', e.target.value)}
              placeholder="e.g. 20ft Container / 10-Wheeler"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-driver" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Driver Name
            </label>
            <input
              id="lr-driver"
              type="text"
              value={form.driver_name}
              onChange={(e) => setField('driver_name', e.target.value)}
              placeholder="Driver full name"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-driver-mob" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Driver Mobile Number
            </label>
            <input
              id="lr-driver-mob"
              type="tel"
              value={form.driver_mobile}
              onChange={(e) => setField('driver_mobile', e.target.value)}
              placeholder="10-digit mobile number"
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
        </div>
      </section>

      {/* Goods & Invoice */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Goods &amp; Invoice Details</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="lr-inv-no" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Invoice Number
            </label>
            <input
              id="lr-inv-no"
              type="text"
              value={form.invoice_number}
              onChange={(e) => setField('invoice_number', e.target.value)}
              placeholder="Customer invoice no."
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-inv-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Invoice Date
            </label>
            <input
              id="lr-inv-date"
              type="date"
              value={form.invoice_date}
              onChange={(e) => setField('invoice_date', e.target.value)}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-inv-val" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Invoice Value (₹)
            </label>
            <input
              id="lr-inv-val"
              type="number"
              min="0"
              step="0.01"
              value={form.invoice_value}
              onChange={(e) => setField('invoice_value', e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-eway" className="block text-xs font-semibold text-slate-700 mb-1.5">
              E-Way Bill Number
            </label>
            <input
              id="lr-eway"
              type="text"
              value={form.eway_bill_number}
              onChange={(e) => setField('eway_bill_number', e.target.value)}
              placeholder="12-digit E-Way bill"
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label htmlFor="lr-pkgs" className="block text-xs font-semibold text-slate-700 mb-1.5">
              No. of Packages
            </label>
            <input
              id="lr-pkgs"
              type="number"
              min="0"
              step="1"
              value={form.num_packages}
              onChange={(e) => setField('num_packages', e.target.value)}
              placeholder="0"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-pack-method" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Packing Method
            </label>
            <input
              id="lr-pack-method"
              type="text"
              value={form.packing_method}
              onChange={(e) => setField('packing_method', e.target.value)}
              placeholder="Boxes / Bundles / Bags"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-act-wt" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Actual Weight
            </label>
            <input
              id="lr-act-wt"
              type="number"
              min="0"
              step="0.001"
              value={form.actual_weight}
              onChange={(e) => setField('actual_weight', e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-chg-wt" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Charged Weight
            </label>
            <input
              id="lr-chg-wt"
              type="number"
              min="0"
              step="0.001"
              value={form.charged_weight}
              onChange={(e) => setField('charged_weight', e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-wt-unit" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Weight Unit
            </label>
            <select
              id="lr-wt-unit"
              value={form.weight_unit}
              onChange={(e) => setField('weight_unit', e.target.value as WeightUnit)}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            >
              <option value="KG">KG</option>
              <option value="MT">MT</option>
              <option value="TON">TON</option>
              <option value="NOS">NOS</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_180px] gap-4">
          <div>
            <label htmlFor="lr-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Description of Goods *
            </label>
            <textarea
              id="lr-desc"
              rows={2}
              required
              value={form.description_of_goods}
              onChange={(e) => setField('description_of_goods', e.target.value)}
              placeholder="Describe the goods being transported"
              className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-hsn" className="block text-xs font-semibold text-slate-700 mb-1.5">
              HSN Code
            </label>
            <input
              id="lr-hsn"
              type="text"
              value={form.hsn_code}
              onChange={(e) => setField('hsn_code', e.target.value)}
              placeholder="Optional"
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
        </div>
      </section>

      {/* Freight Charges & Remarks */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-5">
        <h3 className="text-sm font-bold text-slate-900">Freight &amp; Charges</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end">
          <div>
            <label htmlFor="lr-freight" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Freight Amount (₹)
            </label>
            <input
              id="lr-freight"
              type="number"
              min="0"
              step="0.01"
              value={form.freight_amount}
              onChange={(e) => setField('freight_amount', e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-loading" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Loading Charges (₹)
            </label>
            <input
              id="lr-loading"
              type="number"
              min="0"
              step="0.01"
              value={form.loading_charges}
              onChange={(e) => setField('loading_charges', e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-unloading" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Unloading Charges (₹)
            </label>
            <input
              id="lr-unloading"
              type="number"
              min="0"
              step="0.01"
              value={form.unloading_charges}
              onChange={(e) => setField('unloading_charges', e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div>
            <label htmlFor="lr-other" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Other Charges (₹)
            </label>
            <input
              id="lr-other"
              type="number"
              min="0"
              step="0.01"
              value={form.other_charges}
              onChange={(e) => setField('other_charges', e.target.value)}
              placeholder="0.00"
              className="w-full h-10 px-3 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>
          <div className="h-10 px-3 rounded-lg bg-slate-900 text-white flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase text-slate-300">Total</span>
            <span className="font-mono font-bold text-sm tabular-nums">
              {formatCurrency(totalAmount)}
            </span>
          </div>
        </div>

        <p className="text-xs text-slate-600">
          In words: <span className="font-semibold text-slate-900">{amountInWordsINR(totalAmount)}</span>
        </p>

        <div>
          <label htmlFor="lr-remarks" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Remarks / Special Instructions
          </label>
          <textarea
            id="lr-remarks"
            rows={2}
            value={form.remarks}
            onChange={(e) => setField('remarks', e.target.value)}
            placeholder="Delivery contact, urgency notes, or special instructions"
            className="w-full p-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
          />
        </div>
      </section>

      {/* Primary Submit Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
        <div className="text-xs text-slate-600">
          {isEditing
            ? `Updating existing LR ${editingLr!.lr_number} — original LR number will never change.`
            : 'Click Generate LR to reserve the next sequential LR number and save permanently.'}
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center gap-2 h-11 px-6 text-sm font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Save className="w-4 h-4" />
          {submitting
            ? isEditing
              ? 'Updating LR…'
              : 'Generating LR…'
            : isEditing
              ? 'Update LR'
              : 'Generate LR'}
        </button>
      </div>
    </form>
  );
}
