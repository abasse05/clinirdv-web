import { describe, expect, it } from "vitest";
import {
  isoDeSaisie,
  HEURES_PROPOSEES,
  compterCreneaux,
  dansHoraires,
  demiJournees,
  diffMedecin,
  donneesMedecinDe,
  formatJours,
  libelleAuditMedecin,
  libelleInactivite,
  lienMedecins,
  lireRdvConfirmes,
  nouveauxAReprogrammer,
  rdvAReprogrammer,
  remplacerJour,
  reprogrammationConfirmee,
  resumeHoraires,
  validerHoraires,
  validerMedecin,
} from "./medecins";
import type { DonneesMedecin, JourSemaine, Medecin, PlageHoraire, RendezVous } from "./types";

const MAINTENANT = new Date("2026-12-07T09:20:00Z"); // lundi

const p = (jour: number, debut: string, fin: string): PlageHoraire => ({ jour: jour as JourSemaine, debut, fin });
const semaine = (jours: number[], ...plages: [string, string][]) => jours.flatMap((j) => plages.map(([d, f]) => p(j, d, f)));

const medecin = (champs: Partial<Medecin> = {}): Medecin => ({
  id: "m-1",
  nom: "Koné",
  prenoms: "Mariam",
  specialite: "Pédiatrie",
  actif: true,
  dureeCreneau: 30,
  horaires: semaine([1, 2, 3, 4, 5], ["08:00", "12:00"], ["14:00", "17:00"]),
  version: "v1",
  ...champs,
});

const rdv = (id: string, debut: string, fin: string, champs: Partial<RendezVous> = {}) => ({
  id,
  debut,
  fin,
  statut: "Planifie" as RendezVous["statut"],
  motif: "Consultation",
  medecin: { id: "m-1" },
  patient: { id: `p-${id}`, nom: "Kouassi", prenoms: "Aya", telephone: "+2250708123456" },
  ...champs,
});

describe("validerHoraires", () => {
  it("accepte deux plages avec pause et les renvoie triées", () => {
    const r = validerHoraires([p(2, "14:00", "17:00"), p(1, "08:00", "12:00"), p(2, "08:00", "12:00")], 30);
    expect(r).toEqual({ ok: true, horaires: [p(1, "08:00", "12:00"), p(2, "08:00", "12:00"), p(2, "14:00", "17:00")] });
  });

  it("accepte une semaine vide et une journée continue", () => {
    expect(validerHoraires([], 30).ok).toBe(true);
    expect(validerHoraires([p(1, "08:00", "17:00")], 30).ok).toBe(true);
  });

  it.each<[string, PlageHoraire[], string]>([
    ["fin avant début", [p(1, "12:00", "08:00")], "Lundi : la fin doit suivre le début."],
    ["fin égale au début", [p(1, "08:00", "08:00")], "Lundi : la fin doit suivre le début."],
    ["heure mal formée", [p(1, "8:00", "12:00")], "Lundi : heure invalide (format hh:mm)."],
    ["heure impossible", [p(1, "08:00", "24:00")], "Lundi : heure invalide (format hh:mm)."],
    ["pas de 5 minutes", [p(2, "08:03", "12:00")], "Mardi : les heures vont de 5 en 5 minutes."],
    ["avant 06h", [p(3, "05:55", "12:00")], "Mercredi : les consultations ont lieu entre 06h et 21h."],
    ["après 21h", [p(3, "14:00", "21:05")], "Mercredi : les consultations ont lieu entre 06h et 21h."],
    ["plage plus courte qu’un créneau", [p(4, "08:00", "08:25")], "Jeudi : une plage doit contenir au moins un créneau de 30 min."],
    ["chevauchement", [p(5, "08:00", "12:30"), p(5, "12:00", "17:00")], "Vendredi : les deux plages se chevauchent."],
    ["plages bout à bout (pause nulle)", [p(6, "08:00", "12:00"), p(6, "12:00", "14:00")], "Samedi : aucune pause entre les deux plages : réunissez-les en une seule."],
    ["trois plages", [p(1, "07:00", "08:00"), p(1, "09:00", "10:00"), p(1, "11:00", "12:00")], "Lundi : deux plages au plus (matin et après-midi)."],
  ])("refuse : %s", (_, plages, message) => {
    const r = validerHoraires(plages, 30);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur).toBe(message);
  });

  it("bornes exactes : 06h00–21h00, plage d’exactement un créneau, pause de 5 min", () => {
    expect(validerHoraires([p(1, "06:00", "21:00")], 60).ok).toBe(true);
    expect(validerHoraires([p(1, "08:00", "08:30")], 30).ok).toBe(true);
    expect(validerHoraires([p(1, "08:00", "12:00"), p(1, "12:05", "13:00")], 30).ok).toBe(true);
  });

  it("donne une erreur par jour, et la première comme message", () => {
    const r = validerHoraires([p(2, "12:00", "08:00"), p(4, "08:00", "08:10")], 30);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.jours)).toEqual(["2", "4"]);
      expect(r.erreur).toMatch(/^Mardi/);
    }
  });

  it.each<[string, unknown]>([
    ["pas un tableau", "lundi"],
    ["dimanche", [{ jour: 7, debut: "08:00", fin: "12:00" }]],
    ["jour en texte", [{ jour: "1", debut: "08:00", fin: "12:00" }]],
    ["plage nulle", [null]],
    ["trop de plages", Array.from({ length: 13 }, () => p(1, "08:00", "09:00"))],
  ])("forme invalide : %s", (_, valeur) => {
    expect(validerHoraires(valeur, 30).ok).toBe(false);
  });
});

