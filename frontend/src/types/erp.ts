export interface AuthUser {
  id: number;
  accountType: 'staff' | 'customer';
  username: string;
  fullName: string;
  email: string | null;
  branchId: number;
  roleCode: string;
  roleName: string;
  permissions: string[];
}

export interface MastersData {
  company: {
    id: number;
    name: string;
    legal_name: string;
    gstin: string;
    pan: string;
    hm_license_no?: string;
    phone: string;
    email: string;
    address: string;
    logo_url?: string;
  };
  branches: Array<{ id: number; code: string; name: string; city: string; state: string; phone: string; is_main: number; is_active: number }>;
  warehouses: Array<{ id: number; branch_id: number; code: string; name: string; location_type: string; branch_name: string }>;
  metals: Array<{ id: number; code: string; name: string; unit: string }>;
  purities: Array<{ id: number; metal_id: number; code: string; name: string; fineness: number; metal_name: string; metal_code: string }>;
  categories: Array<{ id: number; code: string; name: string; hsn_code: string; default_making_type: string; default_making_value: number; is_active: number }>;
  subcategories: Array<{ id: number; category_id: number; code: string; name: string; category_name: string }>;
  stones: Array<{ id: number; code: string; name: string; shape: string; color: string; grade: string; unit: string; default_rate: number; is_active: number }>;
  taxes: Array<{ id: number; name: string; tax_type: string; hsn_code: string; cgst_rate: number; sgst_rate: number; igst_rate: number; cess_rate?: number; effective_from: string; is_active: number }>;
  paymentModes: Array<{ id: number; code: string; name: string; account_code: string }>;
  expenseCategories: Array<{ id: number; code: string; name: string; account_code: string }>;
  calculationConfigs: Array<{ id: number; name: string; method_code: string; description: string; making_rate_per_gm: number; making_percent: number; wastage_percent: number; hallmark_charge: number; is_default: number }>;
  roles: Array<{ id: number; code: string; name: string; description: string; permissions_json: string }>;
  users: Array<{ id: number; username: string; email: string; full_name: string; phone: string; branch_id: number; role_id: number; branch_name: string; role_name: string; role_code: string; is_active: number }>;
  brands?: Array<{ id: number; code: string; name: string; origin_city: string; description: string; is_active: number }>;
  designs?: Array<{ id: number; code: string; name: string; category_id: number; category_name?: string; collection_name: string; artisan_style: string; is_active: number }>;
  units?: Array<{ id: number; code: string; name: string; symbol: string; description: string; conversion_factor: number; is_active: number }>;
  hsnMaster?: Array<{ id: number; hsn_code: string; description: string; default_cgst_rate: number; default_sgst_rate: number; default_igst_rate: number; is_active: number }>;
  warehouseLocations?: Array<{ id: number; warehouse_id: number; warehouse_name: string; code: string; name: string; rack_no: string; tray_no: string; security_zone: string; is_active: number }>;
  numberingSequences?: Array<{ id: number; module_code: string; prefix: string; next_number: number; padding: number; financial_year: string }>;
  hallmarkCentres?: Array<{ id: number; code: string; name: string; recognition_no: string; city: string; is_active: number }>;
  settings?: Record<string, string>;
  dropdownOptions?: DropdownOptionRecord[];
}

export interface DropdownOptionRecord {
  id: number;
  group_key: string;
  code: string;
  label: string;
  meta_json?: string;
  meta?: Record<string, unknown>;
  display_order: number;
  is_active: number;
  is_system: number;
}

export interface LabelFieldConfig {
  key: 'barcode' | 'name' | 'purity' | 'huid' | 'shop_name' | 'gross_weight' | 'net_weight' | 'charge' | 'type' | 'size';
  label: string;
  enabled: boolean;
  displayOrder: number;
  customValue?: string;
}

export interface OrnamentLabelSettings {
  settingKey: string;
  selectedSize: '81x12mm' | '50x12mm' | '18x12mm' | '16x15mm' | 'custom' | '50x25mm' | '58x40mm' | '75x15mm' | '80mm' | 'a4';
  customWidthMm: number;
  customHeightMm: number;
  stripLengthMm: number;
  stripWidthMm: number;
  cornerRadiusMm?: number;
  printMarginMm?: number;
  printDensity?: number;
  showroomName: string;
  fieldsConfig: LabelFieldConfig[];
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface OrnamentRecord {
  id: number;
  ornament_code: string;
  barcode: string;
  sku: string;
  qr_token?: string | null;
  name: string;
  category_id: number;
  category_name: string;
  hsn_code: string;
  design_number: string;
  collection_name: string;
  gender: string;
  occasion: string;
  description: string;
  metal_id: number;
  metal_name: string;
  purity_id: number;
  purity_code: string;
  purity_name: string;
  fineness: number;
  gross_weight: number;
  stone_weight: number;
  other_weight: number;
  net_weight: number;
  quantity?: number;
  metal_rate?: number;
  metal_amount?: number;
  wastage_percent: number;
  fine_weight: number;
  huid: string | null;
  bis_center: string | null;
  hallmark_status: string;
  hallmark_date: string | null;
  purchase_cost: number;
  making_per_gm?: number;
  making_cost: number;
  stone_cost: number;
  hallmark_charge?: number;
  other_cost: number;
  item_discount?: number;
  remarks?: string | null;
  total_cost: number;
  selling_price: number;
  size?: string | null;
  ornament_type?: string | null;
  branch_id: number;
  branch_name: string;
  warehouse_id?: number | null;
  stock_location: string;
  status: string;
  is_archived?: number;
  archived_at?: string | null;
  archived_by?: string | null;
  is_hallmarked: number;
  certificate_no: string | null;
  barcode_printed_count?: number;
  last_printed_at?: string | null;
  primary_image: string | null;
  current_metal_rate?: number;
  created_at: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  title: string;
  description?: string;
}
