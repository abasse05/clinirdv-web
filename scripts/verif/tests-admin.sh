#!/usr/bin/env bash
# Tests des routes d'administration (fiches médecins, comptes, première connexion), en mode démo (AUTH_MODE=demo),
# horloge par défaut (DEMO_MAINTENANT vide : lundi 7 décembre 2026, 09h20). Voir scripts/verif/README.md.
# Le script modifie des fiches et des comptes : à lancer sur un serveur fraîchement (re)démarré, après
# tests-stats.sh, tests-patients.sh et tests-rdv.sh.
# Mots de passe utilisés : celui des comptes de démonstration, les mots de passe temporaires renvoyés par le serveur
# et des mots de passe choisis ici pour les comptes créés par le script.
B=${B:-http://localhost:3000}
MDP=${MOT_DE_PASSE_DEMO:-Palmiers2026!}
D=$(mktemp -d); OK=0; KO=0
trap 'rm -rf "$D"' EXIT
# connexion COMPTE EMAIL [MOT_DE_PASSE] : cookie dans $D/COMPTE, corps dans $D/corps, affiche le code HTTP.
connexion() { curl -s -o "$D/corps" -w '%{http_code}' -c "$D/$1" -H "Origin: $B" -H 'Content-Type: application/json' \
  --data "$(python3 -I -c 'import json,sys; print(json.dumps({"email":sys.argv[1],"motDePasse":sys.argv[2]}))' "$2" "${3:-$MDP}")" "$B/api/auth/connexion"; }
get() { curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' ${2:+-b "$D/$2"} "$B$1"; }
envoi() { local m=$1 c=$2 compte=$3 corps=$4; shift 4
  curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' -X "$m" -b "$D/$compte" -c "$D/$compte" -H "Origin: $B" -H 'Content-Type: application/json' "$@" --data "$corps" "$B$c"; }
entete() { grep -i "^$1:" "$D/entetes" | head -1 | cut -d' ' -f2- | tr -d '\r'; }
attendre() { local nom=$1 obtenu=$2 attendu=$3
  if [ "$obtenu" = "$attendu" ]; then OK=$((OK+1)); echo "OK  $nom"; else KO=$((KO+1)); echo "KO  $nom : $obtenu (attendu $attendu)"; fi; }
jq_() { python3 -I -c "import json,sys; d=json.load(open('$D/corps')); print($1)"; }
# fiche ID COMPTE PYTHON : fiche médecin actuelle (GET) transformée par l'expression PYTHON sur `f` → corps JSON du PATCH.
fiche() { get "/api/medecins/$1" "$2" >/dev/null; python3 -I -c "
import json; f=json.load(open('$D/corps')); v=f['version']
$3
print(json.dumps({k: f.get(k) for k in ['nom','prenoms','specialite','dureeCreneau','horaires','actif','motifInactivite','dateRetour','rdvConfirmes'] if k in f}))" > "$D/patch"; jq_ 'd["version"]'; }

CONNEXIONS="$(connexion admin s.kouadio@lespalmiers.ci) $(connexion sec secretariat@lespalmiers.ci) $(connexion med n.paul@lespalmiers.ci) $(connexion tf f.tanoh@lespalmiers.ci)"
if [ "$CONNEXIONS" != "200 200 200 200" ]; then
  echo "Connexion des comptes de démo impossible sur $B (codes : $CONNEXIONS). Serveur lancé avec AUTH_MODE=demo ?" >&2
  exit 2
fi

# ================================================================ Médecins (docs/api/regles-medecins.md)
# ---------------------------------------------------------------- Lecture et droits (§ 1 et 2)
attendre "fiche m-bf secrétaire 200" "$(get /api/medecins/m-bf sec)" 200
attendre "fiche : ETag = version" "$(entete etag)" "\"$(jq_ 'd["version"]')\""
attendre "fiche id invalide → 400" "$(get /api/medecins/m.bf sec)" 400
attendre "fiche inconnue → 404" "$(get /api/medecins/m-999 sec)" 404
attendre "fiche sans cookie → 401" "$(get /api/medecins/m-bf)" 401
attendre "médecin : sa fiche 200" "$(get /api/medecins/m-np med)" 200
attendre "médecin : fiche d'un confrère → 403" "$(get /api/medecins/m-bf med)" 403
attendre "à reprogrammer : médecin → 403" "$(get /api/medecins/m-np/a-reprogrammer med)" 403
attendre "à reprogrammer m-bf : aucun au départ" "$(get /api/medecins/m-bf/a-reprogrammer sec) $(jq_ 'd')" "200 []"
attendre "m-ec : motif court et date de retour" "$(get /api/medecins/m-ec sec) $(jq_ 'd["actif"],d["motifInactivite"],d["dateRetour"]')" "200 False En congé 2026-12-14"

# ---------------------------------------------------------------- Création (§ 4 et 5)
FICHE='{"nom":"Dr Traoré","prenoms":"Awa","specialite":"Dermatologie","dureeCreneau":20,"actif":true,"horaires":[{"jour":2,"debut":"08:00","fin":"12:00"},{"jour":2,"debut":"14:00","fin":"17:00"}]}'
attendre "création secrétaire → 403" "$(envoi POST /api/medecins sec "$FICHE")" 403
attendre "création sans Origin → 403" "$(curl -s -o /dev/null -w '%{http_code}' -b "$D/admin" -H 'Content-Type: application/json' --data "$FICHE" "$B/api/medecins")" 403
attendre "création vide → 400, erreurs par champ" "$(envoi POST /api/medecins admin '{}') $(jq_ 'sorted(d["errors"])')" \
  "400 ['actif', 'dureeCreneau', 'horaires', 'nom', 'prenoms', 'specialite']"
attendre "durée 25 min → 400" "$(envoi POST /api/medecins admin "${FICHE/\"dureeCreneau\":20/\"dureeCreneau\":25}") $(jq_ 'list(d["errors"])')" "400 ['dureeCreneau']"
attendre "plages qui se chevauchent → 400" \
  "$(envoi POST /api/medecins admin "${FICHE/\"fin\":\"12:00\"/\"fin\":\"15:00\"}") $(jq_ 'd["errors"]["horaires"][0]')" "400 Mardi : les deux plages se chevauchent."
attendre "plages bout à bout → 400" \
  "$(envoi POST /api/medecins admin "${FICHE/\"debut\":\"14:00\"/\"debut\":\"12:00\"}") $(jq_ 'd["errors"]["horaires"][0]')" "400 Mardi : aucune pause entre les deux plages : réunissez-les en une seule."
attendre "plage plus courte qu'un créneau → 400" \
  "$(envoi POST /api/medecins admin "${FICHE/\"fin\":\"17:00\"/\"fin\":\"14:10\"}") $(jq_ 'd["errors"]["horaires"][0]')" "400 Mardi : une plage doit contenir au moins un créneau de 20 min."
attendre "dimanche (jour 7) → 400" "$(envoi POST /api/medecins admin "${FICHE/\"jour\":2/\"jour\":7}")" 400
attendre "actif sans horaire → 400" "$(envoi POST /api/medecins admin '{"nom":"Traoré","prenoms":"Awa","specialite":"Dermatologie","dureeCreneau":20,"actif":true,"horaires":[]}') $(jq_ 'd["errors"]["horaires"][0]')" \
  "400 Un médecin actif consulte au moins une demi-journée par semaine."
attendre "inactif sans motif → 400" "$(envoi POST /api/medecins admin "${FICHE/\"actif\":true/\"actif\":false}") $(jq_ 'list(d["errors"])')" "400 ['motifInactivite']"
attendre "date de retour passée → 400" \
  "$(envoi POST /api/medecins admin "${FICHE/\"actif\":true/\"actif\":false,\"motifInactivite\":\"En congé\",\"dateRetour\":\"2026-12-07\"}") $(jq_ 'list(d["errors"])')" "400 ['dateRetour']"
attendre "création → 201" "$(envoi POST /api/medecins admin "$FICHE")" 201
NOUV_M=$(jq_ 'd["id"]')
attendre "créée : « Dr » retiré, sans compte, version" "$(jq_ 'd["nom"],d.get("utilisateurId"),bool(d["version"])')" "Traoré None True"
attendre "créée : Location et ETag" "$(entete location) $(entete etag)" "/api/medecins/$NOUV_M \"$(jq_ 'd["version"]')\""
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : création de fiche" "$(jq_ 'd["items"][0]["action"],d["items"][0]["type"],d["items"][0]["entite"]["libelle"]')" "Création de fiche médecin Creation Dr Traoré Awa · Dermatologie"

# ---------------------------------------------------------------- Modification et RDV à reprogrammer (§ 6 et 7)
# m-bf consulte le vendredi après-midi (14h–17h) : RDV planifiés le 11 déc. à 15h30 et le 18 déc. à 16h00.
V=$(fiche m-bf admin "f['horaires']=[p for p in f['horaires'] if not (p['jour']==5 and p['debut']=='14:00')]")
SANS_VENDREDI=$(cat "$D/patch")
attendre "PATCH sans If-Match → 400" "$(envoi PATCH /api/medecins/m-bf admin "$SANS_VENDREDI")" 400
attendre "PATCH secrétaire → 403" "$(envoi PATCH /api/medecins/m-bf sec "$SANS_VENDREDI" -H "If-Match: \"$V\"")" 403
attendre "PATCH inconnu → 404" "$(envoi PATCH /api/medecins/m-999 admin "$SANS_VENDREDI" -H "If-Match: \"$V\"")" 404
attendre "PATCH version périmée → 409" "$(envoi PATCH /api/medecins/m-bf admin "$SANS_VENDREDI" -H 'If-Match: "perimee"') $(jq_ 'd["type"]')" "409 urn:clinirdv:probleme:version-perimee"
attendre "PATCH rdvConfirmes invalide → 400" "$(envoi PATCH /api/medecins/m-bf admin "${SANS_VENDREDI%\}},\"rdvConfirmes\":\"r-1\"}" -H "If-Match: \"$V\"")" 400
attendre "retrait du vendredi après-midi → 409 rdv-a-reprogrammer" \
  "$(envoi PATCH /api/medecins/m-bf admin "$SANS_VENDREDI" -H "If-Match: \"$V\"") $(jq_ 'd["type"]')" "409 urn:clinirdv:probleme:rdv-a-reprogrammer"
