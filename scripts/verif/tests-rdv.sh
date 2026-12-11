#!/usr/bin/env bash
# Tests des routes de prise de RDV et de reprogrammation, en mode démo (AUTH_MODE=demo), horloge par défaut
# (DEMO_MAINTENANT vide : lundi 7 décembre 2026, 09h20). Voir scripts/verif/README.md.
#   POST  /api/rendez-vous                  (création, § 12 de docs/api/regles-rendez-vous.md)
#   GET   /api/rendez-vous/{id}             (lecture d'un RDV, § 14)
#   PATCH /api/rendez-vous/{id}/creneau     (reprogrammation, § 13)
#   POST  /api/rendez-vous/{id}/restauration → 409 `creneau-repris` (§ 10, test resté en attente depuis l'étape 4c)
# Le script crée, déplace et annule des RDV : à lancer sur un serveur fraîchement (re)démarré, après tests-stats.sh
# et tests-patients.sh. Seul mot de passe utilisé : celui des comptes de démonstration (lib/server/comptes-demo.ts).
B=${B:-http://localhost:3000}
MDP=${MOT_DE_PASSE_DEMO:-Palmiers2026!}
D=$(mktemp -d); OK=0; KO=0
trap 'rm -rf "$D"' EXIT
connexion() { curl -s -o /dev/null -w '%{http_code}' -c "$D/$1" -H "Origin: $B" -H 'Content-Type: application/json' \
  --data "{\"email\":\"$2\",\"motDePasse\":\"$MDP\"}" "$B/api/auth/connexion"; }
# get CHEMIN [COMPTE] : corps dans $D/corps, en-têtes dans $D/entetes, affiche le code HTTP.
get() { curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' ${2:+-b "$D/$2"} "$B$1"; }
# envoi METHODE CHEMIN COMPTE CORPS [EN-TÊTES curl…] : avec Origin et JSON.
envoi() { local m=$1 c=$2 compte=$3 corps=$4; shift 4
  curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' -X "$m" ${compte:+-b "$D/$compte"} -H "Origin: $B" -H 'Content-Type: application/json' "$@" --data "$corps" "$B$c"; }
entete() { grep -i "^$1:" "$D/entetes" | head -1 | cut -d' ' -f2- | tr -d '\r'; }
attendre() { local nom=$1 obtenu=$2 attendu=$3
  if [ "$obtenu" = "$attendu" ]; then OK=$((OK+1)); echo "OK  $nom"; else KO=$((KO+1)); echo "KO  $nom : $obtenu (attendu $attendu)"; fi; }
jq_() { python3 -I -c "import json,sys; d=json.load(open('$D/corps')); print($1)"; }
# rdv PATIENT MEDECIN DEBUT [MOTIF] : corps JSON d'une création.
rdv() { echo "{\"patientId\":\"$1\",\"medecinId\":\"$2\",\"debut\":\"$3\",\"motif\":\"${4:-Consultation}\",\"rappelSms\":true}"; }
creer() { envoi POST /api/rendez-vous sec "$(rdv "$@")"; }
# Version d'un RDV (lecture par la secrétaire).
version() { get "/api/rendez-vous/$1" sec >/dev/null; jq_ 'd["version"]'; }

CONNEXIONS="$(connexion admin s.kouadio@lespalmiers.ci) $(connexion sec secretariat@lespalmiers.ci) $(connexion med n.paul@lespalmiers.ci)"
if [ "$CONNEXIONS" != "200 200 200" ]; then
  echo "Connexion des comptes de démo impossible sur $B (codes : $CONNEXIONS). Serveur lancé avec AUTH_MODE=demo ?" >&2
  exit 2
fi

# ---------------------------------------------------------------- Création : accès et validation (§ 12)
attendre "création sans cookie → 401" "$(envoi POST /api/rendez-vous '' "$(rdv p-519 m-np 2026-12-08T10:30:00Z)")" 401
attendre "création par le médecin → 403" "$(envoi POST /api/rendez-vous med "$(rdv p-519 m-np 2026-12-08T10:30:00Z)")" 403
attendre "création sans Origin → 403" "$(curl -s -o /dev/null -w '%{http_code}' -b "$D/sec" -H 'Content-Type: application/json' --data "$(rdv p-519 m-np 2026-12-08T10:30:00Z)" "$B/api/rendez-vous")" 403
attendre "corps non JSON → 400" "$(envoi POST /api/rendez-vous sec 'pas du json')" 400
attendre "motif vide, début mal formé → 400 par champ" \
  "$(envoi POST /api/rendez-vous sec '{"patientId":"p-519","medecinId":"m-np","debut":"2026-12-08 10:30","motif":" "}')/$(jq_ 'sorted(d["errors"])')" "400/['debut', 'motif']"
attendre "motif de 121 caractères → 400" "$(creer p-519 m-np 2026-12-08T10:30:00Z "$(printf 'a%.0s' $(seq 121))")" 400
attendre "rappelSms non booléen → 400" "$(envoi POST /api/rendez-vous sec '{"patientId":"p-519","medecinId":"m-np","debut":"2026-12-08T10:30:00Z","motif":"Suivi","rappelSms":"oui"}')" 400
attendre "patient inconnu → 400" "$(creer p-999 m-np 2026-12-08T10:30:00Z)/$(jq_ 'list(d["errors"])')" "400/['patientId']"
attendre "médecin inconnu → 400" "$(creer p-519 m-zz 2026-12-08T10:30:00Z)/$(jq_ 'list(d["errors"])')" "400/['medecinId']"

# ---------------------------------------------------------------- Création : créneau impossible (422)
raison() { creer "$@" >/dev/null; echo "$(jq_ 'd["status"],d["type"].rsplit(":",1)[1],d["raison"]')"; }
attendre "créneau en cours (lundi 09h00) → creneau-passe" "$(raison p-519 m-np 2026-12-07T09:00:00Z)" "422 creneau-invalide creneau-passe"
attendre "début = maintenant (09h20) → creneau-passe" "$(raison p-519 m-np 2026-12-07T09:20:00Z)" "422 creneau-invalide creneau-passe"
attendre "dimanche → creneau-dimanche" "$(raison p-519 m-np 2026-12-13T10:00:00Z)" "422 creneau-invalide creneau-dimanche"
attendre "91ᵉ jour (lundi 8 mars 2027) → creneau-trop-loin" "$(raison p-519 m-km 2027-03-08T08:00:00Z)" "422 creneau-invalide creneau-trop-loin"
attendre "pause (mardi 12h00) → creneau-hors-horaires" "$(raison p-519 m-np 2026-12-08T12:00:00Z)" "422 creneau-invalide creneau-hors-horaires"
attendre "mal aligné (mardi 10h15) → creneau-hors-horaires" "$(raison p-519 m-np 2026-12-08T10:15:00Z)" "422 creneau-invalide creneau-hors-horaires"
attendre "lundi 16h00 (fin à 16h) → creneau-hors-horaires" "$(raison p-519 m-np 2026-12-07T16:00:00Z)" "422 creneau-invalide creneau-hors-horaires"
attendre "médecin inactif → medecin-inactif" "$(raison p-519 m-ec 2026-12-08T10:30:00Z)" "422 creneau-invalide medecin-inactif"
attendre "422 : phrase prête à afficher" "$(jq_ 'd["detail"]')" "Ce médecin ne consulte pas en ce moment : choisissez un autre médecin."

# ---------------------------------------------------------------- Création : occupation (409)
attendre "créneau pris (mardi 10h00, r-g063) → 409 creneau-pris" "$(creer p-519 m-np 2026-12-08T10:00:00Z)/$(jq_ 'd["type"]')" "409/urn:clinirdv:probleme:creneau-pris"
attendre "  3 prochains créneaux libres (11h30 pris, 14h00 annulé donc libre)" "$(jq_ '[c["debut"][11:16] for c in d["creneauxProposes"]]')" "['10:30', '11:00', '14:00']"
attendre "  propositions complètes (fin, disponible)" "$(jq_ 'd["creneauxProposes"][0]')" "{'debut': '2026-12-08T10:30:00.000Z', 'fin': '2026-12-08T11:00:00.000Z', 'disponible': True}"
get '/api/audit?taille=1' admin >/dev/null
attendre "  journal : conflit de créneau" "$(jq_ 'd["items"][0]["type"],d["items"][0]["action"],d["items"][0]["entite"]["libelle"]')" "Conflit Conflit de créneau mar. 8 déc. 10h00 déjà pris · Dr N’Guessan Paul"
attendre "patiente déjà attendue (Kouamé, mardi 08h00 avec un autre médecin) → 409" \
  "$(creer p-701 m-km 2026-12-08T08:00:00Z)/$(jq_ 'd["type"]')" "409/urn:clinirdv:probleme:patient-indisponible"
attendre "  sans donnée patient" "$(jq_ 'd["detail"]')" "Ce patient a déjà un rendez-vous qui chevauche ce créneau."

# ---------------------------------------------------------------- Création réussie (201)
attendre "création (Gnagne Christelle, mardi 10h30) → 201" "$(creer p-608 m-np 2026-12-08T10:30:00Z Suivi)" 201
ID=$(jq_ 'd["id"]'); V=$(jq_ 'd["version"]')
attendre "  ETag = version, Location" "$(entete etag) $(entete location)" "\"$V\" /api/rendez-vous/$ID"
attendre "  fin = début + 30 min, planifié, pris par la session, SMS enregistré" \
  "$(jq_ 'd["fin"],d["statut"],d["creePar"],d["rappelSms"],d["motif"],d["arriveLe"]')" "2026-12-08T11:00:00.000Z Planifie Yapi Adjoua True Suivi None"
attendre "  Cache-Control no-store" "$(entete cache-control)" "no-store"
get '/api/audit?taille=1' admin >/dev/null
attendre "  journal : création de RDV" "$(jq_ 'd["items"][0]["type"],d["items"][0]["action"],d["items"][0]["entite"]["libelle"]')" "Creation Création de RDV Gnagne Christelle · mar. 8 déc. 10h30"
attendre "  journal : créneau, médecin, rappel SMS" \
  "$(jq_ '[(c["libelle"],c["apres"]) for c in d["items"][0]["changements"] if c["champ"] in ("creneau","rappelSms")]')" \
  "[('Créneau', 'mar. 8 déc. 10h30 – 11h00'), ('Rappel SMS demandé', 'Oui')]"
attendre "même créneau à nouveau → 409 creneau-pris" "$(creer p-144 m-np 2026-12-08T10:30:00Z)" 409
attendre "même patient, RDV bout à bout (11h00) → 201" "$(creer p-608 m-np 2026-12-08T11:00:00Z)" 201
ID_11H=$(jq_ 'd["id"]')
attendre "90ᵉ jour (samedi 6 mars 2027, Dr Koné) → 201" "$(creer p-412 m-km 2027-03-06T08:00:00Z)" 201

# ---------------------------------------------------------------- Lecture d'un RDV (§ 14)
attendre "lecture du RDV créé → 200 + ETag" "$(get "/api/rendez-vous/$ID" sec) $(entete etag)" "200 \"$V\""
attendre "lecture par le médecin concerné → 200" "$(get "/api/rendez-vous/$ID" med)" 200
attendre "lecture d'un RDV d'un confrère par le médecin → 403" "$(get /api/rendez-vous/r-g080 med)" 403
attendre "lecture sans cookie → 401" "$(get "/api/rendez-vous/$ID")" 401
attendre "lecture inconnue → 404" "$(get /api/rendez-vous/r-inconnu sec)" 404
attendre "lecture id invalide → 400" "$(get /api/rendez-vous/r.1 sec)" 400

# ---------------------------------------------------------------- Reprogrammation (§ 13)
deplacer() { local id=$1 v=$2 debut=$3 compte=${4:-sec}; envoi PATCH "/api/rendez-vous/$id/creneau" "$compte" "{\"debut\":\"$debut\"}" -H "If-Match: \"$v\""; }
attendre "sans If-Match → 400" "$(envoi PATCH "/api/rendez-vous/$ID/creneau" sec '{"debut":"2026-12-09T09:30:00Z"}')" 400
attendre "par le médecin → 403" "$(deplacer "$ID" "$V" 2026-12-09T09:30:00Z med)" 403
attendre "RDV inconnu → 404" "$(deplacer r-inconnu "$V" 2026-12-09T09:30:00Z)" 404
attendre "début manquant → 400" "$(envoi PATCH "/api/rendez-vous/$ID/creneau" sec '{}' -H "If-Match: \"$V\"")" 400
attendre "version périmée → 409 version-perimee" "$(deplacer "$ID" perimee 2026-12-09T09:30:00Z)/$(jq_ 'd["type"]')" "409/urn:clinirdv:probleme:version-perimee"
attendre "même créneau → 422 creneau-identique" "$(deplacer "$ID" "$V" 2026-12-08T10:30:00Z)/$(jq_ 'd["raison"]')" "422/creneau-identique"
attendre "pause → 422 creneau-hors-horaires" "$(deplacer "$ID" "$V" 2026-12-08T13:00:00Z)/$(jq_ 'd["raison"]')" "422/creneau-hors-horaires"
attendre "passé → 422 creneau-passe" "$(deplacer "$ID" "$V" 2026-12-07T08:30:00Z)/$(jq_ 'd["raison"]')" "422/creneau-passe"
attendre "créneau pris (mardi 11h30, r-g064) → 409 creneau-pris" "$(deplacer "$ID" "$V" 2026-12-08T11:30:00Z)/$(jq_ 'd["type"]')" "409/urn:clinirdv:probleme:creneau-pris"
attendre "  propositions sans le créneau actuel du RDV (10h30)" "$(jq_ '[c["debut"][11:16] for c in d["creneauxProposes"]]')" "['14:00', '15:00', '15:30']"
attendre "même patiente chez le Dr Koné mercredi 09h00 → 201" "$(creer p-608 m-km 2026-12-09T09:00:00Z)" 201
attendre "déplacement sur ce même horaire → 409 patient-indisponible" "$(deplacer "$ID" "$V" 2026-12-09T09:00:00Z)/$(jq_ 'd["type"]')" "409/urn:clinirdv:probleme:patient-indisponible"
attendre "déplacement sur son propre RDV bout à bout (11h00) → 409 creneau-pris" "$(deplacer "$ID" "$V" 2026-12-08T11:00:00Z)" 409
attendre "RDV honoré → 409 statut-non-planifie" "$(deplacer r-0701 "$(version r-0701)" 2026-12-09T09:30:00Z)/$(jq_ 'd["raison"]')" "409/statut-non-planifie"
V708=$(version r-0708)
envoi POST /api/rendez-vous/r-0708/arrivee sec '' -H "If-Match: \"$V708\"" >/dev/null; V708=$(jq_ 'd["version"]')
attendre "patient arrivé (r-0708) → 409 patient-arrive" "$(deplacer r-0708 "$V708" 2026-12-09T09:30:00Z)/$(jq_ 'd["raison"]')" "409/patient-arrive"

attendre "déplacement (mercredi 09h30) → 200" "$(deplacer "$ID" "$V" 2026-12-09T09:30:00Z)" 200
V2=$(jq_ 'd["version"]')
attendre "  même id, nouvelle version, ETag" "$(jq_ 'd["id"]') $( [ "$V2" != "$V" ] && echo nouvelle ) $(entete etag)" "$ID nouvelle \"$V2\""
attendre "  début, fin, médecin, patient, motif" "$(jq_ 'd["debut"],d["fin"],d["medecin"]["id"],d["patient"]["id"],d["motif"],d["statut"]')" "2026-12-09T09:30:00.000Z 2026-12-09T10:00:00.000Z m-np p-608 Suivi Planifie"
get '/api/audit?taille=1' admin >/dev/null
attendre "  journal : avant → après" \
  "$(jq_ 'd["items"][0]["type"],d["items"][0]["action"],[(c["avant"],c["apres"]) for c in d["items"][0]["changements"]]')" \
  "Modification Reprogrammation de RDV [('mar. 8 déc. 10h30 – 11h00', 'mer. 9 déc. 09h30 – 10h00')]"
attendre "ancienne version après déplacement → 409" "$(deplacer "$ID" "$V" 2026-12-09T11:00:00Z)/$(jq_ 'd["type"]')" "409/urn:clinirdv:probleme:version-perimee"
attendre "l'ancien créneau (mardi 10h30) est libre → 201" "$(creer p-144 m-np 2026-12-08T10:30:00Z)" 201
attendre "Admin peut reprogrammer → 200" "$(deplacer "$ID_11H" "$(version "$ID_11H")" 2026-12-09T11:00:00Z admin)" 200

# ---------------------------------------------------------------- Restauration : créneau repris (§ 10)
V086=$(version r-g086)
attendre "annulation de r-g086 (jeudi 10h00) → 200" \
  "$(envoi POST /api/rendez-vous/r-g086/annulation sec '{"motif":"DemandePatient","prevenirPatient":false}' -H "If-Match: \"$V086\"")" 200
V086=$(jq_ 'd["version"]')
attendre "son créneau repris par un autre RDV → 201" "$(creer p-621 m-np 2026-12-10T10:00:00Z)" 201
attendre "restauration de l'annulation → 409 creneau-repris" \
  "$(envoi POST /api/rendez-vous/r-g086/restauration sec '' -H "If-Match: \"$V086\"")/$(jq_ 'd["type"],d["raison"]')" \
  "409/urn:clinirdv:probleme:etat-incompatible creneau-repris"
attendre "  phrase prête à afficher" "$(jq_ 'd["detail"]')" "Ce créneau a été repris par un autre rendez-vous : l’annulation ne peut plus être retirée."
attendre "  le RDV reste annulé" "$(get /api/rendez-vous/r-g086 sec)/$(jq_ 'd["statut"]')" "200/Annule"

echo
echo "$OK OK, $KO KO"
[ "$KO" -eq 0 ]