describe("validerMedecin", () => {
  const corps = (champs: Record<string, unknown> = {}) => ({
    nom: "  Koné ",
    prenoms: "Mariam",
    specialite: "Pédiatrie",
    dureeCreneau: 30,
    horaires: [p(1, "08:00", "12:00")],
    actif: true,
    ...champs,
  });

  it("nettoie et valide une fiche active (motif et date ignorés)", () => {
    const r = validerMedecin(corps({ motifInactivite: "En congé", dateRetour: "2026-12-14" }), MAINTENANT);
    expect(r).toEqual({
      ok: true,
      donnees: { nom: "Koné", prenoms: "Mariam", specialite: "Pédiatrie", dureeCreneau: 30, horaires: [p(1, "08:00", "12:00")], actif: true, motifInactivite: null, dateRetour: null },
    });
  });

  it("retire un « Dr » saisi devant le nom", () => {
    const r = validerMedecin(corps({ nom: "Dr Koné" }), MAINTENANT);
    expect(r.ok && r.donnees.nom).toBe("Koné");
  });

  it("actif sans horaire → refusé ; inactif sans horaire → accepté avec motif", () => {
    const actif = validerMedecin(corps({ horaires: [] }), MAINTENANT);
    expect(!actif.ok && actif.erreurs.horaires).toBe("Un médecin actif consulte au moins une demi-journée par semaine.");
    const inactif = validerMedecin(corps({ horaires: [], actif: false, motifInactivite: "En congé" }), MAINTENANT);
    expect(inactif.ok && inactif.donnees).toMatchObject({ actif: false, motifInactivite: "En congé", dateRetour: null });
  });

  it("inactif : motif obligatoire, date de retour après aujourd’hui", () => {
    const sansMotif = validerMedecin(corps({ actif: false, motifInactivite: "  " }), MAINTENANT);
    expect(!sansMotif.ok && sansMotif.erreurs.motifInactivite).toBe("Le motif est obligatoire.");
    const aujourdhui = validerMedecin(corps({ actif: false, motifInactivite: "En congé", dateRetour: "2026-12-07" }), MAINTENANT);
    expect(!aujourdhui.ok && aujourdhui.erreurs.dateRetour).toBe("La date de retour doit être postérieure à aujourd’hui.");
    const demain = validerMedecin(corps({ actif: false, motifInactivite: "En congé", dateRetour: "2026-12-08" }), MAINTENANT);
    expect(demain.ok && demain.donnees.dateRetour).toBe("2026-12-08");
    const impossible = validerMedecin(corps({ actif: false, motifInactivite: "En congé", dateRetour: "2026-02-30" }), MAINTENANT);
    expect(!impossible.ok && impossible.erreurs.dateRetour).toMatch(/^Date invalide/);
  });

  it("refuse durée hors liste, nom vide, spécialité trop longue, actif absent", () => {
    const r = validerMedecin(corps({ dureeCreneau: 25, nom: "", specialite: "x".repeat(61), actif: undefined }), MAINTENANT);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.erreurs).sort()).toEqual(["actif", "dureeCreneau", "nom", "specialite"]);
  });

  it("contrôle la longueur de plage avec la durée choisie", () => {
    const r = validerMedecin(corps({ dureeCreneau: 60, horaires: [p(1, "08:00", "08:45")] }), MAINTENANT);
    expect(!r.ok && r.erreurs.horaires).toBe("Lundi : une plage doit contenir au moins un créneau de 60 min.");
  });
});