attendre "409 : les deux RDV du vendredi après-midi" "$(jq_ '[r["debut"][:16] for r in d["rendezVous"]]')" "['2026-12-11T15:30', '2026-12-18T16:00']"
attendre "409 : patient avec téléphone, sans annulation" "$(jq_ 'all(r["patient"]["telephone"].startswith("+225") for r in d["rendezVous"]), "Aucun ne sera annulé" in d["detail"]')" "True True"
RDV1=$(jq_ 'd["rendezVous"][0]["id"]'); RDV2=$(jq_ 'd["rendezVous"][1]["id"]')
attendre "409 : rien n'est enregistré (même version)" "$(get /api/medecins/m-bf admin >/dev/null; jq_ 'd["version"]')" "$V"
attendre "confirmation incomplète → 409" "$(envoi PATCH /api/medecins/m-bf admin "${SANS_VENDREDI%\}},\"rdvConfirmes\":[\"$RDV1\"]}" -H "If-Match: \"$V\"")" 409
attendre "confirmation → 200" "$(envoi PATCH /api/medecins/m-bf admin "${SANS_VENDREDI%\}},\"rdvConfirmes\":[\"$RDV1\",\"$RDV2\"]}" -H "If-Match: \"$V\"") $(jq_ 'len(d["horaires"])')" "200 5"
V2=$(jq_ 'd["version"]')
attendre "nouvelle version, ETag" "$(entete etag) $([ "$V2" != "$V" ] && echo diff)" "\"$V2\" diff"
attendre "RDV jamais annulés" "$(get "/api/rendez-vous/$RDV1" admin) $(jq_ 'd["statut"]')" "200 Planifie"
attendre "à reprogrammer m-bf : les deux RDV (secrétaire)" "$(get /api/medecins/m-bf/a-reprogrammer sec) $(jq_ '[r["id"] for r in d]')" "200 ['$RDV1', '$RDV2']"
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : confirmation inscrite" "$(jq_ 'd["items"][0]["action"]')" "Modification de fiche médecin · 2 RDV à reprogrammer (confirmé)"
attendre "journal : horaires avant/après et liste des RDV" "$(jq_ 'sorted(c["champ"] for c in d["items"][0]["changements"])')" "['horaires', 'rdvAReprogrammer']"
AUDIT_ID=$(jq_ 'd["items"][0]["id"]')
attendre "PATCH sans changement → 200, même version" "$(envoi PATCH /api/medecins/m-bf admin "$SANS_VENDREDI" -H "If-Match: \"$V2\"") $(jq_ 'd["version"]')" "200 $V2"
attendre "sans changement : rien de journalisé" "$(get '/api/audit?taille=1' admin >/dev/null; jq_ 'd["items"][0]["id"]')" "$AUDIT_ID"

