function isCalendarDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function validateBusinessRegistrationNumber(value: string) {
  if (!value.trim()) return "사업자등록번호를 입력해 주세요.";
  if (!/^\d{10}$/.test(value.replace(/\D/g, ""))) return "사업자등록번호 숫자 10자리를 확인해 주세요.";
  return "";
}

export function validateCertificateIssueDate(issueDate: string, today = new Date().toISOString().slice(0, 10)) {
  if (!issueDate) return "발급일을 입력해 주세요.";
  if (!isCalendarDate(issueDate) || issueDate > today) return "올바른 발급일을 입력해 주세요. 미래 날짜는 선택할 수 없습니다.";
  return "";
}

export function validateCertificateExpiryDate(issueDate: string, expiryDate: string) {
  if (!expiryDate) return "유효기간을 입력해 주세요.";
  if (!isCalendarDate(expiryDate)) return "올바른 유효기간을 입력해 주세요.";
  if (issueDate && expiryDate < issueDate) return "유효기간은 발급일 이후로 입력해 주세요.";
  return "";
}

export function validateBusinessOpeningDate(value: string, today = new Date().toISOString().slice(0, 10)) {
  if (!value) return "사업 개시일을 입력해 주세요.";
  if (!isCalendarDate(value) || value > today) return "올바른 사업 개시일을 입력해 주세요. 미래 날짜는 선택할 수 없습니다.";
  return "";
}
