import { requireSupabase } from './supabase';
import { amountInWordsINR } from './amountInWords';
import { safeNumber } from './format';
import {
  DEFAULT_COMPANY_SETTINGS,
  type Bill,
  type BillFormValues,
  type BillItem,
  type CompanySettings,
  type DashboardMetrics,
  type LRFormValues,
  type LorryReceipt,
} from '../types';

const ASSETS_BUCKET = 'company-assets';
const ALLOWED_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB

export function isStoragePath(value: string | null | undefined): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return (
    trimmed.length > 0 &&
    !trimmed.startsWith('http://') &&
    !trimmed.startsWith('https://') &&
    !trimmed.startsWith('data:') &&
    !trimmed.startsWith('blob:')
  );
}

export async function resolveAssetUrl(pathOrUrl: string | null | undefined): Promise<string> {
  if (!pathOrUrl) return '';
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return '';
  if (!isStoragePath(trimmed)) return trimmed;

  const sb = requireSupabase();
  const { data } = sb.storage.from(ASSETS_BUCKET).getPublicUrl(trimmed);
  return data?.publicUrl ?? '';
}

export async function resolveCompanySettingsAssets(
  settings: CompanySettings
): Promise<CompanySettings> {
  const [logoUrl, sigUrl, stampUrl] = await Promise.all([
    resolveAssetUrl(settings.logo_url),
    resolveAssetUrl(settings.signature_url),
    resolveAssetUrl(settings.stamp_url),
  ]);
  return {
    ...settings,
    logo_url: logoUrl,
    signature_url: sigUrl,
    stamp_url: stampUrl,
  };
}