# Durée de créneau : les RDV qui restent dans les plages ne sont pas signalés.
V=$(fiche m-np admin "f['dureeCreneau']=20")
attendre "créneaux de 20 min pour m-np : pas de 409" "$(envoi PATCH /api/medecins/m-np admin "$(cat "$D/patch")" -H "If-Match: \"$V\"") $(jq_ 'd["dureeCreneau"]')" "200 20"

# Désactivation : tous les RDV planifiés à venir sont signalés.
V=$(fiche m-kd admin "f['actif']=False; f['motifInactivite']='En formation'; f['dateRetour']='2027-01-04'")
DESACTIVATION=$(cat "$D/patch")
attendre "désactivation de m-kd → 409 (avec ce médecin)" "$(envoi PATCH /api/medecins/m-kd admin "$DESACTIVATION" -H "If-Match: \"$V\"") $(jq_ 'len(d["rendezVous"]) > 0, "avec ce médecin" in d["detail"]')" "409 True True"
IDS=$(jq_ 'json.dumps([r["id"] for r in d["rendezVous"]])'); N_KD=$(jq_ 'len(d["rendezVous"])')
attendre "désactivation confirmée → 200" "$(envoi PATCH /api/medecins/m-kd admin "${DESACTIVATION%\}},\"rdvConfirmes\":$IDS}" -H "If-Match: \"$V\"") $(jq_ 'd["actif"],d["motifInactivite"],d["dateRetour"]')" "200 False En formation 2027-01-04"
attendre "à reprogrammer m-kd : tous ses RDV" "$(get /api/medecins/m-kd/a-reprogrammer admin) $(jq_ 'len(d)')" "200 $N_KD"
attendre "liste : m-kd inactif" "$(get /api/medecins sec) $(jq_ '[m["actif"] for m in d if m["id"]=="m-kd"]')" "200 [False]"
V=$(fiche m-kd admin "f['actif']=True; f['motifInactivite']=None; f['dateRetour']=None")
attendre "réactivation : pas de 409" "$(envoi PATCH /api/medecins/m-kd admin "$(cat "$D/patch")" -H "If-Match: \"$V\"") $(jq_ 'd["actif"],d["motifInactivite"]')" "200 True None"
attendre "à reprogrammer m-kd : plus aucun" "$(get /api/medecins/m-kd/a-reprogrammer admin) $(jq_ 'd')" "200 []"

