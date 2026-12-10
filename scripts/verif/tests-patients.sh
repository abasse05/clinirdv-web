#!/usr/bin/env bash
# Tests des routes /api/patients (liste, fiche, création, modification), en mode démo (AUTH_MODE=demo),
# horloge par défaut (DEMO_MAINTENANT vide : lundi 7 décembre 2026, 09h20). Voir scripts/verif/README.md.
# Le script crée et modifie des dossiers : à lancer sur un serveur fraîchement (re)démarré, après tests-stats.sh.
# Seul mot de passe utilisé : celui des comptes de démonstration (lib/server/comptes-demo.ts).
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
  curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' -X "$m" -b "$D/$compte" -H "Origin: $B" -H 'Content-Type: application/json' "$@" --data "$corps" "$B$c"; }
entete() { grep -i "^$1:" "$D/entetes" | head -1 | cut -d' ' -f2- | tr -d '\r'; }
attendre() { local nom=$1 obtenu=$2 attendu=$3
  if [ "$obtenu" = "$attendu" ]; then OK=$((OK+1)); echo "OK  $nom"; else KO=$((KO+1)); echo "KO  $nom : $obtenu (attendu $attendu)"; fi; }
jq_() { python3 -I -c "import json,sys; d=json.load(open('$D/corps')); print($1)"; }

CONNEXIONS="$(connexion admin s.kouadio@lespalmiers.ci) $(connexion sec secretariat@lespalmiers.ci) $(connexion med n.paul@lespalmiers.ci)"
if [ "$CONNEXIONS" != "200 200 200" ]; then
  echo "Connexion des comptes de démo impossible sur $B (codes : $CONNEXIONS). Serveur lancé avec AUTH_MODE=demo ?" >&2
  exit 2
fi

# ---------------------------------------------------------------- Liste et recherche (§ 1)
attendre "liste sans cookie → 401" "$(get '/api/patients')" 401
attendre "liste secrétaire 200" "$(get '/api/patients' sec)" 200
attendre "liste : totaux, page 1 de 20" "$(jq_ 'd["total"],d["totalDossiers"],d["nouveauxCeMois"],d["page"],d["taillePage"],len(d["items"])')" "35 35 7 1 20 20"
attendre "liste : tri par nom puis prénoms" "$(jq_ '[p["nom"] for p in d["items"][:4]]')" "['Adou', 'Aka', 'Amani', 'Assi']"
attendre "liste : Cache-Control no-store" "$(entete cache-control)" "no-store"
attendre "page 2 : 15 patients" "$(get '/api/patients?page=2' sec)/$(jq_ 'len(d["items"])')" "200/15"
attendre "repères de p-412 (dernier honoré, prochain planifié)" \
  "$(get '/api/patients?q=Kouassi%20Aya' sec)/$(jq_ '[(p["id"],p["dernierRdv"] and p["dernierRdv"]["statut"],p["prochainRdv"] is not None) for p in d["items"] if p["id"]=="p-412"]')" \
  "200/[('p-412', 'Honore', True)]"
attendre "recherche « kou » : début de mot, nom ou prénoms" "$(get '/api/patients?q=kou' sec)/$(jq_ 'sorted(p["id"] for p in d["items"])')" "200/['p-412', 'p-662', 'p-701', 'p-711', 'p-712']"
attendre "recherche sans accent ni apostrophe « nguess affoue »" "$(get '/api/patients?q=nguess%20affoue' sec)/$(jq_ '[p["id"] for p in d["items"]]')" "200/['p-711']"
attendre "recherche par téléphone « 07 08 12 »" "$(get '/api/patients?q=07%2008%2012' sec)/$(jq_ '[p["id"] for p in d["items"]]')" "200/['p-412']"
attendre "recherche « +225 07 47 90 »" "$(get '/api/patients?q=%2B225%2007%2047%2090' sec)/$(jq_ '[p["id"] for p in d["items"]]')" "200/['p-087']"
attendre "sans résultat : total 0, totalDossiers 35" "$(get '/api/patients?q=07%2099%2000' sec)/$(jq_ 'd["total"],d["totalDossiers"],d["items"]')" "200/0 35 []"
attendre "q de 101 caractères → 400" "$(get "/api/patients?q=$(printf 'a%.0s' $(seq 101))" sec)" 400
attendre "page=0 → 400" "$(get '/api/patients?page=0' sec)" 400
attendre "taille=51 → 400" "$(get '/api/patients?taille=51' sec)" 400
attendre "400 en ProblemDetails" "$(get '/api/patients?taille=x' sec) $(jq_ 'd["status"],d["title"]')" "400 400 Requête invalide"

