import { describe, expect, it } from "vitest";
import {
  compterLibres,
  construireJourAgenda,
  construireSemaineAgenda,
  creneauxLibres,
  lienAgenda,
  lienReservation,
  libresDuJour,
  lireVueAgenda,
} from "./agenda";
import type { JourSemaine, Medecin, RendezVous, StatutRdv } from "./types";

const LUNDI = "2026-12-07";

function medecin(id: string, horaires: [JourSemaine[], string, string][], extra: Partial<Medecin> = {}): Medecin {
  return {
    id,
    nom: id,
    prenoms: "Test",
    specialite: "Médecine générale",
    version: "v1",
    actif: true,
    dureeCreneau: 30,
    horaires: horaires.flatMap(([jours, debut, fin]) => jours.map((jour) => ({ jour, debut, fin }))),
    ...extra,
  };
}

let n = 0;
function rdv(medecinId: string, jour: string, debut: string, fin: string, statut: StatutRdv = "Planifie"): RendezVous {
  n += 1;
  return {
    id: `r-${n}`,
    patient: { id: `p-${n}`, nom: "Patient", prenoms: String(n), telephone: "+2250700000000", sexe: "Femme", dateNaissance: "1990-01-01" },
    medecin: { id: medecinId, nom: medecinId, prenoms: "Test", specialite: "Médecine générale" },
    debut: `${jour}T${debut}:00.000Z`,
    fin: `${jour}T${fin}:00.000Z`,
    motif: "Consultation",
    statut,
    rappelSms: false,
    creePar: "Yapi Adjoua",
    creeLe: "2026-12-01T08:00:00Z",
    version: "1",
  };
}

const iso = (jour: string, heure: string) => `${jour}T${heure}:00.000Z`;

describe("lireVueAgenda", () => {
  it("accepte jour et semaine, refuse le reste", () => {
    expect(lireVueAgenda("jour")).toBe("jour");
    expect(lireVueAgenda("semaine")).toBe("semaine");
    expect(lireVueAgenda("mois")).toBeNull();
    expect(lireVueAgenda(null)).toBeNull();
  });
});

describe("creneauxLibres", () => {
  const m = medecin("m-a", [[[1], "08:00", "10:00"]]);

  it("tous les créneaux de la plage, la borne de fin exclue", () => {
    expect(creneauxLibres(m, LUNDI, [])).toEqual([iso(LUNDI, "08:00"), iso(LUNDI, "08:30"), iso(LUNDI, "09:00"), iso(LUNDI, "09:30")]);
  });

  it("un RDV planifié occupe son créneau ; un RDV annulé le libère", () => {
    const rdvs = [rdv("m-a", LUNDI, "08:00", "08:30"), rdv("m-a", LUNDI, "08:30", "09:00", "Annule")];
    expect(creneauxLibres(m, LUNDI, rdvs)).toEqual([iso(LUNDI, "08:30"), iso(LUNDI, "09:00"), iso(LUNDI, "09:30")]);
  });

  it("honoré et absent occupent aussi leur créneau", () => {
    const rdvs = [rdv("m-a", LUNDI, "08:00", "08:30", "Honore"), rdv("m-a", LUNDI, "08:30", "09:00", "Absent")];
    expect(creneauxLibres(m, LUNDI, rdvs)).toEqual([iso(LUNDI, "09:00"), iso(LUNDI, "09:30")]);
  });

  it("un RDV hors créneau (08h15 – 08h45) occupe les deux créneaux qu'il chevauche", () => {
    expect(creneauxLibres(m, LUNDI, [rdv("m-a", LUNDI, "08:15", "08:45")])).toEqual([iso(LUNDI, "09:00"), iso(LUNDI, "09:30")]);
  });

  it("un RDV qui finit pile au début d'un créneau ne l'occupe pas", () => {
    expect(creneauxLibres(m, LUNDI, [rdv("m-a", LUNDI, "07:30", "08:00")])).toHaveLength(4);
  });

  it("le RDV d'un confrère n'occupe pas le créneau", () => {
    expect(creneauxLibres(m, LUNDI, [rdv("m-b", LUNDI, "08:00", "08:30")])).toHaveLength(4);
  });

  it("un créneau qui dépasse la fin de la plage n'est pas proposé (durée 45 min sur 2 h)", () => {
    const m45 = medecin("m-a", [[[1], "08:00", "10:00"]], { dureeCreneau: 45 });
    expect(creneauxLibres(m45, LUNDI, [])).toEqual([iso(LUNDI, "08:00"), iso(LUNDI, "08:45")]);
  });

  it("aucun créneau : dimanche, jour sans horaires, médecin inactif", () => {
    expect(creneauxLibres(m, "2026-12-13", [])).toEqual([]);
    expect(creneauxLibres(m, "2026-12-08", [])).toEqual([]);
    expect(creneauxLibres({ ...m, actif: false }, LUNDI, [])).toEqual([]);
  });
});