# ================================================================ Comptes (docs/api/regles-comptes.md)
# ---------------------------------------------------------------- Liste (§ 1)
attendre "liste secrétaire → 403" "$(get /api/comptes sec)" 403
attendre "liste sans cookie → 401" "$(get /api/comptes)" 401
attendre "liste Admin : 10 comptes, actifs d'abord" "$(get /api/comptes admin) $(jq_ 'len(d),d[0]["id"],[c["actif"] for c in d][-2:]')" "200 10 u-ks [False, False]"
attendre "liste : aucun mot de passe ni empreinte" "$(grep -ciE '"(motdepasse|motdepassetemporaire|empreinte|sel|generation)"' "$D/corps")" 0
attendre "liste : Cache-Control no-store" "$(entete cache-control)" "no-store"

# ---------------------------------------------------------------- Création (§ 2 et 3)
attendre "création secrétaire → 403" "$(envoi POST /api/comptes sec '{"nomComplet":"Test","email":"t@lespalmiers.ci","role":"Secretaire"}')" 403
attendre "création vide → 400" "$(envoi POST /api/comptes admin '{}') $(jq_ 'sorted(d["errors"])')" "400 ['email', 'nomComplet', 'role']"
attendre "Médecin sans fiche → 400" "$(envoi POST /api/comptes admin '{"nomComplet":"Dr Traoré Awa","email":"a.traore@lespalmiers.ci","role":"Medecin"}') $(jq_ 'list(d["errors"])')" "400 ['medecinId']"
attendre "e-mail pris, autre casse → 409 email-pris" "$(envoi POST /api/comptes admin '{"nomComplet":"Kouadio Serge","email":" S.Kouadio@LesPalmiers.ci ","role":"Admin"}') $(jq_ 'd["type"],list(d["errors"])')" "409 urn:clinirdv:probleme:email-pris ['email']"
attendre "e-mail d'un compte désactivé → 409" "$(envoi POST /api/comptes admin '{"nomComplet":"Assi Prisca","email":"p.assi@lespalmiers.ci","role":"Secretaire"}')" 409
attendre "fiche déjà rattachée → 409" "$(envoi POST /api/comptes admin '{"nomComplet":"Dr X","email":"x@lespalmiers.ci","role":"Medecin","medecinId":"m-np"}') $(jq_ 'list(d["errors"])')" "409 ['medecinId']"
attendre "création d'un compte Médecin (m-kd) → 201" "$(envoi POST /api/comptes admin '{"nomComplet":"Dr Kambiré Daouda","email":"D.Kambire@lespalmiers.ci","role":"Medecin","medecinId":"m-kd"}')" 201
KD=$(jq_ 'd["compte"]["id"]'); TEMP=$(jq_ 'd["motDePasseTemporaire"]'); V_KD=$(jq_ 'd["compte"]["version"]')
attendre "créé : e-mail normalisé, fiche, mot de passe à changer" "$(jq_ 'd["compte"]["email"],d["compte"]["medecinId"],d["compte"]["doitChangerMotDePasse"]')" "d.kambire@lespalmiers.ci m-kd True"
attendre "mot de passe temporaire « Mot-1234 »" "$(python3 -I -c 'import re,sys; print(bool(re.fullmatch(r"[A-Z][a-z]+-\d{4}", sys.argv[1])))' "$TEMP")" True
attendre "créé : Location" "$(entete location)" "/api/comptes/$KD"
attendre "fiche m-kd rattachée au compte" "$(get /api/medecins/m-kd admin >/dev/null; jq_ 'd["utilisateurId"]')" "$KD"
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : création, sans mot de passe" "$(jq_ 'd["items"][0]["action"],d["items"][0]["entite"]["libelle"]') $(grep -c -- "$TEMP" "$D/corps")" "Compte créé · mot de passe temporaire d.kambire@lespalmiers.ci 0"
attendre "relecture : jamais le mot de passe temporaire" "$(get "/api/comptes/$KD" admin) $(grep -c -- "$TEMP" "$D/corps")" "200 0"

