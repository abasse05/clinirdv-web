/**
 * Numéros ivoiriens : 10 chiffres depuis 2021, précédés de l'indicatif +225.
 * Préfixes : 01, 05, 07 (mobiles) et 21, 25, 27 (fixes).
 */
const PREFIXES = ["01", "05", "07", "21", "25", "27"];

/**
 * Ne garde que les chiffres et retire l'indicatif 225 s'il est suivi d'au moins 10 chiffres.
 * Ne tronque jamais : un numéro trop long reste trop long, et `phoneError()` le refuse.
 */
export function digitsOnly(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.startsWith("225") && digits.length >= 13 ? digits.slice(3) : digits;
}

/** "0708123456" → "07 08 12 34 56" (affichage par paires). */
export function formatLocal(value: string): string {
  return digitsOnly(value).replace(/(\d{2})(?=\d)/g, "$1 ");
}

/** Message d'erreur en français, ou null si le numéro est valide. */
export function phoneError(value: string): string | null {
  const digits = digitsOnly(value);
  if (digits.length === 0) return "Le numéro de téléphone est obligatoire.";
  // Numéro d'exemple en espaces insécables : un message ne peut pas porter `whitespace-nowrap`.
  if (digits.length < 10) return "Le numéro doit avoir 10 chiffres, par exemple 07\u00a008\u00a012\u00a034\u00a056.";
  if (digits.length > 10) return "Le numéro doit comporter 10 chiffres.";
  if (!PREFIXES.includes(digits.slice(0, 2))) return "Le numéro doit commencer par 01, 05, 07, 21, 25 ou 27.";
  return null;
}

export function isValidPhone(value: string): boolean {
  return phoneError(value) === null;
}

/** Format envoyé à l'API : "+2250708123456". Valider d'abord avec `phoneError()`. */
export function toE164(value: string): string {
  return `+225${digitsOnly(value)}`;
}

/** Format d'affichage complet : "+225 07 08 12 34 56". */
export function formatInternational(value: string): string {
  return `+225 ${formatLocal(value)}`;
}

/**
 * Texte qui est un numéro déjà formaté pour l'affichage (« +225 07 08 12 34 56 » ou « 07 08 12 34 56 »),
 * par exemple une valeur du journal d'audit : à garder sur une seule ligne (`whitespace-nowrap`).
 */
export function estTelephoneAffiche(texte: string): boolean {
  return /^(?:\+225 )?\d{2}(?: \d{2}){4}$/.test(texte.trim());
}