describe("libresDuJour", () => {
  it("regroupe par heure les médecins libres", () => {
    const a = medecin("m-a", [[[1], "08:00", "09:00"]]);
    const b = medecin("m-b", [[[1], "08:30", "09:30"]]);
    const libres = libresDuJour([a, b], LUNDI, [rdv("m-b", LUNDI, "08:30", "09:00")]);
    expect(libres).toEqual([
      { debut: iso(LUNDI, "08:00"), medecinIds: ["m-a"] },
      { debut: iso(LUNDI, "08:30"), medecinIds: ["m-a"] },
      { debut: iso(LUNDI, "09:00"), medecinIds: ["m-b"] },
    ]);
  });

  it("une heure est libre si au moins un médecin l'est", () => {
    const a = medecin("m-a", [[[1], "08:00", "08:30"]]);
    const b = medecin("m-b", [[[1], "08:00", "08:30"]]);
    expect(libresDuJour([a, b], LUNDI, [rdv("m-a", LUNDI, "08:00", "08:30")])).toEqual([{ debut: iso(LUNDI, "08:00"), medecinIds: ["m-b"] }]);
    expect(libresDuJour([a, b], LUNDI, [])).toEqual([{ debut: iso(LUNDI, "08:00"), medecinIds: ["m-a", "m-b"] }]);
  });
});

describe("compterLibres", () => {
  it("compte médecin par médecin", () => {
    expect(compterLibres([{ debut: iso(LUNDI, "08:00"), medecinIds: ["m-a", "m-b"] }, { debut: iso(LUNDI, "08:30"), medecinIds: ["m-a"] }])).toBe(3);
    expect(compterLibres([])).toBe(0);
  });
});

describe("construireJourAgenda", () => {
  const m = medecin("m-a", [[[1], "08:00", "09:00"], [[1], "14:00", "15:00"]]);
  const types = (j: ReturnType<typeof construireJourAgenda>) =>
    j.elements.map((e) => (e.type === "rdv" ? `rdv ${e.rdv.debut.slice(11, 16)}` : e.type === "libre" ? `libre ${e.creneau.debut.slice(11, 16)}` : e.type));

  it("RDV, libres, pause et maintenant dans l'ordre", () => {
    const j = construireJourAgenda([rdv("m-a", LUNDI, "08:00", "08:30")], [m], LUNDI, new Date(iso(LUNDI, "08:40")));
    expect(types(j)).toEqual(["rdv 08:00", "libre 08:30", "maintenant", "pause", "libre 14:00", "libre 14:30"]);
    const pause = j.elements.find((e) => e.type === "pause");
    expect(pause).toEqual({ type: "pause", debut: iso(LUNDI, "09:00"), fin: iso(LUNDI, "14:00") });
  });

  it("un RDV annulé reste affiché, suivi du créneau libre à la même heure", () => {
    const j = construireJourAgenda([rdv("m-a", LUNDI, "08:00", "08:30", "Annule")], [m], LUNDI, new Date(iso("2026-12-08", "08:00")));
    expect(types(j).slice(0, 3)).toEqual(["rdv 08:00", "libre 08:00", "libre 08:30"]);
  });

  it("« Maintenant » absent un autre jour, en tête avant la journée, en fin après", () => {
    expect(types(construireJourAgenda([], [m], LUNDI, new Date(iso("2026-12-08", "10:00"))))).not.toContain("maintenant");
    expect(types(construireJourAgenda([], [m], LUNDI, new Date(iso(LUNDI, "07:00"))))[0]).toBe("maintenant");
    expect(types(construireJourAgenda([], [m], LUNDI, new Date(iso(LUNDI, "18:00")))).at(-1)).toBe("maintenant");
  });

  it("« Maintenant » pile au début d'un créneau : placé après ce créneau (déjà commencé)", () => {
    expect(types(construireJourAgenda([], [m], LUNDI, new Date(iso(LUNDI, "08:30")))).slice(0, 3)).toEqual(["libre 08:00", "libre 08:30", "maintenant"]);
  });

  it("ne garde que les RDV du jour, triés", () => {
    const rdvs = [rdv("m-a", LUNDI, "14:00", "14:30"), rdv("m-a", "2026-12-08", "08:00", "08:30"), rdv("m-a", LUNDI, "08:00", "08:30")];
    const j = construireJourAgenda(rdvs, [m], LUNDI, new Date(iso("2026-12-08", "08:00")));
    expect(j.rdvs.map((r) => r.debut.slice(11, 16))).toEqual(["08:00", "14:00"]);
  });

  it("pas de pause si un médecin consulte pendant la pause d'un autre", () => {
    const continu = medecin("m-b", [[[1], "08:00", "15:00"]]);
    expect(types(construireJourAgenda([], [m, continu], LUNDI, new Date(iso("2026-12-08", "08:00"))))).not.toContain("pause");
  });

  it("dimanche : aucune consultation, liste vide", () => {
    const j = construireJourAgenda([], [m], "2026-12-13", new Date(iso("2026-12-13", "10:00")));
    expect(j.consultation).toBe(false);
    expect(j.elements).toEqual([]);
  });
});