describe("demi-journées, comptes, résumés", () => {
  it("range les plages en matin / après-midi", () => {
    const h = [p(1, "08:00", "12:00"), p(1, "14:00", "17:00"), p(2, "14:00", "17:00"), p(4, "08:00", "17:00")];
    expect(demiJournees(h, 1)).toEqual({ matin: p(1, "08:00", "12:00"), apresMidi: p(1, "14:00", "17:00") });
    expect(demiJournees(h, 2)).toEqual({ matin: null, apresMidi: p(2, "14:00", "17:00") });
    expect(demiJournees(h, 4)).toEqual({ matin: p(4, "08:00", "17:00"), apresMidi: null });
    expect(demiJournees(h, 6)).toEqual({ matin: null, apresMidi: null });
  });

  it("borne 13h00 : une plage seule qui commence à 13h00 est l’après-midi", () => {
    expect(demiJournees([p(3, "13:00", "17:00")], 3).apresMidi).toEqual(p(3, "13:00", "17:00"));
    expect(demiJournees([p(3, "12:55", "17:00")], 3).matin).toEqual(p(3, "12:55", "17:00"));
  });

  it("remplace les plages d’un seul jour", () => {
    const h = remplacerJour([p(1, "08:00", "12:00"), p(2, "08:00", "12:00")], 1, [{ debut: "14:00", fin: "16:00" }]);
    expect(h).toEqual([p(1, "14:00", "16:00"), p(2, "08:00", "12:00")]);
  });

  it("compte demi-journées et créneaux (créneau incomplet ignoré)", () => {
    expect(compterCreneaux(semaine([1, 2, 3, 4, 5], ["08:00", "12:00"], ["14:00", "17:00"]), 30)).toEqual({ demiJournees: 10, creneaux: 70 });
    expect(compterCreneaux([p(1, "08:00", "08:50")], 20)).toEqual({ demiJournees: 1, creneaux: 2 });
  });

  it.each<[number[], string]>([
    [[1, 2, 3, 4, 5], "Lun – ven"],
    [[1, 3, 5], "Lun, mer, ven"],
    [[1, 4], "Lun, jeu"],
    [[1, 2], "Lun, mar"],
    [[1, 2, 3, 5], "Lun – mer, ven"],
    [[2, 3, 4, 5, 6], "Mar – sam"],
  ])("jours %j → %s", (jours, attendu) => {
    expect(formatJours(jours as JourSemaine[])).toBe(attendu);
  });

  it("résume les horaires comme les maquettes, et groupe les jours aux mêmes plages", () => {
    expect(resumeHoraires(semaine([1, 2, 3, 4, 5], ["08:00", "12:00"], ["14:00", "17:00"]))).toBe("Lun – ven · 08h–12h, 14h–17h");
    expect(resumeHoraires(semaine([1, 4], ["08:00", "17:00"]))).toBe("Lun, jeu · 08h–17h");
    expect(resumeHoraires([...semaine([1], ["08:00", "12:00"], ["14:00", "16:00"]), ...semaine([2, 3, 4, 5], ["08:00", "12:00"], ["14:00", "17:00"])])).toBe(
      "Lun · 08h–12h, 14h–16h ; mar – ven · 08h–12h, 14h–17h",
    );
    expect(resumeHoraires([p(1, "08:30", "12:15")])).toBe("Lun · 08h30–12h15");
    expect(resumeHoraires([])).toBe("Aucun horaire");
  });

  it("heures proposées : 06h00 à 21h00 par quart d’heure", () => {
    expect(HEURES_PROPOSEES[0]).toBe("06:00");
    expect(HEURES_PROPOSEES.at(-1)).toBe("21:00");
    expect(HEURES_PROPOSEES).toHaveLength(61);
  });
});

