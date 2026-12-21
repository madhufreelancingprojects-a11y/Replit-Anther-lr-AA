import { useState } from 'react';
import { Check, Copy, Database, Download, Lock, ShieldCheck, Truck, X } from 'lucide-react';
import schemaSql from '../../supabase/schema.sql?raw';

interface SupabaseSetupScreenProps {
  onClose?: () => void;
}

export function SupabaseSetupScreen({ onClose }: SupabaseSetupScreenProps) {
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedEnv, setCopiedEnv] = useState(false);

  const envSnippet = `VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-supabase-anon-key`;

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(schemaSql);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(envSnippet);
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([schemaSql], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ammaiyappa-transport-schema.sql';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="supabase-setup-title"
    >
      <div className="max-w-3xl w-full bg-half-white-card border border-magenta-border rounded-xl p-6 sm:p-8 my-auto space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-magenta-primary flex items-center justify-center text-white shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 id="supabase-setup-title" className="text-xl font-bold text-slate-900">
                Connect Supabase PostgreSQL
              </h2>
              <p className="text-xs text-slate-600">
                Direct-access database setup for Ammaiyappa Transport
              </p>
            </div>
          </div>
          {onClose && (
            <button
              type="button"
              aria-label="Close setup guide"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-magenta-soft cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          All Lorry Receipts, customer bills, logos, and company settings are stored permanently in
          Supabase. Follow these two steps to connect your project (no login screen required):
        </p>

        <ol className="space-y-5">
          <li className="border-t border-magenta-border/60 pt-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="space-y-1 max-w-md">
                <h3 className="text-sm font-bold text-slate-900">
                  1. Run schema.sql in Supabase SQL Editor
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Creates <code className="font-mono bg-magenta-soft px-1.5 py-0.5 rounded">company_settings</code>,{' '}
                  <code className="font-mono bg-magenta-soft px-1.5 py-0.5 rounded">lrs</code>,{' '}
                  <code className="font-mono bg-magenta-soft px-1.5 py-0.5 rounded">lr_counter</code> (starts at{' '}
                  <strong className="font-mono text-magenta-deep">AA-0025</strong>),{' '}
                  <code className="font-mono bg-magenta-soft px-1.5 py-0.5 rounded">bills</code>,{' '}
                  <code className="font-mono bg-magenta-soft px-1.5 py-0.5 rounded">bill_items</code>, atomic RPC
                  functions, and the <code className="font-mono bg-magenta-soft px-1.5 py-0.5 rounded">company-assets</code> storage bucket.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleCopySql}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-magenta-border bg-white text-magenta-deep hover:bg-magenta-soft transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedSql ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedSql ? 'Copied' : 'Copy SQL'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSql}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-magenta-primary text-white hover:bg-magenta-dark transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download schema.sql
                </button>
              </div>
            </div>
          </li>

          <li className="border-t border-magenta-border/60 pt-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  2. Add environment variables (.env or Netlify Site Settings)
                </h3>
                <p className="text-xs text-slate-600">
                  Use only your base Project URL (no <code className="font-mono">/rest/v1</code> suffix) and public{' '}
                  <strong className="font-semibold">anon</strong> key. Never place your{' '}
                  <code className="font-mono">service_role</code> key in frontend code.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyEnv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-magenta-border bg-white text-magenta-deep hover:bg-magenta-soft transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedEnv ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedEnv ? 'Copied' : 'Copy .env'}
              </button>
            </div>
            <pre className="mt-3 p-4 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
              {envSnippet}
            </pre>
          </li>
        </ol>

        <div className="border-t border-magenta-border/60 pt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-magenta-primary" />
              Atomic AA-0025+ LR numbering
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-magenta-primary" />
              Immutable LR &amp; Bill numbers
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-magenta-primary" />
              Netlify ready
            </span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-magenta-primary text-white hover:bg-magenta-dark cursor-pointer"
            >
              Back to App
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