describe("construireSemaineAgenda", () => {
  const lundiMercredi = medecin("m-a", [[[1, 3], "08:00", "09:00"], [[1, 3], "14:00", "15:00"]]);
  const samediMatin = medecin("m-b", [[[6], "08:00", "09:00"]]);

  it("lignes d'heures et pause commune ; cellules libres, fermées, RDV", () => {
    const s = construireSemaineAgenda([rdv("m-a", LUNDI, "08:00", "08:30")], [lundiMercredi, samediMatin], LUNDI);
    expect(s.lignes.map((l) => (l.type === "heure" ? l.debut.slice(11, 16) : "pause"))).toEqual(["08:00", "08:30", "pause", "14:00", "14:30"]);
    const h8 = s.lignes[0];
    if (h8.type !== "heure") throw new Error("ligne d'heure attendue");
    expect(h8.cellules[0].rdvs).toHaveLength(1);
    expect(h8.cellules[0].libre).toBeNull();
    expect(h8.cellules[1]).toEqual({ rdvs: [], libre: null, ferme: true });
    expect(h8.cellules[2].libre).toEqual({ debut: iso("2026-12-09", "08:00"), medecinIds: ["m-a"] });
    expect(h8.cellules[5].libre?.medecinIds).toEqual(["m-b"]);
    const h14 = s.lignes[3];
    if (h14.type !== "heure") throw new Error("ligne d'heure attendue");
    expect(h14.cellules[5].ferme).toBe(true);
  });

  it("compte les RDV et les créneaux libres par jour", () => {
    const s = construireSemaineAgenda([rdv("m-a", LUNDI, "08:00", "08:30", "Annule")], [lundiMercredi], LUNDI);
    expect(s.jours[0]).toEqual({ jour: LUNDI, nombreRdv: 1, nombreLibres: 4, consultation: true });
    expect(s.jours[1]).toEqual({ jour: "2026-12-08", nombreRdv: 0, nombreLibres: 0, consultation: false });
  });

  it("un RDV hors créneau ajoute sa ligne ; plusieurs RDV à la même heure partagent la cellule", () => {
    const autre = medecin("m-c", [[[1], "08:00", "09:00"]]);
    const rdvs = [rdv("m-a", LUNDI, "08:00", "08:30"), rdv("m-c", LUNDI, "08:00", "08:30"), rdv("m-a", LUNDI, "08:40", "08:50")];
    const s = construireSemaineAgenda(rdvs, [lundiMercredi, autre], LUNDI);
    const lignes = s.lignes.filter((l) => l.type === "heure");
    expect(lignes.map((l) => l.debut.slice(11, 16))).toContain("08:40");
    expect(lignes[0].type === "heure" && lignes[0].cellules[0].rdvs).toHaveLength(2);
  });

  it("la suite d'un RDV long n'est ni libre ni fermée", () => {
    const s = construireSemaineAgenda([rdv("m-a", LUNDI, "08:00", "09:00")], [lundiMercredi], LUNDI);
    const h830 = s.lignes[1];
    expect(h830.type === "heure" && h830.cellules[0]).toEqual({ rdvs: [], libre: null, ferme: false });
  });

  it("semaine à cheval sur l'année : du lundi 28 décembre au samedi 2 janvier", () => {
    const s = construireSemaineAgenda([], [lundiMercredi], "2026-12-28");
    expect(s.jours.map((j) => j.jour)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });
});

describe("liens", () => {
  it("lienAgenda omet médecin et RDV vides", () => {
    expect(lienAgenda({ date: LUNDI, vue: "jour", medecin: null, rdv: null })).toBe("/agenda?date=2026-12-07&vue=jour");
    expect(lienAgenda({ date: LUNDI, vue: "semaine", medecin: "m-bf", rdv: "r-1" })).toBe("/agenda?date=2026-12-07&vue=semaine&medecin=m-bf&rdv=r-1");
  });

  it("lienReservation : médecin seulement s'il est le seul libre", () => {
    expect(lienReservation({ debut: iso(LUNDI, "11:30"), medecinIds: ["m-bf"] })).toBe(
      "/rendez-vous/nouveau?medecin=m-bf&debut=2026-12-07T11%3A30%3A00.000Z",
    );
    expect(lienReservation({ debut: iso(LUNDI, "11:30"), medecinIds: ["m-bf", "m-km"] })).toBe("/rendez-vous/nouveau?debut=2026-12-07T11%3A30%3A00.000Z");
  });

  it("lienReservation : page de retour transmise", () => {
    expect(lienReservation({ debut: iso(LUNDI, "11:30"), medecinIds: ["m-bf"] }, "/agenda?date=2026-12-07&vue=jour")).toBe(
      "/rendez-vous/nouveau?medecin=m-bf&debut=2026-12-07T11%3A30%3A00.000Z&retour=%2Fagenda%3Fdate%3D2026-12-07%26vue%3Djour",
    );
  });
});
