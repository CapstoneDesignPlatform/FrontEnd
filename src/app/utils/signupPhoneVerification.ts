export interface SignupVerification {
  phone: string;
  phoneToken: string;
  expiresAt: number;
}
export function validSignupVerification(value: SignupVerification | null, phone: string, now: number): boolean {
  return !!value && !!value.phoneToken && value.phone === phone && value.expiresAt - 5000 > now;
}
