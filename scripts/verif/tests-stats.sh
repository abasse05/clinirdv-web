#!/usr/bin/env bash
# Tests 4d-1 : GET /api/statistiques/activite, en mode démo (AUTH_MODE=demo), horloge par défaut
# (DEMO_MAINTENANT vide : lundi 7 décembre 2026, 09h20). Voir scripts/verif/README.md.
# Seul mot de passe utilisé : celui des comptes de démonstration (lib/server/comptes-demo.ts).
B=${B:-http://localhost:3000}
MDP=${MOT_DE_PASSE_DEMO:-Palmiers2026!}
D=$(mktemp -d); OK=0; KO=0
trap 'rm -rf "$D"' EXIT
connexion() { curl -s -o /dev/null -w '%{http_code}' -c "$D/$1" -H "Origin: $B" -H 'Content-Type: application/json' \
  --data "{\"email\":\"$2\",\"motDePasse\":\"$MDP\"}" "$B/api/auth/connexion"; }
code() { curl -s -o "$D/corps" -w '%{http_code}' ${2:+-b "$D/$2"} "$B/api/statistiques/activite$1"; }
attendre() { local nom=$1 obtenu=$2 attendu=$3
  if [ "$obtenu" = "$attendu" ]; then OK=$((OK+1)); echo "OK  $nom"; else KO=$((KO+1)); echo "KO  $nom : $obtenu (attendu $attendu)"; fi; }
jq_() { python3 -I -c "import json,sys; d=json.load(open('$D/corps')); print($1)"; }

CONNEXIONS="$(connexion admin s.kouadio@lespalmiers.ci) $(connexion sec secretariat@lespalmiers.ci) $(connexion med n.paul@lespalmiers.ci)"
if [ "$CONNEXIONS" != "200 200 200" ]; then
  echo "Connexion des comptes de démo impossible sur $B (codes : $CONNEXIONS). Serveur lancé avec AUTH_MODE=demo ?" >&2
  exit 2
fi

# Semaine 50
attendre "semaine 200" "$(code '?periode=semaine&date=2026-12-07' admin)" 200
attendre "semaine plage" "$(jq_ 'd["du"]+" "+d["au"]')" "2026-12-07 2026-12-12"
attendre "semaine total/précédent" "$(jq_ 'd["total"],d["periodePrecedente"]')" "69 {'du': '2026-11-30', 'au': '2026-12-05', 'total': 61}"
attendre "semaine parStatut" "$(jq_ 'd["parStatut"]')" "{'Planifie': 55, 'Honore': 3, 'Annule': 9, 'Absent': 2}"
attendre "semaine aRenseigner" "$(jq_ 'd["aRenseigner"]')" 0
attendre "semaine parJour" "$(jq_ '[j["total"] for j in d["parJour"]]')" "[19, 15, 10, 16, 6, 3]"
attendre "semaine parHeure null" "$(jq_ 'd["parHeure"]')" None
attendre "semaine parMedecin" "$(jq_ '[(m["medecin"]["nom"],m["total"],m["annules"]) for m in d["parMedecin"]]')" "[('N’Guessan', 26, 3), ('Koné', 17, 2), ('Yao', 11, 1), ('Bamba', 9, 3), ('Kambiré', 6, 0)]"
attendre "semaine médecins" "$(jq_ 'd["medecins"]["actifs"],d["medecins"]["total"],[(i["medecin"]["nom"],i["motif"]) for i in d["medecins"]["inactifs"]]')" "5 6 [('Ehui', 'En congé jusqu’au lundi 14 décembre')]"
attendre "semaine nouveaux patients" "$(jq_ 'd["nouveauxPatients"]')" 3
attendre "date d'un samedi → même semaine" "$(code '?periode=semaine&date=2026-12-12' admin)/$(jq_ 'd["du"]+" "+str(d["total"])')" "200/2026-12-07 69"

# Jour (lundi 7)
attendre "jour 200" "$(code '?periode=jour&date=2026-12-07' admin)" 200
attendre "jour total/précédent" "$(jq_ 'd["total"],d["periodePrecedente"]')" "19 {'du': '2026-11-30', 'au': '2026-11-30', 'total': 13}"
attendre "jour parStatut" "$(jq_ 'd["parStatut"]')" "{'Planifie': 11, 'Honore': 3, 'Annule': 3, 'Absent': 2}"
attendre "jour parHeure" "$(jq_ '[(h["heure"],h["total"]) for h in d["parHeure"]]')" "[('08:00', 3), ('09:00', 4), ('10:00', 3), ('11:00', 2), ('12:00', 0), ('13:00', 0), ('14:00', 3), ('15:00', 2), ('16:00', 2)]"
attendre "jour somme parHeure = total" "$(jq_ 'sum(h["total"] for h in d["parHeure"])==d["total"]')" True
attendre "jour nouveaux patients" "$(jq_ 'd["nouveauxPatients"]')" 3
attendre "dimanche 200 et zéros" "$(code '?periode=jour&date=2026-12-13' admin)/$(jq_ 'd["total"],len(d["parJour"]),len(d["parHeure"])')" "200/0 0 9"

# Mois : décembre (totaux seulement, aucun pourcentage attendu) et novembre
attendre "décembre 200" "$(code '?periode=mois&date=2026-12-07' admin)" 200
attendre "décembre plage et totaux" "$(jq_ 'd["du"],d["au"],d["total"],d["periodePrecedente"]["du"],d["periodePrecedente"]["au"]')" "2026-12-01 2026-12-31 154 2026-11-01 2026-11-30"
echo "    (info) décembre : total $(jq_ 'd["total"]'), novembre (période précédente) : $(jq_ 'd["periodePrecedente"]["total"]')"
attendre "décembre parStatut" "$(jq_ 'd["parStatut"]')" "{'Planifie': 88, 'Honore': 38, 'Annule': 22, 'Absent': 6}"
attendre "novembre 200" "$(code '?periode=mois&date=2026-11-15' admin)" 200
attendre "novembre : octobre vide" "$(jq_ 'd["periodePrecedente"]')" "{'du': '2026-10-01', 'au': '2026-10-31', 'total': 0}"
attendre "novembre : aucun Planifié" "$(jq_ 'd["parStatut"]["Planifie"],d["aRenseigner"]')" "0 0"
echo "    (info) novembre : $(jq_ 'd["total"],d["parStatut"]')"

# Non-régression 4a : ?du&au
attendre "du/au 200" "$(code '?du=2026-12-07&au=2026-12-12' admin)/$(jq_ 'd["total"]')" "200/69"
attendre "du/au 32 jours → 400" "$(code '?du=2026-12-01&au=2027-01-01' admin)" 400
attendre "du > au → 400" "$(code '?du=2026-12-12&au=2026-12-07' admin)" 400
attendre "sans paramètre → 400" "$(code '' admin)" 400

# 400 de la forme période
attendre "periode=annee → 400" "$(code '?periode=annee&date=2026-12-07' admin)" 400
attendre "date=2026-02-30 → 400" "$(code '?periode=jour&date=2026-02-30' admin)" 400
attendre "date absente → 400" "$(code '?periode=semaine' admin)" 400
attendre "date seule → 400" "$(code '?date=2026-12-07' admin)" 400
attendre "periode + du → 400" "$(code '?periode=semaine&date=2026-12-07&du=2026-12-07' admin)" 400
attendre "400 en ProblemDetails" "$(code '?periode=annee&date=2026-12-07' admin) $(jq_ 'd["status"],d["title"]')" "400 400 Requête invalide"

# Droits
attendre "secrétaire → 403" "$(code '?periode=semaine&date=2026-12-07' sec)" 403
attendre "médecin → 403" "$(code '?periode=semaine&date=2026-12-07' med)" 403
attendre "sans cookie → 401" "$(code '?periode=semaine&date=2026-12-07')" 401
attendre "403 avant 400 (secrétaire, période invalide)" "$(code '?periode=annee' sec)" 403
attendre "Cache-Control no-store" "$(curl -s -o /dev/null -D - -b $D/admin "$B/api/statistiques/activite?periode=semaine&date=2026-12-07" | grep -i '^cache-control' | tr -d '\r' | tr 'A-Z' 'a-z')" "cache-control: no-store"

# Démo : dernière visite de p-205 toujours le 12 août (r-h001)
curl -s -o "$D/corps" -b $D/admin "$B/api/patients/p-205/historique"
attendre "p-205 dernière visite" "$(jq_ 'd["derniereVisite"]["rendezVousId"]')" r-h001

echo; echo "$OK OK, $KO KO"; [ $KO -eq 0 ]
