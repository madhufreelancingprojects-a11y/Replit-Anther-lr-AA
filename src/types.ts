export type NavTab = 'home' | 'generate-lr' | 'all-lrs' | 'generate-bills' | 'settings';

export type PaymentType = 'To Pay' | 'Paid' | 'TBB';
export type RiskType = 'Owner Risk' | 'Carrier Risk';
export type WeightUnit = 'KG' | 'MT' | 'TON' | 'NOS';
export type RecordStatus = 'Active' | 'Cancelled';
export type GstType = 'CGST_SGST' | 'IGST' | 'NONE';

export interface CompanySettings {
  id?: string | number;
  user_id?: string;
  company_name: string;
  tagline: string;
  logo_url: string;
  address: string;
  phone: string;
  email: string;
  gst_number: string;
  pan_number: string;
  bank_name: string;
  bank_account_name: string;
  bank_account_number: string;
  bank_ifsc: string;
  bank_branch: string;
  signature_url: string;
  stamp_url: string;
  jurisdiction: string;
  lr_terms: string;
  bill_terms: string;
  created_at?: string;
  updated_at?: string;
}

export interface LorryReceipt {
  id: string;
  user_id?: string;
  lr_number: string;
  lr_date: string;
  consignor_name: string;
  consignor_address: string;
  consignor_gst: string;
  consignee_name: string;
  consignee_address: string;
  consignee_gst: string;
  from_location: string;
  to_location: string;
  vehicle_number: string;
  vehicle_type: string;
  driver_name: string;
  driver_mobile: string;
  invoice_number: string;
  invoice_date: string | null;
  invoice_value: number;
  eway_bill_number: string;
  num_packages: number;
  packing_method: string;
  description_of_goods: string;
  hsn_code: string;
  actual_weight: number;
  charged_weight: number;
  weight_unit: WeightUnit;
  freight_amount: number;
  loading_charges: number;
  unloading_charges: number;
  other_charges: number;
  total_amount: number;
  payment_type: PaymentType;
  risk_type: RiskType;
  remarks: string;
  status: RecordStatus;
  cancelled_at: string | null;
  cancel_reason: string;
  created_at: string;
  updated_at: string;
}

export interface LRFormValues {
  lr_date: string;
  consignor_name: string;
  consignor_address: string;
  consignor_gst: string;
  consignee_name: string;
  consignee_address: string;
  consignee_gst: string;
  from_location: string;
  to_location: string;
  vehicle_number: string;
  vehicle_type: string;
  driver_name: string;
  driver_mobile: string;
  invoice_number: string;
  invoice_date: string;
  invoice_value: string;
  eway_bill_number: string;
  num_packages: string;
  packing_method: string;
  description_of_goods: string;
  hsn_code: string;
  actual_weight: string;
  charged_weight: string;
  weight_unit: WeightUnit;
  freight_amount: string;
  loading_charges: string;
  unloading_charges: string;
  other_charges: string;
  payment_type: PaymentType;
  risk_type: RiskType;
  remarks: string;
}

export interface BillItem {
  id?: string;
  bill_id?: string;
  lr_id: string | null;
  lr_number: string;
  lr_date: string | null;
  from_location: string;
  to_location: string;
  vehicle_number: string;
  description: string;
  num_packages: number;
  weight: number;
  freight_charges: number;
  loading_charges: number;
  unloading_charges: number;
  other_charges: number;
  line_total: number;
  sort_order?: number;
}

export interface Bill {
  id: string;
  user_id?: string;
  bill_number: string;
  bill_date: string;
  customer_name: string;
  customer_address: string;
  customer_gst: string;
  primary_lr_number: string;
  from_location: string;
  to_location: string;
  vehicle_number: string;
  description: string;
  freight_charges: number;
  loading_charges: number;
  unloading_charges: number;
  other_charges: number;
  subtotal: number;
  is_gst_bill: boolean;
  gst_type: GstType;
  gst_percentage: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  grand_total: number;
  amount_in_words: string;
  payment_terms: string;
  remarks: string;
  status: RecordStatus;
  cancelled_at: string | null;
  cancel_reason: string;
  created_at: string;
  updated_at: string;
  items?: BillItem[];
}

export interface BillFormItem {
  localId: string;
  lr_id: string | null;
  lr_number: string;
  lr_date: string;
  from_location: string;
  to_location: string;
  vehicle_number: string;
  description: string;
  num_packages: string;
  weight: string;
  freight_charges: string;
  loading_charges: string;
  unloading_charges: string;
  other_charges: string;
}

export interface BillFormValues {
  bill_date: string;
  customer_name: string;
  customer_address: string;
  customer_gst: string;
  from_location: string;
  to_location: string;
  vehicle_number: string;
  description: string;
  freight_charges: string;
  loading_charges: string;
  unloading_charges: string;
  other_charges: string;
  is_gst_bill: boolean;
  gst_type: GstType;
  gst_percentage: string;
  payment_terms: string;
  remarks: string;
  items: BillFormItem[];
}

export interface DashboardMetrics {
  totalLrs: number;
  activeLrs: number;
  totalBills: number;
  latestLrNumber: string;
  recentLrs: LorryReceipt[];
  recentBills: Bill[];
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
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
  lr_terms:
    "1. Goods are booked strictly at Owner's Risk unless otherwise specified.\n2. Consignment will be delivered against surrender of the original Consignee Copy.\n3. The transport company is not responsible for leakage, breakage, or perishable deterioration.\n4. Subject to local jurisdiction only.",
  bill_terms:
    '1. Payment is due within the agreed credit period from the bill date.\n2. Please make cheques/NEFT/RTGS payable to the company bank account listed above.\n3. Interest may apply on overdue invoices as per mutual agreement.\n4. Subject to local jurisdiction only.',
};
