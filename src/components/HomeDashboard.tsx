import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  FilePlus2,
  ReceiptText,
  RefreshCw,
} from 'lucide-react';
import type { Bill, DashboardMetrics, LorryReceipt } from '../types';
import { fetchDashboardMetrics } from '../lib/database';
import { extractErrorMessage, formatCurrency, formatDateDisplay } from '../lib/format';

interface HomeDashboardProps {
  refreshSignal: number;
  supabaseConnected: boolean;
  onOpenSetup: () => void;
  onQuickGenerateLR: () => void;
  onQuickGenerateBill: () => void;
  onOpenAllLRs: () => void;
  onViewLR: (lr: LorryReceipt) => void;
  onViewBill: (bill: Bill) => void;
}

export function HomeDashboard({
  refreshSignal,
  supabaseConnected,
  onOpenSetup,
  onQuickGenerateLR,
  onQuickGenerateBill,
  onOpenAllLRs,
  onViewLR,
  onViewBill,
}: HomeDashboardProps) {
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(supabaseConnected);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    if (!supabaseConnected) {
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardMetrics();
      setMetrics(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to load dashboard data from Supabase.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSignal, supabaseConnected]);

  return (
    <div className="space-y-6">
      {/* Header Row & Quick Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
            Operations Overview
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Live Lorry Receipt and billing figures from Supabase.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={onQuickGenerateBill}
            className="inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold rounded-lg bg-brand-orange text-white hover:bg-brand-orange-dark transition-colors cursor-pointer whitespace-nowrap"
          >
            <ReceiptText className="w-4 h-4" />
            Quick Generate Bill
          </button>
          <button
            type="button"
            onClick={onQuickGenerateLR}
            className="inline-flex items-center gap-2 h-10 px-4 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark transition-colors cursor-pointer whitespace-nowrap"
          >
            <FilePlus2 className="w-4 h-4" />
            Quick Generate LR
          </button>
        </div>
      </div>

      {!supabaseConnected && (
        <div className="p-4 rounded-xl border border-magenta-border bg-magenta-soft flex flex-wrap items-center justify-between gap-3 text-sm text-magenta-deep">
          <div className="space-y-0.5">
            <p className="font-semibold">Supabase database not connected yet</p>
            <p className="text-xs text-slate-700">
              Add your Supabase URL and anon key to enable permanent LR storage, sequential AA-0025+ numbering, and customer billing.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenSetup}
            className="px-4 py-2 text-xs font-semibold rounded-lg bg-magenta-primary text-white hover:bg-magenta-dark transition-colors cursor-pointer whitespace-nowrap"
          >
            View Setup Guide
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <div className="space-y-1">
            <p className="font-semibold">Unable to load dashboard records</p>
            <p>{error}</p>
          </div>
        </div>
      )}

      {/* KPI Strip — clean flat surfaces with hairline dividers */}
      <div className="grid grid-cols-1 sm:grid-cols-3 bg-white border border-slate-200 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500">Total LRs Generated</div>
          {loading ? (
            <div className="h-9 w-20 bg-slate-100 rounded mt-2 animate-pulse" />
          ) : (
            <div className="text-3xl font-bold font-mono text-slate-900 tabular-nums mt-2">
              {metrics?.totalLrs ?? 0}
            </div>
          )}
          <div className="text-xs text-slate-500 mt-1.5 tabular-nums">
            {metrics ? `${metrics.activeLrs} active` : '—'}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500">Total Bills Generated</div>
          {loading ? (
            <div className="h-9 w-20 bg-slate-100 rounded mt-2 animate-pulse" />
          ) : (
            <div className="text-3xl font-bold font-mono text-slate-900 tabular-nums mt-2">
              {metrics?.totalBills ?? 0}
            </div>
          )}
          <div className="text-xs text-slate-500 mt-1.5">Saved in Supabase PostgreSQL</div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="text-xs font-medium text-slate-500">Latest LR Number</div>
          {loading ? (
            <div className="h-9 w-28 bg-slate-100 rounded mt-2 animate-pulse" />
          ) : (
            <div className="text-3xl font-bold font-mono text-brand-purple tabular-nums mt-2">
              {metrics?.latestLrNumber ?? 'None yet'}
            </div>
          )}
          <div className="text-xs text-slate-500 mt-1.5">
            {metrics && metrics.totalLrs === 0 ? 'First LR will be AA-0025' : 'Sequential atomic series'}
          </div>
        </div>
      </div>

      {/* Recent Records Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        {/* Recent LRs */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Lorry Receipts</h3>
            <button
              type="button"
              onClick={onOpenAllLRs}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-purple hover:text-brand-purple-dark cursor-pointer whitespace-nowrap"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : !metrics || metrics.recentLrs.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No Lorry Receipts recorded yet. Generate your first LR to start sequence AA-0025.
              </p>
              <button
                type="button"
                onClick={onQuickGenerateLR}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Generate First LR
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">LR No.</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Consignor</th>
                    <th className="py-2.5 px-3">Route</th>
                    <th className="py-2.5 px-4 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.recentLrs.map((lr) => (
                    <tr
                      key={lr.id}
                      onClick={() => onViewLR(lr)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-brand-purple whitespace-nowrap">
                        {lr.lr_number}
                      </td>
                      <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateDisplay(lr.lr_date)}
                      </td>
                      <td className="py-3 px-3 text-slate-900 font-medium max-w-[140px] truncate">
                        {lr.consignor_name}
                      </td>
                      <td className="py-3 px-3 text-slate-600 max-w-[150px] truncate">
                        {lr.from_location} → {lr.to_location}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(lr.total_amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Recent Bills */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Customer Bills</h3>
            <button
              type="button"
              onClick={onQuickGenerateBill}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-orange hover:text-brand-orange-dark cursor-pointer whitespace-nowrap"
            >
              Open billing
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {loading ? (
            <div className="p-5 space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : !metrics || metrics.recentBills.length === 0 ? (
            <div className="p-8 text-center space-y-3">
              <p className="text-sm text-slate-600">
                No customer bills created yet. You can create GST or non-GST bills from any existing LR.
              </p>
              <button
                type="button"
                onClick={onQuickGenerateBill}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-brand-orange text-white hover:bg-brand-orange-dark cursor-pointer"
              >
                <ReceiptText className="w-3.5 h-3.5" />
                Create First Bill
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 font-semibold">
                    <th className="py-2.5 px-4">Bill No.</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">LR Ref</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {metrics.recentBills.map((bill) => (
                    <tr
                      key={bill.id}
                      onClick={() => onViewBill(bill)}
                      className="hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-brand-orange whitespace-nowrap">
                        {bill.bill_number}
                      </td>
                      <td className="py-3 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDateDisplay(bill.bill_date)}
                      </td>
                      <td className="py-3 px-3 text-slate-900 font-medium max-w-[140px] truncate">
                        {bill.customer_name}
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600 max-w-[120px] truncate">
                        {bill.primary_lr_number || '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatCurrency(bill.grand_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