# Médecin : ses seuls patients
get '/api/patients?taille=50' admin >/dev/null; python3 -I -c "import json; print('\n'.join(p['id'] for p in json.load(open('$D/corps'))['items']))" > "$D/tous"
get '/api/patients?taille=50' med >/dev/null; python3 -I -c "import json; print('\n'.join(p['id'] for p in json.load(open('$D/corps'))['items']))" > "$D/miens"
attendre "médecin : moins de dossiers, totaux cohérents" "$(jq_ '0 < d["totalDossiers"] < 35 and d["total"] == d["totalDossiers"] == len(d["items"])')" True
AUTRE=$(grep -vxF -f "$D/miens" "$D/tous" | head -1)
MIEN=$(head -1 "$D/miens")
echo "    (info) médecin : $(wc -l < "$D/miens") patients ; patient d'un confrère : $AUTRE"

# ---------------------------------------------------------------- Fiche (§ 2)
attendre "fiche p-412 200" "$(get '/api/patients/p-412' sec)" 200
attendre "fiche : ETag = version" "$(entete etag)" "\"$(jq_ 'd["version"]')\""
attendre "fiche : champs" "$(jq_ 'd["numeroDossier"],d["telephone"],d["adresse"]')" "P-00412 +2250708123456 Cocody Angré, 8ᵉ tranche, Abidjan"
attendre "fiche id invalide → 400" "$(get '/api/patients/p.412' sec)" 400
attendre "fiche inconnue → 404" "$(get '/api/patients/p-99999' sec)" 404
attendre "fiche sans cookie → 401" "$(get '/api/patients/p-412')" 401
attendre "médecin : son patient 200" "$(get "/api/patients/$MIEN" med)" 200
attendre "médecin : patient d'un confrère → 403" "$(get "/api/patients/$AUTRE" med)" 403

# ---------------------------------------------------------------- Création (§ 3 et 4)
NOUVEAU='{"nom":"Yao","prenoms":"Prisca Ella","sexe":"Femme","dateNaissance":"1990-06-12","telephone":"+2250102030405","adresse":"Cocody Angré"}'
attendre "création médecin → 403" "$(envoi POST /api/patients med "$NOUVEAU")" 403
attendre "création sans Origin → 403" "$(curl -s -o /dev/null -w '%{http_code}' -b "$D/sec" -H 'Content-Type: application/json' --data "$NOUVEAU" "$B/api/patients")" 403
attendre "création corps non JSON → 400" "$(envoi POST /api/patients sec 'pas du json')" 400
attendre "création : 11 chiffres → 400 telephone" \
  "$(envoi POST /api/patients sec '{"nom":"Yao","prenoms":"Ella","sexe":"Femme","dateNaissance":"1990-06-12","telephone":"07 08 12 34 567"}') $(jq_ 'd["errors"]["telephone"][0]')" \
  "400 Le numéro doit comporter 10 chiffres."
attendre "création : champs manquants → 400, erreurs par champ" \
  "$(envoi POST /api/patients sec '{}') $(jq_ 'sorted(d["errors"])')" \
  "400 ['dateNaissance', 'nom', 'prenoms', 'sexe', 'telephone']"
attendre "création : date future → 400" "$(envoi POST /api/patients sec '{"nom":"Yao","prenoms":"Ella","sexe":"Femme","dateNaissance":"2026-12-08","telephone":"0102030405"}')" 400
attendre "création : doublonsConfirmes invalide → 400" "$(envoi POST /api/patients sec '{"nom":"Yao","prenoms":"Ella","sexe":"Femme","dateNaissance":"1990-06-12","telephone":"0102030405","doublonsConfirmes":"p-412"}')" 400

