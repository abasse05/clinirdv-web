/*
 * Tests des fonctions pures de la vue d'ensemble Admin (4d-1) : evolution, taux, formats, périodes, semaine ISO.
 * Sans serveur ni dépendance de test : `node_modules/.bin/jiti scripts/verif/purs.ts`. Voir scripts/verif/README.md.
 */
import { evolution, tauxAnnulation, objectifDepasse, regrouperParSemaine } from "../../lib/statistiques";
import { formatVariation, formatPourcentage, formatPeriode, formatPeriodeComparaison, formatPlageJours, formatBarreJour, formatBarreHeure, formatBarreSemaine } from "../../lib/format";
import { plagePeriode, decalerPeriode, lirePeriode } from "../../lib/periodes";
import { numeroSemaine } from "../../lib/horloge";
let ok = 0, ko = 0;
const eq = (nom: string, a: unknown, b: unknown) => { const r = JSON.stringify(a) === JSON.stringify(b); if (r) ok++; else ko++; console.log(r ? "OK " : "KO ", nom, r ? "" : `=> ${JSON.stringify(a)} attendu ${JSON.stringify(b)}`); };
const A = "2026-12-07";
const st = (du: string, au: string, total: number, prec: number) => ({ du, au, total, periodePrecedente: { du: "", au: "", total: prec } });
// evolution
eq("décembre (en cours) → mois-en-cours", evolution(st("2026-12-01", "2026-12-31", 154, 250), "mois", A), { etat: "mois-en-cours" });
eq("novembre (passé, octobre vide) → aucun-precedent", evolution(st("2026-11-01", "2026-11-30", 222, 0), "mois", A), { etat: "aucun-precedent" });
eq("janvier 2027 → mois-a-venir", evolution(st("2027-01-01", "2027-01-31", 0, 154), "mois", A), { etat: "mois-a-venir" });
const syn = evolution(st("2026-11-01", "2026-11-30", 220, 200), "mois", A);
eq("mois passé, précédent non vide → +10 %", syn.etat === "variation" ? formatVariation(syn.valeur) : syn, "+10 %");
eq("dernier jour du mois = aujourd'hui → mois-en-cours", evolution(st("2026-12-01", "2026-12-31", 1, 1), "mois", "2026-12-31"), { etat: "mois-en-cours" });
eq("lendemain de fin de mois → variation", evolution(st("2026-12-01", "2026-12-31", 2, 1), "mois", "2027-01-01").etat, "variation");
const s50 = evolution(st("2026-12-07", "2026-12-12", 69, 61), "semaine", A);
eq("semaine 50 → +13 %", s50.etat === "variation" ? formatVariation(s50.valeur) : s50, "+13 %");
const j7 = evolution(st(A, A, 19, 13), "jour", A);
eq("jour 7 → +46 %", j7.etat === "variation" ? formatVariation(j7.valeur) : j7, "+46 %");
eq("semaine précédente vide → aucun-precedent", evolution(st("2026-11-23", "2026-11-28", 5, 0), "semaine", A), { etat: "aucun-precedent" });
// formats
eq("variation −5 %", formatVariation(-0.05), "−5 %");
eq("variation stable", formatVariation(0.004), "stable");
eq("variation 1085", formatVariation(10.846), "+1 085 %");
eq("taux 9/69", formatPourcentage(tauxAnnulation({ total: 69, parStatut: { Planifie: 55, Honore: 3, Annule: 9, Absent: 2 } })!), "13,0 %");
eq("taux 6/68 (maquette)", formatPourcentage(6 / 68), "8,8 %");
eq("taux total 0", tauxAnnulation({ total: 0, parStatut: { Planifie: 0, Honore: 0, Annule: 0, Absent: 0 } }), null);
eq("objectif 13 % dépassé", objectifDepasse(0.13), true);
eq("objectif 8,8 % tenu", objectifDepasse(0.088), false);
eq("objectif 10 % pile dépassé", objectifDepasse(0.1), true);
eq("periode semaine long", formatPeriode("semaine", { du: A, au: "2026-12-12" }), "Semaine 50 · du 7 au 12 décembre 2026");
eq("periode semaine court", formatPeriode("semaine", { du: A, au: "2026-12-12" }, "court"), "Semaine du 7 au 12 décembre");
eq("periode semaine à cheval", formatPeriode("semaine", plagePeriode("semaine", "2026-12-01")), "Semaine 49 · du 30 novembre au 5 décembre 2026");
eq("periode semaine 2027", formatPeriode("semaine", plagePeriode("semaine", "2026-12-30")), "Semaine 53 · du 28 décembre 2026 au 2 janvier 2027");
eq("periode jour", formatPeriode("jour", { du: A, au: A }), "Lundi 7 décembre 2026");
eq("periode mois", formatPeriode("mois", plagePeriode("mois", A)), "Décembre 2026");
eq("1er", formatPlageJours("2026-12-01", "2026-12-05"), "du 1er au 5 décembre 2026");
eq("comparaison semaine", formatPeriodeComparaison("semaine", { du: "2026-11-30" }), "semaine 49");
eq("comparaison jour", formatPeriodeComparaison("jour", { du: "2026-11-30" }), "lundi 30 novembre");
eq("comparaison mois", formatPeriodeComparaison("mois", { du: "2026-11-01" }), "novembre 2026");
eq("barre jour", formatBarreJour("2026-12-07"), { libelle: "Lun 7", court: "lun", long: "lundi 7 décembre" });
eq("barre heure 8h", formatBarreHeure("08:00").court, "8h");
eq("barre heure", formatBarreHeure("16:00"), { libelle: "16h", court: "16h", long: "de 16h à 17h" });
eq("barre semaine", formatBarreSemaine(49, "2026-12-01", "2026-12-05"), { libelle: "S49", long: "semaine 49, du 1er au 5 décembre" });
// périodes
eq("plage mois déc", plagePeriode("mois", A), { du: "2026-12-01", au: "2026-12-31" });
eq("plage mois fév", plagePeriode("mois", "2028-02-10"), { du: "2028-02-01", au: "2028-02-29" });
eq("plage semaine depuis samedi", plagePeriode("semaine", "2026-12-12"), { du: A, au: "2026-12-12" });
eq("plage semaine depuis dimanche", plagePeriode("semaine", "2026-12-13"), { du: A, au: "2026-12-12" });
eq("jour précédent lundi → samedi", decalerPeriode("jour", A, -1), "2026-12-05");
eq("jour suivant samedi → lundi", decalerPeriode("jour", "2026-12-12", 1), "2026-12-14");
eq("mois précédent", decalerPeriode("mois", "2026-03-31", -1), "2026-02-01");
eq("semaine suivante", decalerPeriode("semaine", A, 1), "2026-12-14");
eq("lirePeriode inconnue", lirePeriode("annee"), null);
eq("semaine ISO 7 déc 2026", numeroSemaine(A), 50);
eq("semaine ISO 1er janv 2026 (jeudi)", numeroSemaine("2026-01-01"), 1);
eq("semaine ISO 1er janv 2027 (vendredi)", numeroSemaine("2027-01-01"), 53);
eq("semaine ISO 29 déc 2025", numeroSemaine("2025-12-29"), 1);
const parJourDec = [["01",8],["02",9],["03",11],["04",13],["05",7],["07",19],["08",15],["09",10],["10",16],["11",6],["12",3],["14",10],["15",4],["16",5],["17",9],["18",6],["19",3],["21",0],["22",0],["23",0],["24",0],["25",0],["26",0],["28",0],["29",0],["30",0],["31",0]].map(([d, t]) => ({ jour: `2026-12-${d}`, total: t as number }));
eq("regrouperParSemaine décembre", regrouperParSemaine(parJourDec).map((s) => [s.numero, s.du, s.au, s.total]), [[49,"2026-12-01","2026-12-05",48],[50,"2026-12-07","2026-12-12",69],[51,"2026-12-14","2026-12-19",37],[52,"2026-12-21","2026-12-26",0],[53,"2026-12-28","2026-12-31",0]]);
console.log(`\n${ok} OK, ${ko} KO`);
process.exit(ko ? 1 : 0);
