import { useState } from 'react';
import { ArrowLeft, Download, Pencil, Printer, Truck } from 'lucide-react';
import type { CompanySettings, LorryReceipt } from '../types';
import { amountInWordsINR } from '../lib/amountInWords';
import {
  extractErrorMessage,
  formatCurrencyPlain,
  formatDateDisplay,
  safeImageSrc,
} from '../lib/format';
import { generateLRPdf } from '../lib/pdfGenerator';

interface LRDocumentPreviewProps {
  lr: LorryReceipt;
  settings: CompanySettings;
  onBack?: () => void;
  onEdit?: (lr: LorryReceipt) => void;
  onNew?: () => void;
  successMessage?: string | null;
}

export function LRDocumentPreview({
  lr,
  settings,
  onBack,
  onEdit,
  onNew,
  successMessage,
}: LRDocumentPreviewProps) {
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const logoSrc = safeImageSrc(settings.logo_url);
  const sigSrc = safeImageSrc(settings.signature_url);
  const stampSrc = safeImageSrc(settings.stamp_url);

  const handleDownload = async () => {
    setPdfError(null);
    setDownloading(true);
    try {
      await generateLRPdf(lr, settings);
    } catch (err) {
      setPdfError(extractErrorMessage(err, 'Could not generate PDF. Please try again.'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Action Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <span className="font-mono">{lr.lr_number}</span>
              <span className="text-slate-300">·</span>
              <span className={lr.status === 'Cancelled' ? 'text-red-600' : 'text-emerald-700'}>
                {lr.status}
              </span>
            </div>
            {successMessage && (
              <p className="text-xs text-emerald-700 font-medium mt-0.5">{successMessage}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(lr)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit LR
            </button>
          )}
          {onNew && (
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              New LR
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading ? 'Preparing PDF…' : 'Download PDF'}
          </button>
        </div>
      </div>

      {pdfError && (
        <div className="no-print p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
          {pdfError}
        </div>
      )}

      {/* Printable A4 Lorry Receipt Sheet */}
      <div className="overflow-x-auto pb-4 print-root-reset">
        <article className="print-document-sheet relative mx-auto w-full max-w-[210mm] min-w-[680px] bg-white border border-slate-800 text-slate-900 shadow-sm overflow-hidden">
          {/* Brand Top Bar */}
          <div className="flex h-1.5">
            <div className="flex-1 bg-brand-purple" />
            <div className="w-28 bg-brand-orange" />
          </div>

          {lr.status === 'Cancelled' && (
            <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-10">
              <span className="text-6xl font-extrabold tracking-widest text-red-500/20 -rotate-24 border-4 border-red-500/20 px-8 py-3">
                CANCELLED
              </span>
            </div>
          )}

          {/* Header Band */}
          <div className="grid grid-cols-[1fr_195px] gap-4 p-4 border-b border-slate-800 items-center">
            <div className="flex items-start gap-3.5 min-w-0">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt={settings.company_name}
                  referrerPolicy="no-referrer"
                  className="w-20 h-20 object-contain shrink-0 border border-slate-200 p-1"
                />
              ) : (
                <div className="w-16 h-16 rounded-md bg-brand-purple text-white flex items-center justify-center shrink-0">
                  <Truck className="w-9 h-9" />
                </div>
              )}
              <div className="min-w-0 space-y-0.5">
                <h2 className="font-display text-xl font-extrabold tracking-tight text-brand-purple uppercase leading-tight">
                  {settings.company_name || 'Ammaiyappa Transport'}
                </h2>
                <p className="text-[11px] font-bold text-brand-orange">
                  {settings.tagline || 'Fleet Owners & Transport Contractors'}
                </p>
                {settings.address && (
                  <p className="text-[11px] text-slate-700 leading-snug">{settings.address}</p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10.5px] text-slate-600 pt-0.5">
                  {settings.phone && <span>Ph: {settings.phone}</span>}
                  {settings.email && <span>Email: {settings.email}</span>}
                </div>
                {(settings.gst_number || settings.pan_number) && (
                  <div className="flex flex-wrap items-center gap-x-3 text-[10.5px] font-semibold text-slate-900 font-mono">
                    {settings.gst_number && <span>GSTIN: {settings.gst_number}</span>}
                    {settings.pan_number && <span>PAN: {settings.pan_number}</span>}
                  </div>
                )}
              </div>
            </div>

            <div className="border border-slate-400 bg-brand-purple-soft p-3 text-center">
              <div className="text-[10px] font-bold tracking-wider text-brand-purple uppercase">
                Consignment Note
              </div>
              <div className="text-[9.5px] font-semibold text-slate-600 uppercase pb-1.5 mb-2 border-b border-brand-purple/40">
                Lorry Receipt (LR)
              </div>
              <div className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                {lr.lr_number}
              </div>
              <div className="text-[11px] text-slate-700 mt-1 tabular-nums">
                Date: <span className="font-semibold">{formatDateDisplay(lr.lr_date)}</span>
              </div>
            </div>
          </div>

          {/* Route / Risk / Payment Strip */}
          <div className="grid grid-cols-4 border-b border-slate-500 text-xs">
            <div className="p-2.5 border-r border-slate-400 bg-slate-50">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">From</div>
              <div className="font-bold text-sm text-slate-900 mt-0.5">{lr.from_location || '—'}</div>
            </div>
            <div className="p-2.5 border-r border-slate-400 bg-slate-50">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">To</div>
              <div className="font-bold text-sm text-slate-900 mt-0.5">{lr.to_location || '—'}</div>
            </div>
            <div className="p-2.5 border-r border-slate-400 bg-slate-50">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Risk Basis</div>
              <div className="font-semibold text-slate-900 mt-0.5">{lr.risk_type}</div>
            </div>
            <div className="p-2.5 bg-brand-purple-soft">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Payment Basis</div>
              <div className="font-bold text-sm text-brand-orange uppercase mt-0.5">
                {lr.payment_type}
              </div>
            </div>
          </div>

          {/* Consignor & Consignee */}
          <div className="grid grid-cols-2 border-b border-slate-500 text-xs">
            <div className="p-3 border-r border-slate-400 flex flex-col justify-between min-h-[104px]">
              <div>
                <div className="text-[9.5px] font-bold uppercase text-slate-500 mb-1">
                  Consignor (Sender)
                </div>
                <div className="font-bold text-sm text-slate-900">{lr.consignor_name}</div>
                <div className="text-[11px] text-slate-700 mt-1 whitespace-pre-line leading-snug">
                  {lr.consignor_address || '—'}
                </div>
              </div>
              <div className="text-[11px] font-semibold font-mono text-slate-900 mt-2">
                GSTIN: {lr.consignor_gst || '—'}
              </div>
            </div>
            <div className="p-3 flex flex-col justify-between min-h-[104px]">
              <div>
                <div className="text-[9.5px] font-bold uppercase text-slate-500 mb-1">
                  Consignee (Receiver)
                </div>
                <div className="font-bold text-sm text-slate-900">{lr.consignee_name}</div>
                <div className="text-[11px] text-slate-700 mt-1 whitespace-pre-line leading-snug">
                  {lr.consignee_address || '—'}
                </div>
              </div>
              <div className="text-[11px] font-semibold font-mono text-slate-900 mt-2">
                GSTIN: {lr.consignee_gst || '—'}
              </div>
            </div>
          </div>

          {/* Vehicle & Driver */}
          <div className="grid grid-cols-4 border-b border-slate-500 bg-slate-50 text-xs">
            <div className="p-2.5 border-r border-slate-400">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Vehicle Number</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">
                {lr.vehicle_number || '—'}
              </div>
            </div>
            <div className="p-2.5 border-r border-slate-400">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Vehicle Type</div>
              <div className="font-semibold text-slate-900 mt-0.5">{lr.vehicle_type || '—'}</div>
            </div>
            <div className="p-2.5 border-r border-slate-400">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Driver Name</div>
              <div className="font-semibold text-slate-900 mt-0.5">{lr.driver_name || '—'}</div>
            </div>
            <div className="p-2.5">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Driver Mobile</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5">
                {lr.driver_mobile || '—'}
              </div>
            </div>
          </div>

          {/* Invoice & E-Way Bill */}
          <div className="grid grid-cols-4 border-b border-slate-500 text-xs">
            <div className="p-2.5 border-r border-slate-400">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Party Invoice No.</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5">
                {lr.invoice_number || '—'}
              </div>
            </div>
            <div className="p-2.5 border-r border-slate-400">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Invoice Date</div>
              <div className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                {lr.invoice_date ? formatDateDisplay(lr.invoice_date) : '—'}
              </div>
            </div>
            <div className="p-2.5 border-r border-slate-400">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">Invoice Value</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {lr.invoice_value ? `₹${formatCurrencyPlain(lr.invoice_value)}` : '—'}
              </div>
            </div>
            <div className="p-2.5">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">E-Way Bill No.</div>
              <div className="font-mono font-semibold text-slate-900 mt-0.5">
                {lr.eway_bill_number || '—'}
              </div>
            </div>
          </div>

          {/* Goods & Freight Matrix */}
          <div className="border-b border-slate-500">
            <div className="grid grid-cols-[74px_82px_1fr_84px_88px_165px] bg-brand-purple text-white text-[10px] font-bold uppercase">
              <div className="p-2 border-r border-white/25 text-center">No. of Pkgs</div>
              <div className="p-2 border-r border-white/25">Packing</div>
              <div className="p-2 border-r border-white/25">Description of Goods (Said to Contain)</div>
              <div className="p-2 border-r border-white/25 text-right">Actual Wt.</div>
              <div className="p-2 border-r border-white/25 text-right">Charged Wt.</div>
              <div className="p-2 text-right">Freight Charges (₹)</div>
            </div>

            <div className="grid grid-cols-[74px_82px_1fr_84px_88px_165px] min-h-[210px] text-xs">
              <div className="p-3 border-r border-slate-400 text-center font-mono font-bold text-base tabular-nums">
                {lr.num_packages || 0}
              </div>
              <div className="p-3 border-r border-slate-400 text-slate-800">
                {lr.packing_method || '—'}
              </div>
              <div className="p-3 border-r border-slate-400 flex flex-col justify-between">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-900 whitespace-pre-line leading-relaxed">
                    {lr.description_of_goods || '—'}
                  </div>
                  {lr.hsn_code && (
                    <div className="text-[11px] font-mono text-slate-600">
                      HSN Code: {lr.hsn_code}
                    </div>
                  )}
                </div>
                <div className="text-[10px] italic text-slate-500 pt-4">
                  Contents, quality &amp; value not verified by carrier
                </div>
              </div>
              <div className="p-3 border-r border-slate-400 text-right font-mono font-semibold tabular-nums">
                {lr.actual_weight} {lr.weight_unit}
              </div>
              <div className="p-3 border-r border-slate-400 text-right font-mono font-semibold tabular-nums">
                {lr.charged_weight} {lr.weight_unit}
              </div>
              <div className="flex flex-col justify-between">
                <div className="divide-y divide-slate-200">
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-[11px] text-slate-600">Freight</span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatCurrencyPlain(lr.freight_amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-[11px] text-slate-600">Loading</span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatCurrencyPlain(lr.loading_charges)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-[11px] text-slate-600">Unloading</span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatCurrencyPlain(lr.unloading_charges)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-[11px] text-slate-600">Other</span>
                    <span className="font-mono tabular-nums font-medium">
                      {formatCurrencyPlain(lr.other_charges)}
                    </span>
                  </div>
                </div>
                <div className="bg-brand-purple-soft border-t border-slate-600 px-3 py-2.5">
                  <div className="text-[9.5px] font-bold uppercase text-brand-purple">Total (INR)</div>
                  <div className="font-mono font-bold text-base text-slate-900 text-right tabular-nums">
                    ₹{formatCurrencyPlain(lr.total_amount)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Amount in Words */}
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-500 text-xs flex gap-2">
            <span className="font-bold uppercase text-[10px] text-slate-500 shrink-0 pt-0.5">
              Total in Words:
            </span>
            <span className="font-semibold text-slate-900">{amountInWordsINR(lr.total_amount)}</span>
          </div>

          {/* Remarks */}
          <div className="px-3 py-2.5 border-b border-slate-500 text-xs min-h-[48px]">
            <div className="text-[9.5px] font-bold uppercase text-slate-500 mb-0.5">
              Remarks / Special Instructions
            </div>
            <div className="text-slate-800 whitespace-pre-line">{lr.remarks || '—'}</div>
          </div>

          {/* Footer: Terms + Signatures */}
          <div className="grid grid-cols-[1fr_140px_190px] min-h-[120px] text-xs">
            <div className="p-3 border-r border-slate-400 flex flex-col justify-between">
              <div>
                <div className="text-[9.5px] font-bold uppercase text-slate-500 mb-1">
                  Terms &amp; Conditions
                </div>
                <p className="text-[10px] text-slate-600 whitespace-pre-line leading-relaxed">
                  {settings.lr_terms || 'Subject to local jurisdiction only.'}
                </p>
              </div>
              {settings.jurisdiction && (
                <div className="text-[10px] font-bold text-slate-900 pt-2">
                  Subject to {settings.jurisdiction} Jurisdiction Only
                </div>
              )}
            </div>

            <div className="p-3 border-r border-slate-400 flex flex-col justify-between text-center">
              <div className="text-[9.5px] font-bold uppercase text-slate-500">
                Receiver Signature
              </div>
              <div className="text-[10px] text-slate-500 border-t border-slate-300 pt-1">
                Name &amp; Seal
              </div>
            </div>

            <div className="p-3 flex flex-col justify-between text-center">
              <div className="text-[10px] font-bold text-brand-purple">
                For {settings.company_name || 'Ammaiyappa Transport'}
              </div>
              <div className="flex items-center justify-center gap-2 min-h-[56px]">
                {stampSrc && (
                  <img
                    src={stampSrc}
                    alt="Company stamp"
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 object-contain opacity-90"
                  />
                )}
                {sigSrc && (
                  <img
                    src={sigSrc}
                    alt="Authorized signature"
                    referrerPolicy="no-referrer"
                    className="h-11 max-w-[96px] object-contain"
                  />
                )}
              </div>
              <div className="text-[10px] font-bold text-slate-900 border-t border-slate-300 pt-1">
                Authorized Signatory
              </div>
            </div>
          </div>

          <div className="border-t border-slate-300 bg-slate-50 px-3 py-1.5 text-center text-[10px] text-slate-500">
            {settings.company_name || 'Ammaiyappa Transport'} · LR No: {lr.lr_number} · Status: {lr.status}
          </div>
        </article>
      </div>
    </div>
  );
}