DOUBLON='{"nom":"KOUASSI","prenoms":"aya","sexe":"Femme","dateNaissance":"1981-03-14","telephone":"+2250505050505"'
attendre "doublon d'identité → 409 doublon-possible" "$(envoi POST /api/patients sec "$DOUBLON}") $(jq_ 'd["type"]')" "409 urn:clinirdv:probleme:doublon-possible"
attendre "doublon : patient et motif" "$(jq_ '[(x["id"],x["motifs"]) for x in d["doublons"]]')" "[('p-412', ['identite'])]"
attendre "doublon : ni adresse ni version" "$(jq_ '"adresse" in d["doublons"][0] or "version" in d["doublons"][0]')" False
attendre "doublon de téléphone (autre forme) → 409" "$(envoi POST /api/patients sec '{"nom":"Zadi","prenoms":"Paul","sexe":"Homme","dateNaissance":"1980-01-01","telephone":"07 47 90 11 23"}') $(jq_ '[(x["id"],x["motifs"]) for x in d["doublons"]]')" "409 [('p-087', ['telephone'])]"
attendre "confirmation incomplète → 409" "$(envoi POST /api/patients sec "$DOUBLON,\"doublonsConfirmes\":[\"p-087\"]}")" 409
attendre "« Créer quand même » → 201" "$(envoi POST /api/patients sec "$DOUBLON,\"doublonsConfirmes\":[\"p-412\"]}")" 201
DOUBLE=$(jq_ 'd["id"]'); V_DOUBLE=$(jq_ 'd["version"]')
attendre "créé : nom tel que saisi, téléphone E.164, n° de dossier" "$(jq_ 'd["nom"],d["telephone"],d["numeroDossier"],d["creePar"]')" "KOUASSI +2250505050505 P-00713 Yapi Adjoua"
attendre "créé : Location et ETag" "$(entete location) $(entete etag)" "/api/patients/$DOUBLE \"$V_DOUBLE\""
attendre "création sans doublon → 201 (Admin)" "$(envoi POST /api/patients admin "$NOUVEAU")" 201
NOUV=$(jq_ 'd["id"]'); V_NOUV=$(jq_ 'd["version"]')
attendre "nouveau : dans la liste (recherche « prisca ella »)" "$(get '/api/patients?q=prisca%20ella' sec)/$(jq_ '[p["id"] for p in d["items"]]')" "200/['$NOUV']"
attendre "nouveau : compté parmi les nouveaux du mois" "$(get '/api/patients' sec)/$(jq_ 'd["totalDossiers"],d["nouveauxCeMois"]')" "200/37 9"

get '/api/audit?taille=2' admin >/dev/null
attendre "journal : création sans doublon (Admin)" "$(jq_ 'd["items"][0]["action"],d["items"][0]["entite"]["id"],d["items"][0]["utilisateur"]["nomComplet"]')" "Création de patient $NOUV Kouadio Serge"
attendre "journal : confirmation du doublon inscrite" "$(jq_ 'd["items"][1]["action"],[c["apres"] for c in d["items"][1]["changements"] if c["champ"]=="doublonsConfirmes"]')" "Création de patient malgré un doublon possible ['P-00412 (mêmes nom, prénoms et date de naissance)']"

