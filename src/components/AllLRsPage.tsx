import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Download,
  Eye,
  FilePlus2,
  Pencil,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { CompanySettings, LorryReceipt } from '../types';
import { cancelLRSoft, fetchLRs } from '../lib/database';
import { isSupabaseConfigured } from '../lib/supabase';
import { extractErrorMessage, formatCurrency, formatDateDisplay } from '../lib/format';
import { generateLRPdf } from '../lib/pdfGenerator';
import { CancelModal } from './CancelModal';

interface AllLRsPageProps {
  settings: CompanySettings;
  refreshSignal: number;
  onViewLR: (lr: LorryReceipt) => void;
  onEditLR: (lr: LorryReceipt) => void;
  onNewLR: () => void;
  onChanged: () => void;
}

export function AllLRsPage({
  settings,
  refreshSignal,
  onViewLR,
  onEditLR,
  onNewLR,
  onChanged,
}: AllLRsPageProps) {
  const [lrs, setLrs] = useState<LorryReceipt[]>([]);
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [error, setError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [customerFilter, setCustomerFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Cancelled'>('All');

  const [cancelTarget, setCancelTarget] = useState<LorryReceipt | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const loadLRs = async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      setLrs([]);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchLRs({
        search,
        customer: customerFilter,
        dateFrom,
        dateTo,
        status: statusFilter,
      });
      setLrs(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to fetch LRs from Supabase.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadLRs();
    }, 200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, customerFilter, dateFrom, dateTo, statusFilter, refreshSignal]);

  const handleDownloadPdf = async (lr: LorryReceipt) => {
    setError(null);
    setDownloadingId(lr.id);
    try {
      await generateLRPdf(lr, settings);
    } catch (err) {
      setError(extractErrorMessage(err, `Failed to download PDF for ${lr.lr_number}.`));
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmCancel = async (reason: string) => {
    if (!cancelTarget) return;
    setCancelling(true);
    setError(null);
    try {
      await cancelLRSoft(cancelTarget.id, reason);
      setActionNotice(
        `LR ${cancelTarget.lr_number} has been marked Cancelled. Its number is permanently retired and will never be reused.`
      );
      setCancelTarget(null);
      onChanged();
      await loadLRs();
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to cancel LR.'));
    } finally {
      setCancelling(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setCustomerFilter('');
    setDateFrom('');
    setDateTo('');
    setStatusFilter('All');
  };

  const hasFilters = Boolean(search || customerFilter || dateFrom || dateTo || statusFilter !== 'All');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">All Lorry Receipts</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Search by full LR number, customer name, vehicle number, or date range.
          </p>
        </div>

        <button
          type="button"
          onClick={onNewLR}
          className="inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark cursor-pointer whitespace-nowrap"
        >
          <FilePlus2 className="w-4 h-4" />
          Generate LR
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_160px_160px] gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search LR number (e.g. AA-0025), customer, vehicle, route…"
              aria-label="Universal LR search"
              className="w-full h-10 pl-9 pr-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
            />
          </div>

          <input
            type="text"
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            placeholder="Filter by customer name"
            aria-label="Filter by customer"
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
          />

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-purple/25 focus:border-brand-purple"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['All', 'Active', 'Cancelled'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600">
            <span className="tabular-nums">
              {loading ? 'Loading…' : `${lrs.length} record${lrs.length === 1 ? '' : 's'}`}
            </span>
            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-purple hover:text-brand-purple-dark cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Clear filters
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {actionNotice && (
        <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-sm text-amber-900">
          {actionNotice}
        </div>
      )}

      {/* LR Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="h-11 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : lrs.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm font-medium text-slate-700">
              {hasFilters
                ? 'No Lorry Receipts match your current search or filters.'
                : 'No Lorry Receipts generated yet.'}
            </p>
            <p className="text-xs text-slate-500">
              {hasFilters
                ? 'Try clearing your filters or searching by another LR number.'
                : 'Generate your first LR to start sequential numbering from AA-0025.'}
            </p>
            {!hasFilters && (
              <button
                type="button"
                onClick={onNewLR}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Generate First LR
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4 whitespace-nowrap">LR Number</th>
                  <th className="py-3 px-3 whitespace-nowrap">LR Date</th>
                  <th className="py-3 px-3 whitespace-nowrap">Customer Name</th>
                  <th className="py-3 px-3 whitespace-nowrap">Consignee Name</th>
                  <th className="py-3 px-3 whitespace-nowrap">From</th>
                  <th className="py-3 px-3 whitespace-nowrap">To</th>
                  <th className="py-3 px-3 whitespace-nowrap">Vehicle No.</th>
                  <th className="py-3 px-3 text-right whitespace-nowrap">Freight Amount</th>
                  <th className="py-3 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lrs.map((lr) => (
                  <tr key={lr.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 font-mono font-bold text-brand-purple whitespace-nowrap">
                      {lr.lr_number}
                    </td>
                    <td className="py-3 px-3 text-slate-700 tabular-nums whitespace-nowrap">
                      {formatDateDisplay(lr.lr_date)}
                    </td>
                    <td className="py-3 px-3 text-slate-900 font-medium max-w-[160px] truncate">
                      {lr.consignor_name}
                    </td>
                    <td className="py-3 px-3 text-slate-700 max-w-[160px] truncate">
                      {lr.consignee_name}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {lr.from_location}
                    </td>
                    <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                      {lr.to_location}
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700 whitespace-nowrap">
                      {lr.vehicle_number || '—'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                      {formatCurrency(lr.total_amount)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          lr.status === 'Cancelled' ? 'text-red-600' : 'text-emerald-700'
                        }`}
                      >
                        {lr.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          title="View LR"
                          onClick={() => onViewLR(lr)}
                          className="p-1.5 rounded-md text-slate-600 hover:text-brand-purple hover:bg-brand-purple-soft cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Edit LR (keeps original LR number)"
                          onClick={() => onEditLR(lr)}
                          className="p-1.5 rounded-md text-slate-600 hover:text-brand-orange hover:bg-brand-orange-soft cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Download PDF"
                          disabled={downloadingId === lr.id}
                          onClick={() => handleDownloadPdf(lr)}
                          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200 disabled:opacity-40 cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          title="Print LR"
                          onClick={() => {
                            onViewLR(lr);
                            window.setTimeout(() => window.print(), 250);
                          }}
                          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-200 cursor-pointer"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        {lr.status === 'Active' && (
                          <button
                            type="button"
                            title="Cancel LR (soft cancel)"
                            onClick={() => setCancelTarget(lr)}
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

      {cancelTarget && (
        <CancelModal
          title="Cancel Lorry Receipt"
          documentNumber={cancelTarget.lr_number}
          description="This marks the LR as Cancelled without deleting it from Supabase. The LR number will never be reused."
          confirmLabel="Confirm Cancellation"
          submitting={cancelling}
          onClose={() => setCancelTarget(null)}
          onConfirm={handleConfirmCancel}
        />
      )}
    </div>
  );
}
