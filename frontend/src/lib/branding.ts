export const BJ_LOGO_URL = '/assets/aistudio/Screenshot_2026-12-12_155021_0db657b3.png';

export const DEFAULT_COMPANY_INFO = {
  name: 'Bansi Jewellers',
  legal_name: 'Bansi Jewellers',
  address: 'Old Chandi Bazar, Jamnagar 3610001',
  phone: '+91 97120 50447, +91 98252 43727',
  email: 'bansijewellers4@gmail.com',
  gstin: '24ARPG6854G1ZD',
  hm_license_no: '799027908',
  branch_name: 'Jamnagar Showroom',
  logo_url: BJ_LOGO_URL,
} as const;

export function resolveCompanyLogoUrl(company?: Record<string, any> | null): string {
  const raw = String(company?.logo_url || company?.logo_path || company?.logoDataUrl || '').trim();
  return raw || BJ_LOGO_URL;
}