# ================================================================ Première connexion (docs/api/regles-auth.md, § 4, 5 et 8)
attendre "connexion avec le temporaire → doitChangerMotDePasse" "$(connexion kd d.kambire@lespalmiers.ci "$TEMP") $(jq_ 'd["doitChangerMotDePasse"]')" "200 True"
attendre "route de données → 403 mot-de-passe-a-changer" "$(get /api/patients kd) $(jq_ 'd["type"]')" "403 urn:clinirdv:probleme:mot-de-passe-a-changer"
attendre "session lisible" "$(get /api/auth/session kd)" 200
attendre "page /agenda → /nouveau-mot-de-passe" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -b "$D/kd" "$B/agenda")" "307 $B/nouveau-mot-de-passe"
attendre "page /nouveau-mot-de-passe 200" "$(curl -s -o /dev/null -w '%{http_code}' -b "$D/kd" "$B/nouveau-mot-de-passe")" 200
attendre "mot de passe trop court → 400" "$(envoi POST /api/auth/mot-de-passe kd '{"nouveau":"Court1"}') $(jq_ 'list(d["errors"])')" "400 ['nouveau']"
attendre "sans chiffre → 400" "$(envoi POST /api/auth/mot-de-passe kd '{"nouveau":"Sanschiffreici"}')" 400
attendre "identique au temporaire → 400" "$(envoi POST /api/auth/mot-de-passe kd "{\"nouveau\":\"$TEMP\"}") $(jq_ '"différent" in d["errors"]["nouveau"][0]')" "400 True"
attendre "sans Origin → 403" "$(curl -s -o /dev/null -w '%{http_code}' -b "$D/kd" -H 'Content-Type: application/json' --data '{"nouveau":"Kambire2026ok"}' "$B/api/auth/mot-de-passe")" 403
attendre "mot de passe choisi → 204, cookie renouvelé" "$(envoi POST /api/auth/mot-de-passe kd '{"nouveau":"Kambire2026ok"}') $(grep -ci '^set-cookie: clinirdv_session=' "$D/entetes")" "204 1"
attendre "données accessibles ensuite" "$(get /api/patients kd)" 200
attendre "page /nouveau-mot-de-passe → /" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -b "$D/kd" "$B/nouveau-mot-de-passe")" "307 $B/"
attendre "l'ancien temporaire ne marche plus" "$(connexion kd2 d.kambire@lespalmiers.ci "$TEMP")" 401
attendre "nouveau mot de passe : connexion normale" "$(connexion kd2 d.kambire@lespalmiers.ci Kambire2026ok) $(jq_ 'd["doitChangerMotDePasse"]')" "200 False"
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : changement, sans mot de passe" "$(jq_ 'd["items"][0]["action"]') $(grep -c 'Kambire2026ok' "$D/corps")" "Mot de passe changé par l’utilisateur 0"

