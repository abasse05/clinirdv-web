import { describe, expect, it } from "vitest";
import {
  RESERVATION_MAX_JOURS,
  creneauxDuJour,
  dernierJourReservable,
  finCreneau,
  premierCreneauLibre,
  prochainsCreneauxLibres,
  rdvDuPatientSurCreneau,
  rdvSurCreneau,
  refusCreneau,
} from "./regles-creneau";
import type { JourSemaine, Medecin, RaisonRefus, RendezVous, StatutRdv } from "./types";

/* « Maintenant » : lundi 7 décembre 2026, 09h20 (Abidjan = UTC). */
const MAINTENANT = new Date("2026-12-07T09:20:00Z");
const iso = (jour: string, heure: string) => `${jour}T${heure}:00.000Z`;

function medecin(horaires: [JourSemaine[], string, string][], extra: Partial<Medecin> = {}): Medecin {
  return {
    id: "m-a",
    nom: "A",
    prenoms: "Test",
    specialite: "Médecine générale",
    version: "v1",
    actif: true,
    dureeCreneau: 30,
    horaires: horaires.flatMap(([jours, debut, fin]) => jours.map((jour) => ({ jour, debut, fin }))),
    ...extra,
  };
}

/** Lundi 08h-12h et 14h-16h ; mardi à vendredi 08h-12h et 14h-17h ; samedi 08h-12h. */
const M = medecin([
  [[1], "08:00", "12:00"],
  [[1], "14:00", "16:00"],
  [[2, 3, 4, 5], "08:00", "12:00"],
  [[2, 3, 4, 5], "14:00", "17:00"],
  [[6], "08:00", "12:00"],
]);

let n = 0;
function rdv(jour: string, debut: string, fin: string, champs: { medecinId?: string; patientId?: string; statut?: StatutRdv } = {}): RendezVous {
  n += 1;
  const { medecinId = "m-a", patientId = `p-${n}`, statut = "Planifie" } = champs;
  return {
    id: `r-${n}`,
    patient: { id: patientId, nom: "Patient", prenoms: String(n), telephone: "+2250700000000", sexe: "Femme", dateNaissance: "1990-01-01" },
    medecin: { id: medecinId, nom: medecinId, prenoms: "Test", specialite: "Médecine générale" },
    debut: iso(jour, debut),
    fin: iso(jour, fin),
    motif: "Consultation",
    statut,
    rappelSms: false,
    creePar: "Yapi Adjoua",
    creeLe: "2026-12-01T08:00:00Z",
    version: "1",
  };
}

describe("refusCreneau", () => {
  it.each<[string, string, RaisonRefus | null]>([
    ["lundi 09h30 (prochain créneau)", iso("2026-12-07", "09:30"), null],
    ["lundi 09h00 (en cours)", iso("2026-12-07", "09:00"), "creneau-passe"],
    ["début = maintenant (cas limite)", "2026-12-07T09:20:00.000Z", "creneau-passe"],
    ["vendredi dernier", iso("2026-12-04", "10:00"), "creneau-passe"],
    ["dimanche 13", iso("2026-12-13", "10:00"), "creneau-dimanche"],
    ["mardi 11h30 (dernier du matin)", iso("2026-12-08", "11:30"), null],
    ["mardi 12h00 (pause)", iso("2026-12-08", "12:00"), "creneau-hors-horaires"],
    ["mardi 13h30 (pause)", iso("2026-12-08", "13:30"), "creneau-hors-horaires"],
    ["mardi 14h00 (reprise)", iso("2026-12-08", "14:00"), null],
    ["mardi 16h30 (dernier de la journée)", iso("2026-12-08", "16:30"), null],
    ["mardi 17h00 (fin de plage)", iso("2026-12-08", "17:00"), "creneau-hors-horaires"],
    ["lundi 16h00 (le lundi finit à 16h)", iso("2026-12-07", "16:00"), "creneau-hors-horaires"],
    ["mardi 10h15 (mal aligné)", iso("2026-12-08", "10:15"), "creneau-hors-horaires"],
    ["mardi 07h30 (avant l'ouverture)", iso("2026-12-08", "07:30"), "creneau-hors-horaires"],
    ["samedi 14h00 (pas d'après-midi)", iso("2026-12-12", "14:00"), "creneau-hors-horaires"],
  ])("%s → %s", (_, debut, attendu) => {
    expect(refusCreneau(M, debut, MAINTENANT)).toBe(attendu);
  });

  it("90ᵉ jour permis, 91ᵉ refusé (changement d'année)", () => {
    const tous = medecin([[[1, 2, 3, 4, 5, 6], "08:00", "12:00"]]);
    const mercredi = new Date("2026-12-09T09:20:00Z");
    expect(RESERVATION_MAX_JOURS).toBe(90);
    expect(dernierJourReservable("2026-12-09")).toBe("2027-03-09"); // un mardi
    expect(refusCreneau(tous, iso("2027-03-09", "11:30"), mercredi)).toBeNull();
    expect(refusCreneau(tous, iso("2027-03-10", "08:00"), mercredi)).toBe("creneau-trop-loin");
  });

  it("priorités : inactif > passé > dimanche > trop loin > hors horaires", () => {
    const inactif = { ...M, actif: false };
    expect(refusCreneau(inactif, iso("2026-12-06", "10:00"), MAINTENANT)).toBe("medecin-inactif");
    expect(refusCreneau(M, iso("2026-12-06", "10:00"), MAINTENANT)).toBe("creneau-passe"); // dimanche passé
    expect(refusCreneau(M, iso("2027-03-14", "10:00"), MAINTENANT)).toBe("creneau-dimanche"); // dimanche et trop loin
    expect(refusCreneau(M, iso("2027-03-09", "10:15"), MAINTENANT)).toBe("creneau-trop-loin"); // trop loin et mal aligné
  });

  it("créneau de 20 minutes : grille alignée sur le début de la plage", () => {
    const m20 = medecin([[[2], "08:00", "09:00"]], { dureeCreneau: 20 });
    expect(refusCreneau(m20, iso("2026-12-08", "08:40"), MAINTENANT)).toBeNull();
    expect(refusCreneau(m20, iso("2026-12-08", "08:30"), MAINTENANT)).toBe("creneau-hors-horaires");
    expect(refusCreneau(m20, iso("2026-12-08", "09:00"), MAINTENANT)).toBe("creneau-hors-horaires");
  });

  it("instant avec secondes : hors grille", () => {
    expect(refusCreneau(M, "2026-12-08T10:00:01.000Z", MAINTENANT)).toBe("creneau-hors-horaires");
  });
});