describe("libelleInactivite", () => {
  it("motif et date de retour (chaîne attendue par tests-stats.sh)", () => {
    expect(libelleInactivite({ actif: false, motifInactivite: "En congé", dateRetour: "2026-12-14" })).toBe("En congé jusqu’au lundi 14 décembre");
  });
  it("sans date, sans motif, actif", () => {
    expect(libelleInactivite({ actif: false, motifInactivite: "En formation", dateRetour: null })).toBe("En formation");
    expect(libelleInactivite({ actif: false, motifInactivite: null })).toBe("Inactif");
    expect(libelleInactivite({ actif: true, motifInactivite: "En congé" })).toBeNull();
  });
  it("changement d’année", () => {
    expect(libelleInactivite({ actif: false, motifInactivite: "En congé", dateRetour: "2027-01-04" })).toBe("En congé jusqu’au lundi 4 janvier");
  });
});

describe("RDV à reprogrammer", () => {
  const rdvs = [
    rdv("passe", "2026-12-07T08:00:00Z", "2026-12-07T08:30:00Z"),
    rdv("en-cours", "2026-12-07T09:00:00Z", "2026-12-07T09:30:00Z"),
    rdv("pile", "2026-12-07T09:20:00Z", "2026-12-07T09:50:00Z"),
    rdv("matin", "2026-12-08T10:00:00Z", "2026-12-08T10:30:00Z"),
    rdv("aprem", "2026-12-08T16:30:00Z", "2026-12-08T17:00:00Z"),
    rdv("honore", "2026-12-08T15:00:00Z", "2026-12-08T15:30:00Z", { statut: "Honore" }),
    rdv("annule", "2026-12-08T15:30:00Z", "2026-12-08T16:00:00Z", { statut: "Annule" }),
    { ...rdv("autre", "2026-12-08T16:00:00Z", "2026-12-08T16:30:00Z"), medecin: { id: "m-2" } },
  ];

  it("dans les horaires : rien à reprogrammer", () => {
    expect(rdvAReprogrammer(medecin(), rdvs, MAINTENANT)).toEqual([]);
  });

  it("après-midi raccourci : seul le RDV planifié à venir qui dépasse est signalé", () => {
    const m = medecin({ horaires: semaine([1, 2, 3, 4, 5], ["08:00", "12:00"], ["14:00", "16:00"]) });
    expect(rdvAReprogrammer(m, rdvs, MAINTENANT).map((r) => r.id)).toEqual(["aprem"]);
  });

  it("borne de fin : un RDV qui finit pile à la fin de la plage reste dedans", () => {
    const m = medecin({ horaires: semaine([2], ["08:00", "12:00"], ["14:00", "17:00"]) });
    expect(dansHoraires(m.horaires, rdv("x", "2026-12-08T16:30:00Z", "2026-12-08T17:00:00Z"))).toBe(true);
    expect(dansHoraires(m.horaires, rdv("x", "2026-12-08T11:45:00Z", "2026-12-08T12:15:00Z"))).toBe(false);
  });

  it("inactif : tous les RDV planifiés pas encore commencés (début = maintenant exclu), triés", () => {
    const signales = rdvAReprogrammer(medecin({ actif: false }), rdvs, MAINTENANT);
    expect(signales.map((r) => r.id)).toEqual(["matin", "aprem"]);
    expect(signales[0]).toEqual({
      id: "matin",
      debut: "2026-12-08T10:00:00Z",
      fin: "2026-12-08T10:30:00Z",
      motif: "Consultation",
      patient: { id: "p-matin", nom: "Kouassi", prenoms: "Aya", telephone: "+2250708123456" },
      medecin: { id: "m-1" },
    });
  });

  it("changement de durée seul : aucun RDV signalé (seule la grille change)", () => {
    expect(rdvAReprogrammer(medecin({ dureeCreneau: 20 }), rdvs, MAINTENANT)).toEqual([]);
  });

  it("nouveaux à reprogrammer : seulement ceux que la modification ajoute", () => {
    const avant = medecin({ horaires: semaine([2], ["08:00", "12:00"], ["14:00", "16:00"]) });
    const apres = medecin({ horaires: semaine([2], ["08:00", "10:00"], ["14:00", "16:00"]) });
    expect(nouveauxAReprogrammer(avant, apres, rdvs, MAINTENANT).map((r) => r.id)).toEqual(["matin"]);
    // Déjà inactif, on change seulement le motif : rien de nouveau.
    expect(nouveauxAReprogrammer(medecin({ actif: false }), medecin({ actif: false }), rdvs, MAINTENANT)).toEqual([]);
  });

  it("confirmation : tous les RDV signalés doivent figurer", () => {
    expect(reprogrammationConfirmee([{ id: "a" }, { id: "b" }], ["b", "a", "c"])).toBe(true);
    expect(reprogrammationConfirmee([{ id: "a" }, { id: "b" }], ["a"])).toBe(false);
    expect(reprogrammationConfirmee([], [])).toBe(true);
  });

  it("lit rdvConfirmes", () => {
    expect(lireRdvConfirmes(undefined)).toEqual([]);
    expect(lireRdvConfirmes(["r-1", "r_2"])).toEqual(["r-1", "r_2"]);
    expect(lireRdvConfirmes("r-1")).toBeNull();
    expect(lireRdvConfirmes(["r 1"])).toBeNull();
    expect(lireRdvConfirmes(Array.from({ length: 501 }, (_, i) => `r-${i}`))).toBeNull();
  });
});

