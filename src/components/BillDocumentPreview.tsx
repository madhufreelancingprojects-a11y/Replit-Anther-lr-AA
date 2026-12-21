import { useState } from 'react';
import { ArrowLeft, Download, Pencil, Printer, Truck } from 'lucide-react';
import type { Bill, CompanySettings } from '../types';
import { amountInWordsINR } from '../lib/amountInWords';
import {
  extractErrorMessage,
  formatCurrencyPlain,
  formatDateDisplay,
  safeImageSrc,
} from '../lib/format';
import { generateBillPdf } from '../lib/pdfGenerator';

interface BillDocumentPreviewProps {
  bill: Bill;
  settings: CompanySettings;
  onBack?: () => void;
  onEdit?: (bill: Bill) => void;
  onNew?: () => void;
  successMessage?: string | null;
}

export function BillDocumentPreview({
  bill,
  settings,
  onBack,
  onEdit,
  onNew,
  successMessage,
}: BillDocumentPreviewProps) {
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const logoSrc = safeImageSrc(settings.logo_url);
  const sigSrc = safeImageSrc(settings.signature_url);
  const stampSrc = safeImageSrc(settings.stamp_url);

  const items =
    bill.items && bill.items.length > 0
      ? bill.items
      : [
          {
            lr_id: null,
            lr_number: bill.primary_lr_number || '—',
            lr_date: bill.bill_date,
            from_location: bill.from_location,
            to_location: bill.to_location,
            vehicle_number: bill.vehicle_number,
            description: bill.description || 'Transportation charges',
            num_packages: 0,
            weight: 0,
            freight_charges: bill.freight_charges,
            loading_charges: bill.loading_charges,
            unloading_charges: bill.unloading_charges,
            other_charges: bill.other_charges,
            line_total: bill.subtotal,
          },
        ];

  const handleDownload = async () => {
    setPdfError(null);
    setDownloading(true);
    try {
      await generateBillPdf(bill, settings);
    } catch (err) {
      setPdfError(extractErrorMessage(err, 'Could not generate bill PDF. Please try again.'));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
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
              <span className="font-mono">{bill.bill_number}</span>
              <span className="text-slate-300">·</span>
              <span className={bill.status === 'Cancelled' ? 'text-red-600' : 'text-emerald-700'}>
                {bill.status}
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
              onClick={() => onEdit(bill)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Bill
            </button>
          )}
          {onNew && (
            <button
              type="button"
              onClick={onNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              New Bill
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

      {/* Printable A4 Bill Sheet */}
      <div className="overflow-x-auto pb-4 print-root-reset">
        <article className="print-document-sheet relative mx-auto w-full max-w-[210mm] min-w-[680px] bg-white border border-slate-800 text-slate-900 shadow-sm overflow-hidden">
          <div className="flex h-1.5">
            <div className="flex-1 bg-brand-purple" />
            <div className="w-28 bg-brand-orange" />
          </div>

          {bill.status === 'Cancelled' && (
            <div className="pointer-events-none select-none absolute inset-0 flex items-center justify-center z-10">
              <span className="text-6xl font-extrabold tracking-widest text-red-500/20 -rotate-24 border-4 border-red-500/20 px-8 py-3">
                CANCELLED
              </span>
            </div>
          )}

          {/* Header */}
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
                <div className="flex flex-wrap items-center gap-x-3 text-[10.5px] text-slate-600 pt-0.5">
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
              <div className="text-[11px] font-bold tracking-wider text-brand-purple uppercase pb-1.5 mb-2 border-b border-brand-purple/40">
                {bill.is_gst_bill ? 'Tax Invoice' : 'Freight Bill'}
              </div>
              <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                {bill.bill_number}
              </div>
              <div className="text-[11px] text-slate-700 mt-1 tabular-nums">
                Date: <span className="font-semibold">{formatDateDisplay(bill.bill_date)}</span>
              </div>
            </div>
          </div>

          {/* Bill To & References */}
          <div className="grid grid-cols-[1.45fr_1fr] border-b border-slate-500 text-xs">
            <div className="p-3 border-r border-slate-400 flex flex-col justify-between min-h-[100px]">
              <div>
                <div className="text-[9.5px] font-bold uppercase text-slate-500 mb-1">
                  Bill To (Customer)
                </div>
                <div className="font-bold text-sm text-slate-900">{bill.customer_name}</div>
                <div className="text-[11px] text-slate-700 mt-1 whitespace-pre-line leading-snug">
                  {bill.customer_address || '—'}
                </div>
              </div>
              <div className="text-[11px] font-semibold font-mono text-slate-900 mt-2">
                Customer GSTIN: {bill.customer_gst || '—'}
              </div>
            </div>
            <div className="p-3 bg-slate-50 space-y-2.5">
              <div>
                <div className="text-[9.5px] font-bold uppercase text-slate-500">
                  LR Reference(s)
                </div>
                <div className="font-mono font-semibold text-slate-900 mt-0.5 break-words">
                  {bill.primary_lr_number || '—'}
                </div>
              </div>
              <div>
                <div className="text-[9.5px] font-bold uppercase text-slate-500">Payment Terms</div>
                <div className="text-slate-800 mt-0.5">{bill.payment_terms || 'Due on receipt'}</div>
              </div>
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border-b border-slate-500">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-brand-purple text-white text-[10px] font-bold uppercase">
                  <th className="py-2 px-2 border-r border-white/25 w-10 text-center">S.No</th>
                  <th className="py-2 px-2 border-r border-white/25 w-24 text-left">LR No.</th>
                  <th className="py-2 px-2 border-r border-white/25 w-24 text-center">Date</th>
                  <th className="py-2 px-2 border-r border-white/25 text-left">Route (From → To)</th>
                  <th className="py-2 px-2 border-r border-white/25 w-28 text-left">Vehicle No.</th>
                  <th className="py-2 px-2 border-r border-white/25 text-left">Description</th>
                  <th className="py-2 px-2 w-28 text-right">Amount (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {items.map((item, idx) => (
                  <tr key={item.id ?? `${item.lr_number}-${idx}`} className="align-top">
                    <td className="py-2.5 px-2 border-r border-slate-300 text-center tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-2.5 px-2 border-r border-slate-300 font-mono font-semibold whitespace-nowrap">
                      {item.lr_number || '—'}
                    </td>
                    <td className="py-2.5 px-2 border-r border-slate-300 text-center tabular-nums whitespace-nowrap">
                      {item.lr_date ? formatDateDisplay(item.lr_date) : '—'}
                    </td>
                    <td className="py-2.5 px-2 border-r border-slate-300">
                      {[item.from_location, item.to_location].filter(Boolean).join(' → ') || '—'}
                    </td>
                    <td className="py-2.5 px-2 border-r border-slate-300 font-mono">
                      {item.vehicle_number || '—'}
                    </td>
                    <td className="py-2.5 px-2 border-r border-slate-300">
                      {item.description || 'Transportation charges'}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                      {formatCurrencyPlain(item.line_total)}
                    </td>
                  </tr>
                ))}
                {/* Breathing rows to preserve A4 balance */}
                {items.length < 4 && (
                  <tr className="h-24">
                    <td className="border-r border-slate-300" />
                    <td className="border-r border-slate-300" />
                    <td className="border-r border-slate-300" />
                    <td className="border-r border-slate-300" />
                    <td className="border-r border-slate-300" />
                    <td className="border-r border-slate-300" />
                    <td />
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Bank Details + Tax Totals */}
          <div className="grid grid-cols-[1.35fr_1fr] border-b border-slate-500 text-xs">
            <div className="border-r border-slate-400 flex flex-col justify-between">
              <div className="p-3 space-y-1.5">
                <div className="text-[9.5px] font-bold uppercase text-slate-500 mb-1">
                  Bank Account Details
                </div>
                <div className="grid grid-cols-[100px_1fr] gap-y-1 text-[11px]">
                  <span className="text-slate-500 font-medium">Account Name</span>
                  <span className="font-semibold text-slate-900">
                    {settings.bank_account_name || settings.company_name || '—'}
                  </span>
                  <span className="text-slate-500 font-medium">Bank Name</span>
                  <span className="font-semibold text-slate-900">{settings.bank_name || '—'}</span>
                  <span className="text-slate-500 font-medium">Account No.</span>
                  <span className="font-mono font-bold text-slate-900">
                    {settings.bank_account_number || '—'}
                  </span>
                  <span className="text-slate-500 font-medium">IFSC Code</span>
                  <span className="font-mono font-bold text-slate-900">
                    {settings.bank_ifsc || '—'}
                  </span>
                  <span className="text-slate-500 font-medium">Branch</span>
                  <span className="font-semibold text-slate-900">{settings.bank_branch || '—'}</span>
                </div>
              </div>
              <div className="p-3 border-t border-slate-300 bg-slate-50">
                <div className="text-[9.5px] font-bold uppercase text-slate-500">
                  Amount in Words
                </div>
                <div className="font-semibold text-slate-900 mt-0.5 leading-snug">
                  {bill.amount_in_words || amountInWordsINR(bill.grand_total)}
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between bg-slate-50">
              <div className="divide-y divide-slate-200 px-3 py-1">
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-600">Freight Charges</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyPlain(bill.freight_charges)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-600">Loading Charges</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyPlain(bill.loading_charges)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-600">Unloading Charges</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyPlain(bill.unloading_charges)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5">
                  <span className="text-slate-600">Other Charges</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyPlain(bill.other_charges)}
                  </span>
                </div>
                <div className="flex justify-between py-2 font-bold text-slate-900">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">
                    {formatCurrencyPlain(bill.subtotal)}
                  </span>
                </div>
                {bill.is_gst_bill && bill.gst_type === 'CGST_SGST' && (
                  <>
                    <div className="flex justify-between py-1.5 text-slate-700">
                      <span>CGST ({bill.gst_percentage / 2}%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrencyPlain(bill.cgst_amount)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5 text-slate-700">
                      <span>SGST ({bill.gst_percentage / 2}%)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrencyPlain(bill.sgst_amount)}
                      </span>
                    </div>
                  </>
                )}
                {bill.is_gst_bill && bill.gst_type === 'IGST' && (
                  <div className="flex justify-between py-1.5 text-slate-700">
                    <span>IGST ({bill.gst_percentage}%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrencyPlain(bill.igst_amount)}
                    </span>
                  </div>
                )}
              </div>

              <div className="bg-brand-purple text-white px-3 py-3 flex items-center justify-between">
                <span className="font-bold text-xs uppercase">Grand Total</span>
                <span className="font-mono font-bold text-lg tabular-nums">
                  ₹{formatCurrencyPlain(bill.grand_total)}
                </span>
              </div>
            </div>
          </div>

          {/* Terms & Signature */}
          <div className="grid grid-cols-[1fr_210px] min-h-[120px] text-xs">
            <div className="p-3 border-r border-slate-400 flex flex-col justify-between">
              <div className="space-y-2">
                <div>
                  <div className="text-[9.5px] font-bold uppercase text-slate-500 mb-1">
                    Terms &amp; Conditions
                  </div>
                  <p className="text-[10px] text-slate-600 whitespace-pre-line leading-relaxed">
                    {settings.bill_terms || 'Subject to local jurisdiction only.'}
                  </p>
                </div>
                {bill.remarks && (
                  <div className="pt-1 text-[10.5px] text-slate-800">
                    <span className="font-bold">Remarks:</span> {bill.remarks}
                  </div>
                )}
              </div>
              {settings.jurisdiction && (
                <div className="text-[10px] font-bold text-slate-900 pt-2">
                  Subject to {settings.jurisdiction} Jurisdiction Only
                </div>
              )}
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
            {settings.company_name || 'Ammaiyappa Transport'} · Bill No: {bill.bill_number} · Status:{' '}
            {bill.status}
          </div>
        </article>
      </div>
    </div>
  );
}