describe("finCreneau", () => {
  it("début + durée du créneau du médecin", () => {
    expect(finCreneau(M, iso("2026-12-08", "11:30"))).toBe(iso("2026-12-08", "12:00"));
    expect(finCreneau({ dureeCreneau: 45 }, iso("2026-12-31", "23:30"))).toBe("2027-01-01T00:15:00.000Z");
  });
});

describe("rdvSurCreneau, rdvDuPatientSurCreneau", () => {
  const occupe = rdv("2026-12-08", "10:00", "10:30", { patientId: "p-x" });
  const annule = rdv("2026-12-08", "11:00", "11:30", { statut: "Annule", patientId: "p-x" });
  const autreMedecin = rdv("2026-12-08", "14:00", "14:30", { medecinId: "m-b", patientId: "p-x" });
  const rdvs = [occupe, annule, autreMedecin];

  it("même médecin, chevauchement → le RDV ; bout à bout → libre", () => {
    expect(rdvSurCreneau("m-a", iso("2026-12-08", "10:00"), iso("2026-12-08", "10:30"), rdvs)).toBe(occupe);
    expect(rdvSurCreneau("m-a", iso("2026-12-08", "10:15"), iso("2026-12-08", "10:45"), rdvs)).toBe(occupe);
    expect(rdvSurCreneau("m-a", iso("2026-12-08", "10:30"), iso("2026-12-08", "11:00"), rdvs)).toBeNull();
    expect(rdvSurCreneau("m-a", iso("2026-12-08", "09:30"), iso("2026-12-08", "10:00"), rdvs)).toBeNull();
  });

  it("RDV annulé : créneau libre ; autre médecin : libre pour ce médecin ; `saufId` ignore le RDV déplacé", () => {
    expect(rdvSurCreneau("m-a", iso("2026-12-08", "11:00"), iso("2026-12-08", "11:30"), rdvs)).toBeNull();
    expect(rdvSurCreneau("m-a", iso("2026-12-08", "14:00"), iso("2026-12-08", "14:30"), rdvs)).toBeNull();
    expect(rdvSurCreneau("m-a", iso("2026-12-08", "10:00"), iso("2026-12-08", "10:30"), rdvs, occupe.id)).toBeNull();
  });

  it("patient : tous médecins confondus, annulés ignorés, bout à bout permis", () => {
    expect(rdvDuPatientSurCreneau("p-x", iso("2026-12-08", "14:00"), iso("2026-12-08", "14:30"), rdvs)).toBe(autreMedecin);
    expect(rdvDuPatientSurCreneau("p-x", iso("2026-12-08", "11:00"), iso("2026-12-08", "11:30"), rdvs)).toBeNull();
    expect(rdvDuPatientSurCreneau("p-x", iso("2026-12-08", "14:30"), iso("2026-12-08", "15:00"), rdvs)).toBeNull();
    expect(rdvDuPatientSurCreneau("p-y", iso("2026-12-08", "10:00"), iso("2026-12-08", "10:30"), rdvs)).toBeNull();
    expect(rdvDuPatientSurCreneau("p-x", iso("2026-12-08", "10:00"), iso("2026-12-08", "10:30"), rdvs, occupe.id)).toBeNull();
  });
});

