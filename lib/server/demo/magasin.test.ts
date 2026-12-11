import { beforeEach, describe, expect, it } from "vitest";
import { AUDIT_DEMO, AUDIT_DEMO_HISTORIQUE, RDV_DEMO } from "@/lib/demo";
import {
  ajouterAudit,
  creerPatient,
  creerRendezVous,
  creneauOccupe,
  creerMedecin,
  lireMedecinParId,
  lireMedecins,
  modifierMedecin,
  rattacherFiche,
  enregistrerChangementStatut,
  lireAudit,
  lireChangementStatut,
  lirePatientParId,
  lirePatients,
  lireRendezVousDuPatient,
  lireRendezVous,
  lireRendezVousParId,
  modifierPatient,
  modifierRendezVous,
  oublierChangementStatut,
  type ChangementStatut,
} from "./magasin";

/*
 * Magasin de démonstration (lib/server/demo/magasin.ts) : copie de lib/demo.ts rangée sur globalThis.
 * Remis à neuf avant chaque test, comme au redémarrage du serveur.
 */
beforeEach(() => {
  delete (globalThis as Record<symbol, unknown>)[Symbol.for("clinirdv.magasin-demo")];
});

/** Un RDV planifié du lundi 7 décembre 2026 (données de démo). */
const unRdvPlanifie = () => {
  const rdv = lireRendezVous({ du: "2026-12-07", au: "2026-12-07" }).find((r) => r.statut === "Planifie");
  if (!rdv) throw new Error("Données de démo : aucun RDV planifié le 7 décembre 2026.");
  return rdv;
};

describe("modifierRendezVous : contrôle de version (409)", () => {
  it("bonne version → modification appliquée et nouvelle version", () => {
    const rdv = unRdvPlanifie();
    const resultat = modifierRendezVous(rdv.id, rdv.version, { statut: "Honore" });
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.rdv.statut).toBe("Honore");
    expect(resultat.rdv.version).not.toBe(rdv.version);
    expect(lireRendezVousParId(rdv.id)).toEqual(resultat.rdv);
  });

  it("version périmée → refus « version », RDV inchangé", () => {
    const rdv = unRdvPlanifie();
    expect(modifierRendezVous(rdv.id, "version-perimee", { statut: "Honore" })).toEqual({ ok: false, raison: "version" });
    expect(lireRendezVousParId(rdv.id)).toEqual(rdv);
  });

  it("deux postes avec la même version : le second est refusé", () => {
    const rdv = unRdvPlanifie();
    expect(modifierRendezVous(rdv.id, rdv.version, { statut: "Honore" }).ok).toBe(true);
    expect(modifierRendezVous(rdv.id, rdv.version, { statut: "Absent" })).toEqual({ ok: false, raison: "version" });
    expect(lireRendezVousParId(rdv.id)?.statut).toBe("Honore");
  });

  it("identifiant inconnu → refus « introuvable »", () => {
    expect(modifierRendezVous("rdv-inexistant", "v", { statut: "Honore" })).toEqual({ ok: false, raison: "introuvable" });
  });
});

describe("copies et isolement", () => {
  it("une lecture renvoie une copie : la modifier ne touche pas le magasin", () => {
    const rdv = unRdvPlanifie();
    rdv.statut = "Annule";
    rdv.patient.nom = "Modifié";
    expect(lireRendezVousParId(rdv.id)?.statut).toBe("Planifie");
    expect(lireRendezVousParId(rdv.id)?.patient.nom).not.toBe("Modifié");
  });

  it("les données sources (lib/demo.ts) restent intactes après une modification", () => {
    const rdv = unRdvPlanifie();
    modifierRendezVous(rdv.id, rdv.version, { statut: "Honore" });
    expect(RDV_DEMO.find((r) => r.id === rdv.id)?.statut).toBe("Planifie");
    expect(RDV_DEMO.find((r) => r.id === rdv.id)?.version).toBe(rdv.version);
  });

  it("le magasin est remis à neuf (comme au redémarrage du serveur)", () => {
    const rdv = unRdvPlanifie();
    modifierRendezVous(rdv.id, rdv.version, { statut: "Honore" });
    delete (globalThis as Record<symbol, unknown>)[Symbol.for("clinirdv.magasin-demo")];
    expect(lireRendezVousParId(rdv.id)?.statut).toBe("Planifie");
  });
});

describe("lireRendezVous", () => {
  it("bornes incluses, jours du fuseau d’Abidjan, tri par début", () => {
    const liste = lireRendezVous({ du: "2026-12-07", au: "2026-12-08" });
    expect(liste.length).toBeGreaterThan(0);
    expect(liste.every((r) => r.debut >= "2026-12-07T00:00:00" && r.debut < "2026-12-09T00:00:00")).toBe(true);
    expect(liste.some((r) => r.debut.startsWith("2026-12-07"))).toBe(true);
    expect(liste.some((r) => r.debut.startsWith("2026-12-08"))).toBe(true);
    expect(liste.map((r) => r.debut)).toEqual([...liste.map((r) => r.debut)].sort());
  });

  it("filtre par médecin", () => {
    const medecinId = unRdvPlanifie().medecin.id;
    const liste = lireRendezVous({ du: "2026-12-07", au: "2026-12-12", medecinId });
    expect(liste.length).toBeGreaterThan(0);
    expect(liste.every((r) => r.medecin.id === medecinId)).toBe(true);
  });

  it("plage sans RDV (dimanche) → liste vide", () => {
    expect(lireRendezVous({ du: "2026-12-13", au: "2026-12-13" })).toEqual([]);
  });
});

