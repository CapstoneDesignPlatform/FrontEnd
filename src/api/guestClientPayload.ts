import type { GuestClientInfo } from "./guestLookup";

export function buildGuestClientInfoRequest(value: GuestClientInfo, verifiedContact: string) {
  const { addressDetail, ...fields } = value;
  return {
    ...fields,
    contact: verifiedContact,
    address: [value.address, addressDetail].filter(Boolean).join(" ").trim(),
  };
}
