import { apiClient } from './apiClient';
import { positiveId, record } from './paymentModel';

export interface SettlementAccount {
  id: number; account_revision: number; masked_number: string;
  bank: string; holder: string; contact_name: string; contact_email: string; contact_phone: string;
  state: 'UNVERIFIED' | 'VERIFIED' | 'UNKNOWN' | 'REJECTED'; kyc_verified: boolean;
  created_at: string | null;
}
export interface AccountSettings {
  registration_enabled: boolean; change_allowed: boolean; payout_provider_available: boolean;
  banks: { code: string; name: string }[];
}
export interface AccountDraft {
  bank: string; number: string; holder: string;
  contactName: string; contactEmail: string; contactPhone: string;
}
export const emptyAccountDraft = (): AccountDraft => ({ bank: '', number: '', holder: '', contactName: '', contactEmail: '', contactPhone: '' });

export function mapSettlementAccount(v: unknown): SettlementAccount {
  if (!record(v) || !positiveId(v.id) || !positiveId(v.account_revision)
    || typeof v.masked_number !== 'string' || !/^\*{4}\d{4}$/.test(v.masked_number)
    || !['bank', 'holder', 'contact_name', 'contact_email', 'contact_phone'].every(key => typeof v[key] === 'string' && !!v[key].trim())
    || !['UNVERIFIED', 'VERIFIED', 'UNKNOWN', 'REJECTED'].includes(String(v.state)) || typeof v.kyc_verified !== 'boolean'
    || (v.created_at !== null && typeof v.created_at !== 'string') || 'number' in v || 'encrypted_details' in v) {
    throw new Error('정산 계좌 정보를 확인할 수 없습니다. 다시 조회해 주세요.');
  }
  return v as unknown as SettlementAccount;
}
export function mapAccountSettings(v: unknown): AccountSettings {
  if (!record(v) || !['registration_enabled', 'change_allowed', 'payout_provider_available'].every(k => typeof v[k] === 'boolean')
    || !Array.isArray(v.banks) || !v.banks.length || !v.banks.every(b => record(b) && typeof b.code === 'string' && /^[A-Z0-9_]{2,40}$/.test(b.code) && typeof b.name === 'string' && !!b.name.trim())
    || new Set(v.banks.map(b => b.code)).size !== v.banks.length) throw new Error('계좌 등록 정보를 불러오지 못했습니다.');
  return v as unknown as AccountSettings;
}
export function accountRequest(draft: AccountDraft, revision: number, banks: AccountSettings['banks']) {
  const value = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) as unknown as AccountDraft;
  value.number = value.number.replace(/[ -]/g, '');
  if (!banks.some(bank => bank.code === value.bank)) throw new Error('정산받을 은행을 선택해 주세요.');
  if (!/^[0-9]{6,30}$/.test(value.number)) throw new Error('계좌번호를 숫자 6~30자리로 입력해 주세요.');
  if (!value.holder || value.holder.length > 100) throw new Error('예금주명을 확인해 주세요.');
  if (!value.contactName || value.contactName.length > 100) throw new Error('정산 담당자명을 확인해 주세요.');
  if (value.contactEmail.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.contactEmail)) throw new Error('정산 안내를 받을 이메일을 확인해 주세요.');
  if (!/^[0-9+ -]{8,30}$/.test(value.contactPhone)) throw new Error('정산 담당자의 연락처를 확인해 주세요.');
  if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('최신 계좌 정보를 다시 조회해 주세요.');
  return { ...value, expected_revision: revision };
}
async function timed<T>(request: (signal: AbortSignal) => Promise<T>) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try { return await request(controller.signal); }
  finally { clearTimeout(timer); }
}
export async function getAccountSettings() {
  return mapAccountSettings(await timed(signal => apiClient.get<unknown>('/expert/me/settlement-account-settings', { signal })));
}
export async function getSettlementAccounts() {
  const value = await timed(signal => apiClient.get<unknown>('/expert/me/settlement-accounts', { signal }));
  if (!Array.isArray(value)) throw new Error('정산 계좌 목록을 확인할 수 없습니다.');
  return value.map(mapSettlementAccount).sort((a, b) => b.account_revision - a.account_revision);
}
export async function saveSettlementAccount(body: ReturnType<typeof accountRequest>) {
  return mapSettlementAccount(await timed(signal => apiClient.post<unknown>('/expert/me/settlement-accounts', { signal, body })));
}
export async function getSettlementContact(): Promise<Pick<AccountDraft, 'contactName' | 'contactEmail' | 'contactPhone'>> {
  const user = await timed(signal => apiClient.get<unknown>('/users/myInfo', { signal }));
  return { contactName: record(user) && typeof user.name === 'string' ? user.name : '',
    contactEmail: record(user) && typeof user.email === 'string' ? user.email : '',
    contactPhone: record(user) && typeof user.phone === 'string' ? user.phone : '' };
}