describe("creneauOccupe", () => {
  it("un autre RDV non annulé au même instant occupe le créneau", () => {
    const rdv = unRdvPlanifie();
    expect(creneauOccupe(rdv.medecin.id, rdv.debut, "autre-rdv")).toBe(true);
  });

  it("le RDV lui-même ne compte pas", () => {
    const rdv = unRdvPlanifie();
    expect(creneauOccupe(rdv.medecin.id, rdv.debut, rdv.id)).toBe(false);
  });

  it("un RDV annulé ne compte pas", () => {
    const rdv = unRdvPlanifie();
    modifierRendezVous(rdv.id, rdv.version, { statut: "Annule", motifAnnulation: "DemandePatient" });
    expect(creneauOccupe(rdv.medecin.id, rdv.debut, "autre-rdv")).toBe(false);
  });
});

describe("journal d’audit", () => {
  /** Entrée sans `id` ni `reference` (attribués par le magasin). */
  const entree = (date: string, action: string): Parameters<typeof ajouterAudit>[0] => ({
    utilisateur: { id: "u-ks", nomComplet: "Kouadio Serge", role: "Admin" },
    type: AUDIT_DEMO[0].type,
    action,
    entite: { type: AUDIT_DEMO[0].entite.type, id: null, libelle: "Test" },
    date,
  });

  it("ajout seul : numéro et référence attribués par le magasin", () => {
    const ajoutee = ajouterAudit(entree("2026-12-07T09:20:00Z", "Test"));
    const numero = AUDIT_DEMO.length + AUDIT_DEMO_HISTORIQUE.length + 1;
    expect(ajoutee.id).toBe(`a-d${numero}`);
    expect(ajoutee.reference).toBe(`AUD-20261207-D${String(numero).padStart(3, "0")}`);
    expect(lireAudit()).toHaveLength(numero);
  });

  it("du plus récent au plus ancien ; à date égale, la dernière entrée ajoutée en tête", () => {
    const date = "2027-01-01T08:00:00Z";
    ajouterAudit(entree(date, "Première"));
    ajouterAudit(entree(date, "Seconde"));
    expect(lireAudit().slice(0, 2).map((e) => e.action)).toEqual(["Seconde", "Première"]);
  });
});

describe("dernier changement de statut (restauration)", () => {
  const changement: ChangementStatut = {
    auteurId: "u-ya",
    faitLe: 1_000,
    versionApres: "v2",
    avant: { statut: "Planifie", motifAnnulation: null, commentaireAnnulation: null },
  };

  it("enregistré, lu en copie, puis oublié", () => {
    enregistrerChangementStatut("rdv-1", changement);
    const lu = lireChangementStatut("rdv-1");
    expect(lu).toEqual(changement);
    lu!.auteurId = "modifié";
    expect(lireChangementStatut("rdv-1")?.auteurId).toBe("u-ya");
    oublierChangementStatut("rdv-1");
    expect(lireChangementStatut("rdv-1")).toBeNull();
  });

  it("un nouveau changement remplace le précédent", () => {
    enregistrerChangementStatut("rdv-1", changement);
    enregistrerChangementStatut("rdv-1", { ...changement, versionApres: "v3" });
    expect(lireChangementStatut("rdv-1")?.versionApres).toBe("v3");
  });
});

describe("dossiers patients", () => {
  const donnees = {
    nom: "Yao",
    prenoms: "Ella",
    sexe: "Femme" as const,
    dateNaissance: "1990-06-12",
    telephone: "+2250102030405",
    adresse: null,
  };

  it("creerPatient : identifiant et n° de dossier suivants, auteur, instant, version", () => {
    const maintenant = new Date("2026-12-07T09:20:00Z");
    const p = creerPatient(donnees, "Yapi Adjoua", maintenant);
    expect(p).toMatchObject({ id: "p-713", numeroDossier: "P-00713", creePar: "Yapi Adjoua", creeLe: "2026-12-07T09:20:00.000Z", ...donnees });
    expect(p.version).toBeTruthy();
    expect(lirePatientParId("p-713")).toEqual(p);
    expect(creerPatient(donnees, "Yapi Adjoua", maintenant).numeroDossier).toBe("P-00714");
    expect(lirePatients()).toHaveLength(37);
  });

  it("modifierPatient : version contrôlée, nouvelle version, résumé recopié dans ses RDV", () => {
    const avant = lirePatientParId("p-412")!;
    const nouveau = { ...donnees, nom: "Kouassi", prenoms: "Aya Marie", telephone: "+2250505050505" };
    expect(modifierPatient("p-412", "perimee", nouveau)).toEqual({ ok: false, raison: "version" });
    const r = modifierPatient("p-412", avant.version, nouveau);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patient.version).not.toBe(avant.version);
    expect(r.patient.numeroDossier).toBe("P-00412");
    const rdvs = lireRendezVousDuPatient("p-412");
    expect(rdvs.length).toBeGreaterThan(0);
    for (const rdv of rdvs) expect(rdv.patient).toMatchObject({ prenoms: "Aya Marie", telephone: "+2250505050505" });
    // Le second poste, avec l'ancienne version, est refusé.
    expect(modifierPatient("p-412", avant.version, donnees)).toEqual({ ok: false, raison: "version" });
    expect(modifierPatient("p-inconnu", "v", donnees)).toEqual({ ok: false, raison: "introuvable" });
  });
});

