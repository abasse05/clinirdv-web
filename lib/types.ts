/**
 * Types partagés avec l'API .NET.
 * Les valeurs des énumérations sont celles sérialisées par l'API (chaînes).
 * Le lot 2 complétera ce fichier (Patient, RendezVous, Medecin, AuditEntry).
 */

export const STATUTS_RDV = ["Planifie", "Honore", "Annule", "Absent"] as const;
export type StatutRdv = (typeof STATUTS_RDV)[number];

export const ROLES = ["Secretaire", "Medecin", "Admin"] as const;
export type Role = (typeof ROLES)[number];

export const THEMES = ["terracotta", "bleu"] as const;
export type Theme = (typeof THEMES)[number];
