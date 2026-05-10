export function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

export function formatPhone(phone: string) {

  const normalized = normalizePhone(phone);

  if (normalized.length === 11) {

    return normalized.replace(
      /^(\d{2})(\d{5})(\d{4})$/,
      "($1) $2-$3"
    );

  }

  if (normalized.length === 10) {

    return normalized.replace(
      /^(\d{2})(\d{4})(\d{4})$/,
      "($1) $2-$3"
    );

  }

  return phone;
}