# ---------------------------------------------------------------- Réinitialisation et révocation (§ 7)
get "/api/comptes/$KD" admin >/dev/null; V_KD=$(jq_ 'd["version"]')
attendre "réinitialisation sans If-Match → 400" "$(envoi POST "/api/comptes/$KD/reinitialisation" admin '')" 400
attendre "réinitialisation secrétaire → 403" "$(envoi POST "/api/comptes/$KD/reinitialisation" sec '' -H "If-Match: \"$V_KD\"")" 403
attendre "réinitialisation de son propre compte → 409" "$(get /api/comptes/u-ks admin >/dev/null; envoi POST /api/comptes/u-ks/reinitialisation admin '' -H "If-Match: \"$(jq_ 'd["version"]')\"") $(jq_ 'd["type"],d["raison"]')" \
  "409 urn:clinirdv:probleme:compte-protege soi-meme-reinitialisation"
attendre "réinitialisation → 200, nouveau temporaire" "$(envoi POST "/api/comptes/$KD/reinitialisation" admin '' -H "If-Match: \"$V_KD\"") $(jq_ 'd["compte"]["doitChangerMotDePasse"]')" "200 True"
TEMP2=$(jq_ 'd["motDePasseTemporaire"]')
attendre "nouveau temporaire différent" "$([ "$TEMP2" != "$TEMP" ] && echo diff)" diff
attendre "sessions du compte révoquées (kd, kd2) → 401" "$(get /api/patients kd) $(get /api/patients kd2)" "401 401"
attendre "page avec une session révoquée → /connexion?expiree=1" "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -b "$D/kd2" "$B/agenda")" "307 $B/connexion?expiree=1"
attendre "l'ancien mot de passe ne marche plus" "$(connexion kd3 d.kambire@lespalmiers.ci Kambire2026ok)" 401
attendre "connexion avec le nouveau temporaire" "$(connexion kd3 d.kambire@lespalmiers.ci "$TEMP2") $(jq_ 'd["doitChangerMotDePasse"]')" "200 True"
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : réinitialisation, sans mot de passe" "$(jq_ 'd["items"][0]["action"]') $(grep -c -- "$TEMP2" "$D/corps")" "Mot de passe réinitialisé · sessions révoquées 0"

# ---------------------------------------------------------------- Protections (§ 6)
get /api/comptes/u-ks admin >/dev/null; V_KS=$(jq_ 'd["version"]')
attendre "se désactiver → 409 soi-meme-desactivation" "$(envoi PATCH /api/comptes/u-ks admin '{"actif":false}' -H "If-Match: \"$V_KS\"") $(jq_ 'd["raison"]')" "409 soi-meme-desactivation"
attendre "retirer son rôle Admin → 409 soi-meme-role" "$(envoi PATCH /api/comptes/u-ks admin '{"role":"Secretaire"}' -H "If-Match: \"$V_KS\"") $(jq_ 'd["raison"],d["detail"]')" \
  "409 soi-meme-role Vous ne pouvez pas retirer votre propre rôle Admin."