export async function uploadCompanyAsset(
  file: File,
  kind: 'logo' | 'signature' | 'stamp'
): Promise<{ storagePath: string; signedUrl: string }> {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image file.');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error('Image file must be 2 MB or smaller.');
  }

  const sb = requireSupabase();
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const storagePath = `company/${kind}-${Date.now()}.${ext}`;

  const { error: uploadError } = await sb.storage
    .from(ASSETS_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Failed to upload ${kind}: ${uploadError.message}`);
  }

  const publicUrl = await resolveAssetUrl(storagePath);
  return { storagePath, signedUrl: publicUrl };
}

// -----------------------------------------------------------------------------
// Company Settings (single row id = 1)
// -----------------------------------------------------------------------------
export async function fetchCompanySettingsRaw(): Promise<CompanySettings> {
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('company_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) throw error;
  if (!data) {
    return { ...DEFAULT_COMPANY_SETTINGS };
  }
  return {
    ...DEFAULT_COMPANY_SETTINGS,
    ...data,
  } as CompanySettings;
}

export async function saveCompanySettings(settings: CompanySettings): Promise<CompanySettings> {
  const sb = requireSupabase();

  const payload = {
    id: 1,
    company_name: settings.company_name.trim() || 'Ammaiyappa Transport',
    tagline: settings.tagline.trim(),
    logo_url: settings.logo_url.trim(),
    address: settings.address.trim(),
    phone: settings.phone.trim(),
    email: settings.email.trim(),
    gst_number: settings.gst_number.trim().toUpperCase(),
    pan_number: settings.pan_number.trim().toUpperCase(),
    bank_name: settings.bank_name.trim(),
    bank_account_name: settings.bank_account_name.trim(),
    bank_account_number: settings.bank_account_number.trim(),
    bank_ifsc: settings.bank_ifsc.trim().toUpperCase(),
    bank_branch: settings.bank_branch.trim(),
    signature_url: settings.signature_url.trim(),
    stamp_url: settings.stamp_url.trim(),
    jurisdiction: settings.jurisdiction.trim(),
    lr_terms: settings.lr_terms,
    bill_terms: settings.bill_terms,
  };

  const { data, error } = await sb
    .from('company_settings')
    .upsert(payload, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) throw error;
  return { ...DEFAULT_COMPANY_SETTINGS, ...data } as CompanySettings;
}

// -----------------------------------------------------------------------------
// Dashboard Metrics (strictly from live Supabase records)
// -----------------------------------------------------------------------------
export async function fetchDashboardMetrics(): Promise<DashboardMetrics> {
  const sb = requireSupabase();

  const [
    totalLrRes,
    activeLrRes,
    totalBillsRes,
    recentLrsRes,
    recentBillsRes,
  ] = await Promise.all([
    sb.from('lrs').select('id', { count: 'exact', head: true }),
    sb.from('lrs').select('id', { count: 'exact', head: true }).eq('status', 'Active'),
    sb.from('bills').select('id', { count: 'exact', head: true }),
    sb.from('lrs').select('*').order('created_at', { ascending: false }).limit(5),
    sb
      .from('bills')
      .select('*, items:bill_items(*)')
      .order('created_at', { ascending: false })
      .limit(5),
  ]);

  if (totalLrRes.error) throw totalLrRes.error;
  if (activeLrRes.error) throw activeLrRes.error;
  if (totalBillsRes.error) throw totalBillsRes.error;
  if (recentLrsRes.error) throw recentLrsRes.error;
  if (recentBillsRes.error) throw recentBillsRes.error;

  const recentLrs = (recentLrsRes.data ?? []) as LorryReceipt[];
  const recentBills = (recentBillsRes.data ?? []) as Bill[];

  return {
    totalLrs: totalLrRes.count ?? 0,
    activeLrs: activeLrRes.count ?? 0,
    totalBills: totalBillsRes.count ?? 0,
    latestLrNumber: recentLrs.length > 0 ? recentLrs[0].lr_number : 'None yet',
    recentLrs,
    recentBills,
  };
}

// -----------------------------------------------------------------------------
// Lorry Receipts (LRs)
// -----------------------------------------------------------------------------
export async function peekNextLRNumber(): Promise<string> {
  const sb = requireSupabase();
  const { data, error } = await sb.rpc('peek_next_lr_number');
  if (error) throw error;
  return String(data);
}

export interface LRQueryFilters {
  search?: string;
  customer?: string;
  dateFrom?: string;
  dateTo?: string;
  status?: 'All' | 'Active' | 'Cancelled';
}

export async function fetchLRs(filters?: LRQueryFilters): Promise<LorryReceipt[]> {
  const sb = requireSupabase();

  let query = sb.from('lrs').select('*').order('created_at', { ascending: false });

  if (filters?.status && filters.status !== 'All') {
    query = query.eq('status', filters.status);
  }
  if (filters?.dateFrom) {
    query = query.gte('lr_date', filters.dateFrom);
  }
  if (filters?.dateTo) {
    query = query.lte('lr_date', filters.dateTo);
  }

  const search = filters?.search?.trim();
  if (search) {
    const clean = search.replace(/[,()%*]/g, ' ').trim();
    if (clean) {
      query = query.or(
        `lr_number.ilike.%${clean}%,consignor_name.ilike.%${clean}%,consignee_name.ilike.%${clean}%,vehicle_number.ilike.%${clean}%,from_location.ilike.%${clean}%,to_location.ilike.%${clean}%`
      );
    }
  }

  const customer = filters?.customer?.trim();
  if (customer) {
    const cleanCust = customer.replace(/[,()%*]/g, ' ').trim();
    if (cleanCust) {
      query = query.or(
        `consignor_name.ilike.%${cleanCust}%,consignee_name.ilike.%${cleanCust}%`
      );
    }
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as LorryReceipt[];
}

export async function createLRAtomic(values: LRFormValues): Promise<LorryReceipt> {
  const sb = requireSupabase();

  const payload = {
    lr_date: values.lr_date,
    consignor_name: values.consignor_name.trim(),
    consignor_address: values.consignor_address.trim(),
    consignor_gst: values.consignor_gst.trim().toUpperCase(),
    consignee_name: values.consignee_name.trim(),
    consignee_address: values.consignee_address.trim(),
    consignee_gst: values.consignee_gst.trim().toUpperCase(),
    from_location: values.from_location.trim(),
    to_location: values.to_location.trim(),
    vehicle_number: values.vehicle_number.trim().toUpperCase(),
    vehicle_type: values.vehicle_type.trim(),
    driver_name: values.driver_name.trim(),
    driver_mobile: values.driver_mobile.trim(),
    invoice_number: values.invoice_number.trim(),
    invoice_date: values.invoice_date || null,
    invoice_value: safeNumber(values.invoice_value),
    eway_bill_number: values.eway_bill_number.trim(),
    num_packages: Math.floor(safeNumber(values.num_packages)),
    packing_method: values.packing_method.trim(),
    description_of_goods: values.description_of_goods.trim(),
    hsn_code: values.hsn_code.trim(),
    actual_weight: safeNumber(values.actual_weight),
    charged_weight: safeNumber(values.charged_weight),
    weight_unit: values.weight_unit,
    freight_amount: safeNumber(values.freight_amount),
    loading_charges: safeNumber(values.loading_charges),
    unloading_charges: safeNumber(values.unloading_charges),
    other_charges: safeNumber(values.other_charges),
    payment_type: values.payment_type,
    risk_type: values.risk_type,
    remarks: values.remarks.trim(),
  };

  const { data, error } = await sb.rpc('create_lr_atomic', { p_data: payload });
  if (error) throw error;
  return data as LorryReceipt;
}

export async function updateLRExisting(id: string, values: LRFormValues): Promise<LorryReceipt> {
  const sb = requireSupabase();

  const freight = safeNumber(values.freight_amount);
  const loading = safeNumber(values.loading_charges);
  const unloading = safeNumber(values.unloading_charges);
  const other = safeNumber(values.other_charges);

  // lr_number is intentionally omitted — enforced immutable in both UI and PostgreSQL trigger
  const updatePayload = {
    lr_date: values.lr_date,
    consignor_name: values.consignor_name.trim(),
    consignor_address: values.consignor_address.trim(),
    consignor_gst: values.consignor_gst.trim().toUpperCase(),
    consignee_name: values.consignee_name.trim(),
    consignee_address: values.consignee_address.trim(),
    consignee_gst: values.consignee_gst.trim().toUpperCase(),
    from_location: values.from_location.trim(),
    to_location: values.to_location.trim(),
    vehicle_number: values.vehicle_number.trim().toUpperCase(),
    vehicle_type: values.vehicle_type.trim(),
    driver_name: values.driver_name.trim(),
    driver_mobile: values.driver_mobile.trim(),
    invoice_number: values.invoice_number.trim(),
    invoice_date: values.invoice_date || null,
    invoice_value: safeNumber(values.invoice_value),
    eway_bill_number: values.eway_bill_number.trim(),
    num_packages: Math.floor(safeNumber(values.num_packages)),
    packing_method: values.packing_method.trim(),
    description_of_goods: values.description_of_goods.trim(),
    hsn_code: values.hsn_code.trim(),
    actual_weight: safeNumber(values.actual_weight),
    charged_weight: safeNumber(values.charged_weight),
    weight_unit: values.weight_unit,
    freight_amount: freight,
    loading_charges: loading,
    unloading_charges: unloading,
    other_charges: other,
    total_amount: Math.round((freight + loading + unloading + other) * 100) / 100,
    payment_type: values.payment_type,
    risk_type: values.risk_type,
    remarks: values.remarks.trim(),
  };

  const { data, error } = await sb
    .from('lrs')
    .update(updatePayload)
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data as LorryReceipt;
}

export async function cancelLRSoft(id: string, reason: string): Promise<LorryReceipt> {
  const sb = requireSupabase();

  const { data, error } = await sb
    .from('lrs')
    .update({
      status: 'Cancelled',
      cancelled_at: new Date().toISOString(),
      cancel_reason: reason.trim() || 'Cancelled by owner',
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error) throw error;
  return data as LorryReceipt;
}

// -----------------------------------------------------------------------------
// Bills
// -----------------------------------------------------------------------------
export async function peekNextBillNumber(): Promise<string> {
  const sb = requireSupabase();
  const { data, error } = await sb.rpc('peek_next_bill_number');
  if (error) throw error;
  return String(data);
}

export async function fetchBills(search?: string): Promise<Bill[]> {
  const sb = requireSupabase();

  let query = sb
    .from('bills')
    .select('*, items:bill_items(*)')
    .order('created_at', { ascending: false });

  const trimmed = search?.trim();
  if (trimmed) {
    const clean = trimmed.replace(/[,()%*]/g, ' ').trim();
    if (clean) {
      query = query.or(
        `bill_number.ilike.%${clean}%,customer_name.ilike.%${clean}%,primary_lr_number.ilike.%${clean}%,vehicle_number.ilike.%${clean}%`
      );
    }
  }

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as Bill[]).map((b) => ({
    ...b,
    items: (b.items ?? []).sort((a, c) => (a.sort_order ?? 0) - (c.sort_order ?? 0)),
  }));
}

function buildBillPayload(values: BillFormValues): {
  billPayload: Record<string, unknown>;
  itemsPayload: BillItem[];
} {
  const itemsPayload: BillItem[] = values.items.map((item, idx) => {
    const freight = safeNumber(item.freight_charges);
    const loading = safeNumber(item.loading_charges);
    const unloading = safeNumber(item.unloading_charges);
    const other = safeNumber(item.other_charges);
    return {
      lr_id: item.lr_id || null,
      lr_number: item.lr_number.trim(),
      lr_date: item.lr_date || null,
      from_location: item.from_location.trim(),
      to_location: item.to_location.trim(),
      vehicle_number: item.vehicle_number.trim().toUpperCase(),
      description: item.description.trim(),
      num_packages: Math.floor(safeNumber(item.num_packages)),
      weight: safeNumber(item.weight),
      freight_charges: freight,
      loading_charges: loading,
      unloading_charges: unloading,
      other_charges: other,
      line_total: Math.round((freight + loading + unloading + other) * 100) / 100,
      sort_order: idx,
    };
  });

  const freight = safeNumber(values.freight_charges);
  const loading = safeNumber(values.loading_charges);
  const unloading = safeNumber(values.unloading_charges);
  const other = safeNumber(values.other_charges);
  const subtotal = Math.round((freight + loading + unloading + other) * 100) / 100;

  const isGst = values.is_gst_bill;
  const gstPct = isGst ? Math.min(Math.max(safeNumber(values.gst_percentage), 0), 100) : 0;
  const gstType = isGst ? (values.gst_type === 'NONE' ? 'CGST_SGST' : values.gst_type) : 'NONE';
  const cgst = gstType === 'CGST_SGST' ? Math.round(((subtotal * (gstPct / 2)) / 100) * 100) / 100 : 0;
  const sgst = gstType === 'CGST_SGST' ? Math.round(((subtotal * (gstPct / 2)) / 100) * 100) / 100 : 0;
  const igst = gstType === 'IGST' ? Math.round(((subtotal * gstPct) / 100) * 100) / 100 : 0;
  const grandTotal = Math.round((subtotal + cgst + sgst + igst) * 100) / 100;

  const primaryLrNumber = itemsPayload
    .map((i) => i.lr_number)
    .filter(Boolean)
    .join(', ');

  return {
    billPayload: {
      bill_date: values.bill_date,
      customer_name: values.customer_name.trim(),
      customer_address: values.customer_address.trim(),
      customer_gst: values.customer_gst.trim().toUpperCase(),
      primary_lr_number: primaryLrNumber,
      from_location: values.from_location.trim(),
      to_location: values.to_location.trim(),
      vehicle_number: values.vehicle_number.trim().toUpperCase(),
      description: values.description.trim(),
      freight_charges: freight,
      loading_charges: loading,
      unloading_charges: unloading,
      other_charges: other,
      subtotal,
      is_gst_bill: isGst,
      gst_type: gstType,
      gst_percentage: gstPct,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: igst,
      grand_total: grandTotal,
      amount_in_words: amountInWordsINR(grandTotal),
      payment_terms: values.payment_terms.trim(),
      remarks: values.remarks.trim(),
    },
    itemsPayload,
  };
}

export async function createBillAtomic(values: BillFormValues): Promise<Bill> {
  const sb = requireSupabase();
  const { billPayload, itemsPayload } = buildBillPayload(values);
  const { data, error } = await sb.rpc('create_bill_atomic', {
    p_bill: billPayload,
    p_items: itemsPayload,
  });
  if (error) throw error;
  return data as Bill;
}

export async function updateBillAtomic(id: string, values: BillFormValues): Promise<Bill> {
  const sb = requireSupabase();
  const { billPayload, itemsPayload } = buildBillPayload(values);
  const { data, error } = await sb.rpc('update_bill_atomic', {
    p_bill_id: id,
    p_bill: billPayload,
    p_items: itemsPayload,
  });
  if (error) throw error;
  return data as Bill;
}

export async function cancelBillSoft(id: string, reason: string): Promise<Bill> {
  const sb = requireSupabase();

  const { data, error } = await sb
    .from('bills')
    .update({
      status: 'Cancelled',
      cancelled_at: new Date().toISOString(),
      cancel_reason: reason.trim() || 'Cancelled by owner',
    })
    .eq('id', id)
    .select('*, items:bill_items(*)')
    .single();

  if (error) throw error;
  return data as Bill;
}