describe("creneauxDuJour", () => {
  it("grille complète du jour, pris marqués, pause absente", () => {
    const c = creneauxDuJour(M, "2026-12-07", [rdv("2026-12-07", "10:00", "10:30"), rdv("2026-12-07", "11:00", "11:30", { statut: "Annule" })]);
    expect(c).toHaveLength(12); // 8 le matin, 4 l'après-midi (14h → 16h)
    expect(c[0]).toEqual({ debut: iso("2026-12-07", "08:00"), fin: iso("2026-12-07", "08:30"), disponible: true });
    expect(c.find((x) => x.debut === iso("2026-12-07", "10:00"))?.disponible).toBe(false);
    expect(c.find((x) => x.debut === iso("2026-12-07", "11:00"))?.disponible).toBe(true);
    expect(c.map((x) => x.debut)).not.toContain(iso("2026-12-07", "12:00"));
  });

  it("dimanche ou médecin inactif : aucun créneau", () => {
    expect(creneauxDuJour(M, "2026-12-13", [])).toEqual([]);
    expect(creneauxDuJour({ ...M, actif: false }, "2026-12-08", [])).toEqual([]);
  });
});

describe("prochainsCreneauxLibres", () => {
  it("les 3 suivants le créneau demandé, pris sautés, RDV d'un confrère ignorés", () => {
    const rdvs = [
      rdv("2026-12-08", "10:00", "10:30"),
      rdv("2026-12-08", "11:00", "11:30"),
      rdv("2026-12-08", "10:30", "11:00", { medecinId: "m-b" }),
    ];
    expect(prochainsCreneauxLibres(M, iso("2026-12-08", "10:00"), rdvs, MAINTENANT).map((c) => c.debut)).toEqual([
      iso("2026-12-08", "10:30"),
      iso("2026-12-08", "11:30"),
      iso("2026-12-08", "14:00"),
    ]);
  });

  it("jamais dans le passé : à partir de maintenant si la demande est passée", () => {
    expect(prochainsCreneauxLibres(M, iso("2026-12-07", "08:00"), [], MAINTENANT, { nombre: 1 })[0].debut).toBe(iso("2026-12-07", "09:30"));
  });

  it("samedi après-midi → saute le dimanche → lundi", () => {
    const samedi = new Date("2026-12-12T11:40:00Z");
    expect(prochainsCreneauxLibres(M, iso("2026-12-12", "11:30"), [], samedi, { nombre: 2 }).map((c) => c.debut)).toEqual([
      iso("2026-12-14", "08:00"),
      iso("2026-12-14", "08:30"),
    ]);
  });

  it("changement de mois et d'année", () => {
    const m = medecin([[[1], "08:00", "08:30"]]); // un seul créneau le lundi
    const jeudi = new Date("2026-12-31T10:00:00Z");
    expect(prochainsCreneauxLibres(m, jeudi.toISOString(), [], jeudi, { nombre: 2 }).map((c) => c.debut)).toEqual([
      iso("2027-01-04", "08:00"),
      iso("2027-01-11", "08:00"),
    ]);
  });

  it("borné à 90 jours, et au jour `au` s'il est plus proche", () => {
    const m = medecin([[[1], "08:00", "08:30"]]);
    const tout = prochainsCreneauxLibres(m, MAINTENANT.toISOString(), [], MAINTENANT, { nombre: 100 });
    expect(tout.at(-1)?.debut).toBe(iso("2027-03-01", "08:00")); // dernier lundi avant le 7 mars 2027
    expect(tout).toHaveLength(12);
    expect(prochainsCreneauxLibres(m, MAINTENANT.toISOString(), [], MAINTENANT, { nombre: 100, au: "2026-12-21" })).toHaveLength(2);
  });

  it("médecin inactif : aucun", () => {
    expect(prochainsCreneauxLibres({ ...M, actif: false }, iso("2026-12-08", "10:00"), [], MAINTENANT)).toEqual([]);
  });
});

describe("premierCreneauLibre", () => {
  it("premier créneau libre après maintenant, ou null dans la période chargée", () => {
    expect(premierCreneauLibre(M, [rdv("2026-12-07", "09:30", "10:00")], MAINTENANT, "2026-12-12")?.debut).toBe(iso("2026-12-07", "10:00"));
    expect(premierCreneauLibre(M, [rdv("2026-12-07", "09:30", "12:00")], MAINTENANT, "2026-12-07")?.debut).toBe(iso("2026-12-07", "14:00"));
    expect(premierCreneauLibre(M, [rdv("2026-12-07", "09:30", "16:00")], MAINTENANT, "2026-12-07")).toBeNull();
    expect(premierCreneauLibre({ ...M, horaires: [] }, [], MAINTENANT, "2026-12-12")).toBeNull();
  });
});