attendre "PATCH corps ambigu → 400" "$(envoi PATCH /api/comptes/u-ks admin '{"actif":true,"role":"Admin"}' -H "If-Match: \"$V_KS\"")" 400

# ---------------------------------------------------------------- Désactivation, réactivation (§ 5)
get /api/comptes/u-tf admin >/dev/null; V_TF=$(jq_ 'd["version"]')
attendre "désactivation de u-tf → 200" "$(envoi PATCH /api/comptes/u-tf admin '{"actif":false}' -H "If-Match: \"$V_TF\"") $(jq_ 'd["actif"],bool(d["desactiveLe"])')" "200 False True"
V_TF2=$(jq_ 'd["version"]')
attendre "session de u-tf révoquée → 401" "$(get /api/patients tf)" 401
attendre "connexion de u-tf refusée (401 générique)" "$(connexion tf f.tanoh@lespalmiers.ci)" 401
attendre "ancienne version → 409 version-perimee" "$(envoi PATCH /api/comptes/u-tf admin '{"actif":true}' -H "If-Match: \"$V_TF\"") $(jq_ 'd["type"]')" "409 urn:clinirdv:probleme:version-perimee"
attendre "réactivation → 200" "$(envoi PATCH /api/comptes/u-tf admin '{"actif":true}' -H "If-Match: \"$V_TF2\"") $(jq_ 'd["actif"],d.get("desactiveLe")')" "200 True None"
attendre "u-tf se reconnecte" "$(connexion tf f.tanoh@lespalmiers.ci)" 200
get '/api/audit?taille=2' admin >/dev/null
attendre "journal : désactivation puis réactivation" "$(jq_ '[e["action"] for e in d["items"]]')" "['Compte réactivé', 'Compte désactivé']"

# ---------------------------------------------------------------- Changement de rôle et rattachement (§ 3 et 4)
connexion rb r.brou@lespalmiers.ci >/dev/null
get /api/comptes/u-rb admin >/dev/null; V_RB=$(jq_ 'd["version"]')
attendre "rôle Médecin sans fiche → 409" "$(envoi PATCH /api/comptes/u-rb admin '{"role":"Medecin"}' -H "If-Match: \"$V_RB\"") $(jq_ 'list(d["errors"])')" "409 ['medecinId']"
attendre "rôle Médecin, fiche déjà prise → 409" "$(envoi PATCH /api/comptes/u-rb admin '{"role":"Medecin","medecinId":"m-np"}' -H "If-Match: \"$V_RB\"")" 409
attendre "rôle Médecin + fiche libre → 200" "$(envoi PATCH /api/comptes/u-rb admin "{\"role\":\"Medecin\",\"medecinId\":\"$NOUV_M\"}" -H "If-Match: \"$V_RB\"") $(jq_ 'd["role"],d["medecinId"]')" "200 Medecin $NOUV_M"
V_RB=$(jq_ 'd["version"]')
attendre "fiche rattachée" "$(get "/api/medecins/$NOUV_M" admin >/dev/null; jq_ 'd["utilisateurId"]')" "u-rb"
attendre "session de u-rb révoquée par le changement de rôle" "$(get /api/patients rb)" 401
attendre "retour Secrétaire → fiche détachée" "$(envoi PATCH /api/comptes/u-rb admin '{"role":"Secretaire"}' -H "If-Match: \"$V_RB\"") $(jq_ 'd["role"],d.get("medecinId")') $(get "/api/medecins/$NOUV_M" admin >/dev/null; jq_ 'd.get("utilisateurId")')" "200 Secretaire None None"
get '/api/audit?taille=2' admin >/dev/null
attendre "journal : rôles modifiés" "$(jq_ '[e["action"] for e in d["items"]]')" "['Rôle modifié', 'Rôle modifié']"

# ---------------------------------------------------------------- Journal : jamais de mot de passe
get '/api/audit?taille=50' admin >/dev/null
attendre "journal : aucun mot de passe (temporaires, démo, choisi)" "$(grep -c -e "$TEMP" -e "$TEMP2" -e "$MDP" -e 'Kambire2026ok' "$D/corps")" 0

echo
echo "$OK OK, $KO KO"
[ "$KO" -eq 0 ]