describe("creerRendezVous", () => {
  it("RDV planifié, identifiant nouveau, résumés copiés, auteur, instant et version", () => {
    const patient = lirePatientParId("p-519")!;
    const maintenant = new Date("2026-12-07T09:20:00Z");
    const nombre = RDV_DEMO.length;
    const rdv = creerRendezVous(
      { debut: "2026-12-08T10:00:00.000Z", motif: "Suivi", precisions: null, rappelSms: true },
      {
        patient,
        medecin: { id: "m-np", nom: "N’Guessan", prenoms: "Paul", specialite: "Médecine générale" },
        fin: "2026-12-08T10:30:00.000Z",
        auteur: "Yapi Adjoua",
        maintenant,
      },
    );
    expect(rdv).toMatchObject({
      id: `r-c${nombre + 1}`,
      statut: "Planifie",
      debut: "2026-12-08T10:00:00.000Z",
      fin: "2026-12-08T10:30:00.000Z",
      motif: "Suivi",
      rappelSms: true,
      creePar: "Yapi Adjoua",
      creeLe: "2026-12-07T09:20:00.000Z",
      arriveLe: null,
    });
    expect(rdv.patient).toEqual({ id: "p-519", nom: "Konan", prenoms: "Affoué", telephone: patient.telephone, sexe: "Femme", dateNaissance: "1989-06-30" });
    expect(rdv.version).toBeTruthy();
    expect(lireRendezVousParId(rdv.id)).toEqual(rdv);
    expect(lireRendezVousDuPatient("p-519").map((r) => r.id)).toContain(rdv.id);
    // Une copie : modifier l'objet renvoyé ne touche pas le magasin.
    rdv.motif = "Autre";
    expect(lireRendezVousParId(rdv.id)?.motif).toBe("Suivi");
  });
});

describe("fiches médecins", () => {
  const donnees = {
    nom: "Ahoua",
    prenoms: "Jean",
    specialite: "Dermatologie",
    actif: true,
    dureeCreneau: 20,
    horaires: [{ jour: 2 as const, debut: "08:00", fin: "12:00" }],
    motifInactivite: null,
    dateRetour: null,
  };

  it("création : identifiant suivant, sans compte, versionnée", () => {
    const m = creerMedecin(donnees);
    expect(m).toMatchObject({ ...donnees, id: "m-101", utilisateurId: null });
    expect(m.version).toBeTruthy();
    expect(creerMedecin(donnees).id).toBe("m-102");
  });

  it("modification : version contrôlée, résumé recopié dans les RDV, aucun RDV annulé", () => {
    const avant = lireMedecinParId("m-km")!;
    const rdvs = lireRendezVous({ du: "2026-12-07", au: "2026-12-12", medecinId: "m-km" });
    expect(modifierMedecin("m-km", "perimee", { ...donnees })).toEqual({ ok: false, raison: "version" });
    expect(modifierMedecin("m-zz", avant.version, { ...donnees })).toEqual({ ok: false, raison: "introuvable" });
    const r = modifierMedecin("m-km", avant.version, { ...donnees, nom: "Koné-Diallo", actif: false, motifInactivite: "En congé", dateRetour: null });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.medecin.version).not.toBe(avant.version);
    expect(r.medecin.utilisateurId).toBe("u-km");
    const apres = lireRendezVous({ du: "2026-12-07", au: "2026-12-12", medecinId: "m-km" });
    expect(apres.map((x) => x.statut)).toEqual(rdvs.map((x) => x.statut));
    expect(apres.every((x) => x.medecin.nom === "Koné-Diallo")).toBe(true);
  });

  it("rattachement : une seule fiche par compte, détachement", () => {
    rattacherFiche("u-np", "m-kd");
    expect(lireMedecins().filter((m) => m.utilisateurId === "u-np").map((m) => m.id)).toEqual(["m-kd"]);
    rattacherFiche("u-np", null);
    expect(lireMedecins().some((m) => m.utilisateurId === "u-np")).toBe(false);
  });
});