describe("différences et liens", () => {
  const avant: DonneesMedecin = donneesMedecinDe(medecin());

  it("création : chaque champ renseigné est un changement", () => {
    const { changements, inchanges } = diffMedecin(null, avant);
    expect(changements.map((c) => c.champ)).toEqual(["nom", "prenoms", "specialite", "dureeCreneau", "horaires", "actif"]);
    expect(inchanges).toEqual([]);
  });

  it("désactivation : statut, motif et date avant → après", () => {
    const apres = { ...avant, actif: false, motifInactivite: "En congé", dateRetour: "2026-12-14" };
    const { changements } = diffMedecin(avant, apres);
    expect(changements).toEqual([
      { champ: "actif", libelle: "Statut", avant: "Actif", apres: "Inactif" },
      { champ: "motifInactivite", libelle: "Motif d’inactivité", avant: null, apres: "En congé" },
      { champ: "dateRetour", libelle: "Date de retour", avant: null, apres: "14/12/2026" },
    ]);
  });

  it("horaires réordonnés : aucun changement", () => {
    const apres = { ...avant, horaires: [...avant.horaires].reverse() };
    expect(diffMedecin(avant, apres).changements).toEqual([]);
  });

  it("libellé du journal et liens", () => {
    expect(libelleAuditMedecin(medecin())).toBe("Dr Koné Mariam · Pédiatrie");
    expect(lienMedecins()).toBe("/admin/medecins");
    expect(lienMedecins({ medecin: "m-km" })).toBe("/admin/medecins?medecin=m-km");
    expect(lienMedecins({ nouveau: true, medecin: "m-km" })).toBe("/admin/medecins?nouveau=1");
  });
});

describe("isoDeSaisie", () => {
  it("convertit jj/mm/aaaa en jour ISO", () => {
    expect(isoDeSaisie("14/12/2026")).toBe("2026-12-14");
    expect(isoDeSaisie(" 4/1/2027 ")).toBe("2027-01-04");
    expect(isoDeSaisie("04.01.2027")).toBe("2027-01-04");
  });
  it("rend null pour une saisie vide", () => {
    expect(isoDeSaisie("")).toBeNull();
    expect(isoDeSaisie("   ")).toBeNull();
  });
  it("rend le texte tel quel s'il n'a pas le format, refusé ensuite par validerMedecin", () => {
    expect(isoDeSaisie("14/12")).toBe("14/12");
    const v = validerMedecin({ ...CORPS_INACTIF_TEST, dateRetour: isoDeSaisie("14/12") }, new Date("2026-12-07T09:20:00Z"));
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.erreurs.dateRetour).toMatch(/jj\/mm\/aaaa/);
  });
  it("31/02 donne une date ISO impossible, refusée", () => {
    const v = validerMedecin({ ...CORPS_INACTIF_TEST, dateRetour: isoDeSaisie("31/02/2027") }, new Date("2026-12-07T09:20:00Z"));
    expect(v.ok).toBe(false);
  });
});

const CORPS_INACTIF_TEST = {
  nom: "Koné",
  prenoms: "Mariam",
  specialite: "Pédiatrie",
  dureeCreneau: 30,
  horaires: [{ jour: 1, debut: "08:00", fin: "12:00" }],
  actif: false,
  motifInactivite: "En congé",
};
