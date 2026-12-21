import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Save, Trash2, Upload } from 'lucide-react';
import type { CompanySettings } from '../types';
import {
  fetchCompanySettingsRaw,
  resolveAssetUrl,
  saveCompanySettings,
  uploadCompanyAsset,
} from '../lib/database';
import { isSupabaseConfigured } from '../lib/supabase';
import { extractErrorMessage, safeImageSrc } from '../lib/format';

interface CompanySettingsPageProps {
  onSettingsUpdated: (resolvedSettings: CompanySettings) => void;
}

export function CompanySettingsPage({ onSettingsUpdated }: CompanySettingsPageProps) {
  const [rawSettings, setRawSettings] = useState<CompanySettings>({
    company_name: 'Ammaiyappa Transport',
    tagline: 'Fleet Owners & Transport Contractors',
    logo_url: '',
    address: '',
    phone: '',
    email: '',
    gst_number: '',
    pan_number: '',
    bank_name: '',
    bank_account_name: 'Ammaiyappa Transport',
    bank_account_number: '',
    bank_ifsc: '',
    bank_branch: '',
    signature_url: '',
    stamp_url: '',
    jurisdiction: '',
    lr_terms: '',
    bill_terms: '',
  });
  const [previews, setPreviews] = useState<{ logo: string; signature: string; stamp: string }>({
    logo: '',
    signature: '',
    stamp: '',
  });
  const [loading, setLoading] = useState(isSupabaseConfigured);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<'logo' | 'signature' | 'stamp' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const raw = await fetchCompanySettingsRaw();
        setRawSettings(raw);
        const [logo, signature, stamp] = await Promise.all([
          resolveAssetUrl(raw.logo_url),
          resolveAssetUrl(raw.signature_url),
          resolveAssetUrl(raw.stamp_url),
        ]);
        setPreviews({ logo, signature, stamp });
      } catch (err) {
        setError(extractErrorMessage(err, 'Failed to load company settings from Supabase.'));
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, []);

  const handleUpload = async (
    kind: 'logo' | 'signature' | 'stamp',
    e: ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setSuccess(null);
    setUploading(kind);
    try {
      const { storagePath, signedUrl } = await uploadCompanyAsset(file, kind);
      const key =
        kind === 'logo' ? 'logo_url' : kind === 'signature' ? 'signature_url' : 'stamp_url';
      setRawSettings((prev) => ({ ...prev, [key]: storagePath }));
      setPreviews((prev) => ({ ...prev, [kind]: signedUrl }));
      setSuccess(
        `${kind.charAt(0).toUpperCase() + kind.slice(1)} uploaded to Supabase Storage. Click Save Settings to apply it to all documents.`
      );
    } catch (err) {
      setError(extractErrorMessage(err, `Failed to upload ${kind}.`));
    } finally {
      setUploading(null);
    }
  };

  const handleClearAsset = (kind: 'logo' | 'signature' | 'stamp') => {
    const key = kind === 'logo' ? 'logo_url' : kind === 'signature' ? 'signature_url' : 'stamp_url';
    setRawSettings((prev) => ({ ...prev, [key]: '' }));
    setPreviews((prev) => ({ ...prev, [kind]: '' }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const saved = await saveCompanySettings(rawSettings);
      const [logo, signature, stamp] = await Promise.all([
        resolveAssetUrl(saved.logo_url),
        resolveAssetUrl(saved.signature_url),
        resolveAssetUrl(saved.stamp_url),
      ]);
      setRawSettings(saved);
      setPreviews({ logo, signature, stamp });
      onSettingsUpdated({
        ...saved,
        logo_url: logo,
        signature_url: signature,
        stamp_url: stamp,
      });
      setSuccess('Company settings saved permanently to Supabase.');
    } catch (err) {
      setError(extractErrorMessage(err, 'Failed to save company settings.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
        <div className="h-6 w-48 bg-slate-100 rounded animate-pulse" />
        <div className="h-24 bg-slate-100 rounded animate-pulse" />
        <div className="h-24 bg-slate-100 rounded animate-pulse" />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Company Settings</h2>
          <p className="text-sm text-slate-600 mt-0.5">
            These details, logos, bank info, signature, and stamp appear on every generated LR and
            bill PDF.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 h-10 px-5 text-xs font-semibold rounded-lg bg-brand-purple text-white hover:bg-brand-purple-dark disabled:opacity-60 cursor-pointer whitespace-nowrap"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving…' : 'Save Settings'}
        </button>
      </div>

      {error && (
        <div className="p-4 rounded-xl border border-red-200 bg-red-50 flex items-start gap-3 text-sm text-red-800">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 flex items-start gap-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
          <span>{success}</span>
        </div>
      )}

      {/* Brand Assets Upload (Private Supabase Storage) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">
          Logo, Authorized Signature &amp; Company Stamp
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {(
            [
              { kind: 'logo', label: 'Company Logo', hint: 'PNG, JPG or WebP (max 2 MB)' },
              { kind: 'signature', label: 'Authorized Signature', hint: 'Transparent PNG recommended' },
              { kind: 'stamp', label: 'Company Stamp', hint: 'Round seal PNG recommended' },
            ] as const
          ).map((slot) => {
            const previewSrc = safeImageSrc(previews[slot.kind]);
            return (
              <div
                key={slot.kind}
                className="border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3 bg-slate-50/60"
              >
                <div>
                  <div className="text-xs font-bold text-slate-800">{slot.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{slot.hint}</div>
                </div>
                <div className="h-24 bg-white border border-dashed border-slate-300 rounded-lg flex items-center justify-center p-2 overflow-hidden">
                  {previewSrc ? (
                    <img
                      src={previewSrc}
                      alt={slot.label}
                      referrerPolicy="no-referrer"
                      className="max-h-20 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400">No image uploaded</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading === slot.kind ? 'Uploading…' : 'Upload'}
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="sr-only"
                      disabled={uploading !== null}
                      onChange={(e) => void handleUpload(slot.kind, e)}
                    />
                  </label>
                  {previewSrc && (
                    <button
                      type="button"
                      aria-label={`Remove ${slot.label}`}
                      onClick={() => handleClearAsset(slot.kind)}
                      className="h-9 w-9 flex items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:text-red-600 hover:border-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Company Details */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Business Information</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cs-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Company Name *
            </label>
            <input
              id="cs-name"
              type="text"
              required
              value={rawSettings.company_name}
              onChange={(e) => setRawSettings((p) => ({ ...p, company_name: e.target.value }))}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="cs-tagline" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Subheading / Tagline
            </label>
            <input
              id="cs-tagline"
              type="text"
              value={rawSettings.tagline}
              onChange={(e) => setRawSettings((p) => ({ ...p, tagline: e.target.value }))}
              placeholder="Fleet Owners & Transport Contractors"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="cs-jurisdiction" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Jurisdiction City
            </label>
            <input
              id="cs-jurisdiction"
              type="text"
              value={rawSettings.jurisdiction}
              onChange={(e) => setRawSettings((p) => ({ ...p, jurisdiction: e.target.value }))}
              placeholder="e.g. Chennai / Madurai"
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="cs-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Phone Number
            </label>
            <input
              id="cs-phone"
              type="tel"
              value={rawSettings.phone}
              onChange={(e) => setRawSettings((p) => ({ ...p, phone: e.target.value }))}
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="cs-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Email Address
            </label>
            <input
              id="cs-email"
              type="email"
              value={rawSettings.email}
              onChange={(e) => setRawSettings((p) => ({ ...p, email: e.target.value }))}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="cs-gst" className="block text-xs font-semibold text-slate-700 mb-1.5">
              GST Number
            </label>
            <input
              id="cs-gst"
              type="text"
              value={rawSettings.gst_number}
              onChange={(e) =>
                setRawSettings((p) => ({ ...p, gst_number: e.target.value.toUpperCase() }))
              }
              className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="cs-pan" className="block text-xs font-semibold text-slate-700 mb-1.5">
              PAN Number
            </label>
            <input
              id="cs-pan"
              type="text"
              value={rawSettings.pan_number}
              onChange={(e) =>
                setRawSettings((p) => ({ ...p, pan_number: e.target.value.toUpperCase() }))
              }
              className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="cs-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Company Address
            </label>
            <textarea
              id="cs-address"
              rows={2}
              value={rawSettings.address}
              onChange={(e) => setRawSettings((p) => ({ ...p, address: e.target.value }))}
              className="w-full p-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </section>

      {/* Bank Details */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Bank Account Details (printed on bills)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="bk-acc-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Account Holder Name
            </label>
            <input
              id="bk-acc-name"
              type="text"
              value={rawSettings.bank_account_name}
              onChange={(e) => setRawSettings((p) => ({ ...p, bank_account_name: e.target.value }))}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="bk-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Bank Name
            </label>
            <input
              id="bk-name"
              type="text"
              value={rawSettings.bank_name}
              onChange={(e) => setRawSettings((p) => ({ ...p, bank_name: e.target.value }))}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="bk-acc-no" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Account Number
            </label>
            <input
              id="bk-acc-no"
              type="text"
              value={rawSettings.bank_account_number}
              onChange={(e) =>
                setRawSettings((p) => ({ ...p, bank_account_number: e.target.value }))
              }
              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label htmlFor="bk-ifsc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              IFSC Code
            </label>
            <input
              id="bk-ifsc"
              type="text"
              value={rawSettings.bank_ifsc}
              onChange={(e) =>
                setRawSettings((p) => ({ ...p, bank_ifsc: e.target.value.toUpperCase() }))
              }
              className="w-full h-10 px-3 text-sm font-mono uppercase border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="bk-branch" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Branch Name
            </label>
            <input
              id="bk-branch"
              type="text"
              value={rawSettings.bank_branch}
              onChange={(e) => setRawSettings((p) => ({ ...p, bank_branch: e.target.value }))}
              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </section>

      {/* Terms & Conditions */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-900">Document Terms &amp; Conditions</h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lr-terms" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Lorry Receipt Terms
            </label>
            <textarea
              id="lr-terms"
              rows={4}
              value={rawSettings.lr_terms}
              onChange={(e) => setRawSettings((p) => ({ ...p, lr_terms: e.target.value }))}
              className="w-full p-3 text-xs border border-slate-300 rounded-lg leading-relaxed"
            />
          </div>
          <div>
            <label htmlFor="bill-terms" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Bill / Tax Invoice Terms
            </label>
            <textarea
              id="bill-terms"
              rows={4}
              value={rawSettings.bill_terms}
              onChange={(e) => setRawSettings((p) => ({ ...p, bill_terms: e.target.value }))}
              className="w-full p-3 text-xs border border-slate-300 rounded-lg leading-relaxed"
            />
          </div>
        </div>
      </section>
    </form>
  );
}