# ---------------------------------------------------------------- Modification (§ 5)
attendre "PATCH sans If-Match → 400" "$(envoi PATCH /api/patients/$NOUV sec '{"adresse":"Bingerville"}')" 400
attendre "PATCH If-Match faible → 400" "$(envoi PATCH /api/patients/$NOUV sec '{"adresse":"Bingerville"}' -H "If-Match: W/\"$V_NOUV\"")" 400
attendre "PATCH médecin → 403" "$(envoi PATCH /api/patients/$NOUV med '{"adresse":"Bingerville"}' -H "If-Match: \"$V_NOUV\"")" 403
attendre "PATCH corps vide → 400" "$(envoi PATCH /api/patients/$NOUV sec '{}' -H "If-Match: \"$V_NOUV\"")" 400
attendre "PATCH 11 chiffres → 400" "$(envoi PATCH /api/patients/$NOUV sec '{"telephone":"0102030405 6"}' -H "If-Match: \"$V_NOUV\"") $(jq_ 'list(d["errors"])')" "400 ['telephone']"
attendre "PATCH inconnu → 404" "$(envoi PATCH /api/patients/p-99999 sec '{"adresse":"Bingerville"}' -H "If-Match: \"$V_NOUV\"")" 404
attendre "PATCH version périmée → 409" "$(envoi PATCH /api/patients/$NOUV sec '{"adresse":"Bingerville"}' -H 'If-Match: "perimee"') $(jq_ 'd["type"]')" "409 urn:clinirdv:probleme:version-perimee"
attendre "PATCH adresse → 200, nouvelle version" "$(envoi PATCH /api/patients/$NOUV sec '{"adresse":"  Bingerville  "}' -H "If-Match: \"$V_NOUV\"") $(jq_ 'd["adresse"]')" "200 Bingerville"
V2=$(jq_ 'd["version"]')
attendre "PATCH : ETag = nouvelle version ≠ ancienne" "$(entete etag) $([ "$V2" != "$V_NOUV" ] && echo diff)" "\"$V2\" diff"
attendre "PATCH avec l'ancienne version → 409" "$(envoi PATCH /api/patients/$NOUV sec '{"adresse":"Cocody"}' -H "If-Match: \"$V_NOUV\"")" 409
attendre "PATCH sans changement → 200, même version" "$(envoi PATCH /api/patients/$NOUV sec '{"adresse":"Bingerville"}' -H "If-Match: \"$V2\"") $(jq_ 'd["version"]')" "200 $V2"
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : modification avant/après" "$(jq_ 'd["items"][0]["action"],[(c["champ"],c["avant"],c["apres"]) for c in d["items"][0]["changements"]]')" "Modification de patient [('adresse', 'Cocody Angré', 'Bingerville')]"
attendre "journal : téléphone inchangé affiché" "$(jq_ '[c["valeur"] for c in d["items"][0]["champsInchanges"] if c["libelle"]=="Téléphone"]')" "['+225 01 02 03 04 05']"

# Doublons à la modification : seulement si téléphone, nom, prénoms ou date de naissance changent.
attendre "PATCH adresse d'un dossier en doublon : pas de contrôle → 200" "$(envoi PATCH /api/patients/$DOUBLE sec '{"adresse":"Yopougon"}' -H "If-Match: \"$V_DOUBLE\"")" 200
V_DOUBLE=$(jq_ 'd["version"]')
attendre "PATCH téléphone d'un autre patient → 409 doublon" "$(envoi PATCH /api/patients/$NOUV sec '{"telephone":"0747901123"}' -H "If-Match: \"$V2\"") $(jq_ 'd["type"],[(x["id"],x["motifs"]) for x in d["doublons"]]')" "409 urn:clinirdv:probleme:doublon-possible [('p-087', ['telephone'])]"
attendre "PATCH téléphone du dossier en doublon : lui-même exclu, p-412 signalé" "$(envoi PATCH /api/patients/$DOUBLE sec '{"telephone":"0505050506"}' -H "If-Match: \"$V_DOUBLE\"") $(jq_ '[(x["id"],x["motifs"]) for x in d["doublons"]]')" "409 [('p-412', ['identite'])]"
attendre "« Enregistrer quand même » → 200" "$(envoi PATCH /api/patients/$NOUV sec '{"telephone":"0747901123","doublonsConfirmes":["p-087"]}' -H "If-Match: \"$V2\"") $(jq_ 'd["telephone"]')" "200 +2250747901123"
attendre "Cache-Control no-store sur PATCH" "$(entete cache-control)" "no-store"
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : modification malgré un doublon" "$(jq_ 'd["items"][0]["action"],[c["apres"] for c in d["items"][0]["changements"] if c["champ"]=="doublonsConfirmes"]')" "Modification de patient malgré un doublon possible ['P-00087 (même téléphone)']"

echo; echo "$OK OK, $KO KO"; [ $KO -eq 0 ]
