#!/usr/bin/env bash
# Tests de l'écran Compte côté API : GET /api/auth/compte et changement volontaire du mot de passe
# (POST /api/auth/mot-de-passe avec { actuel, nouveau }), en mode démo (AUTH_MODE=demo). Voir scripts/verif/README.md.
# Le script change le mot de passe de Tanoh Fabienne puis le remet, et bloque Dr Yao Kouadio 15 minutes (5 mots de
# passe actuels faux) : à lancer en dernier, sur un serveur fraîchement (re)démarré.
# Mots de passe utilisés : celui des comptes de démonstration et deux mots de passe choisis ici.
B=${B:-http://localhost:3000}
MDP=${MOT_DE_PASSE_DEMO:-Palmiers2026!}
NOUVEAU='Fromager2027'
D=$(mktemp -d); OK=0; KO=0
trap 'rm -rf "$D"' EXIT
connexion() { curl -s -o "$D/corps" -w '%{http_code}' -c "$D/$1" -H "Origin: $B" -H 'Content-Type: application/json' \
  --data "$(python3 -I -c 'import json,sys; print(json.dumps({"email":sys.argv[1],"motDePasse":sys.argv[2]}))' "$2" "${3:-$MDP}")" "$B/api/auth/connexion"; }
get() { curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' ${2:+-b "$D/$2"} "$B$1"; }
# mdp COMPTE JSON : POST /api/auth/mot-de-passe, cookie relu et réécrit (renouvellement).
mdp() { curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' -b "$D/$1" -c "$D/$1" -H "Origin: $B" -H 'Content-Type: application/json' --data "$2" "$B/api/auth/mot-de-passe"; }
corps() { python3 -I -c 'import json,sys; d={"nouveau":sys.argv[2]}; a=sys.argv[1]; d.update({"actuel":a} if a != "-" else {}); print(json.dumps(d))' "$1" "$2"; }
entete() { grep -i "^$1:" "$D/entetes" | head -1 | cut -d' ' -f2- | tr -d '\r'; }
attendre() { local nom=$1 obtenu=$2 attendu=$3
  if [ "$obtenu" = "$attendu" ]; then OK=$((OK+1)); echo "OK  $nom"; else KO=$((KO+1)); echo "KO  $nom : $obtenu (attendu $attendu)"; fi; }
jq_() { python3 -I -c "import json,sys; d=json.load(open('$D/corps')); print($1)"; }

CONNEXIONS="$(connexion tf f.tanoh@lespalmiers.ci) $(connexion tf2 f.tanoh@lespalmiers.ci) $(connexion yk k.yao@lespalmiers.ci) $(connexion admin s.kouadio@lespalmiers.ci)"
if [ "$CONNEXIONS" != "200 200 200 200" ]; then
  echo "Connexion des comptes de démo impossible sur $B (codes : $CONNEXIONS). Serveur neuf lancé avec AUTH_MODE=demo ?" >&2
  exit 2
fi

# ---------------------------------------------------------------- Compte connecté (regles-auth.md § 11)
attendre "compte sans cookie → 401" "$(get /api/auth/compte)" 401
attendre "compte → 200, no-store" "$(get /api/auth/compte tf) $(entete cache-control)" "200 no-store"
attendre "compte : id, nom, e-mail, rôle, rien d'autre" "$(jq_ 'sorted(d), d["email"], d["role"]')" "['email', 'id', 'nomComplet', 'role'] f.tanoh@lespalmiers.ci Secretaire"
attendre "compte : toujours celui de la session (?id ignoré)" "$(get '/api/auth/compte?id=u-ks' tf >/dev/null; jq_ 'd["id"]')" u-tf

# ---------------------------------------------------------------- Changement volontaire (regles-auth.md § 5)
attendre "sans Origin → 403" "$(curl -s -o /dev/null -w '%{http_code}' -b "$D/tf" -H 'Content-Type: application/json' --data "$(corps "$MDP" "$NOUVEAU")" "$B/api/auth/mot-de-passe")" 403
attendre "sans cookie → 401" "$(curl -s -o /dev/null -w '%{http_code}' -H "Origin: $B" -H 'Content-Type: application/json' --data "$(corps "$MDP" "$NOUVEAU")" "$B/api/auth/mot-de-passe")" 401
attendre "actuel absent → 400 errors.actuel" "$(mdp tf "$(corps - "$NOUVEAU")") $(jq_ 'd["errors"]["actuel"][0]')" "400 Saisissez votre mot de passe actuel."
attendre "actuel vide → 400 errors.actuel" "$(mdp tf "$(corps '' "$NOUVEAU")") $(jq_ 'list(d["errors"])')" "400 ['actuel']"
attendre "actuel faux → 400 errors.actuel" "$(mdp tf "$(corps 'Palmiers2025!' "$NOUVEAU")") $(jq_ 'd["errors"]["actuel"][0]')" "400 Mot de passe actuel incorrect."
attendre "nouveau trop court → 400 errors.nouveau" "$(mdp tf "$(corps "$MDP" 'Court1')") $(jq_ 'list(d["errors"])')" "400 ['nouveau']"
attendre "nouveau sans chiffre → 400" "$(mdp tf "$(corps "$MDP" 'FromagerCocody')") $(jq_ 'd["errors"]["nouveau"][0]')" "400 Le mot de passe doit contenir au moins un chiffre."
attendre "nouveau identique à l'actuel → 400" "$(mdp tf "$(corps "$MDP" "$MDP")") $(jq_ 'd["errors"]["nouveau"][0]')" "400 Choisissez un mot de passe différent de l’actuel."
attendre "priorité : actuel faux avant « identique »" "$(mdp tf "$(corps 'faux' "$MDP")") $(jq_ 'list(d["errors"])')" "400 ['actuel']"
attendre "changement → 204, cookie renouvelé" "$(mdp tf "$(corps "$MDP" "$NOUVEAU")") $(entete set-cookie | grep -c clinirdv_session)" "204 1"
attendre "la session courante continue" "$(get /api/auth/compte tf)" 200
attendre "l'autre session est révoquée → 401" "$(get /api/auth/compte tf2)" 401
attendre "ancien mot de passe refusé" "$(connexion tf3 f.tanoh@lespalmiers.ci)" 401
attendre "nouveau mot de passe accepté" "$(connexion tf3 f.tanoh@lespalmiers.ci "$NOUVEAU")" 200
get '/api/audit?taille=1' admin >/dev/null
attendre "journal : changement inscrit, sans mot de passe" "$(jq_ 'd["items"][0]["action"], d["items"][0]["entite"]["libelle"]') $(grep -c -e "$NOUVEAU" -e "$MDP" "$D/corps")" \
  "Mot de passe changé par l’utilisateur f.tanoh@lespalmiers.ci 0"
attendre "retour au mot de passe de démo → 204" "$(mdp tf "$(corps "$NOUVEAU" "$MDP")")" 204
attendre "connexion avec le mot de passe de démo" "$(connexion tf4 f.tanoh@lespalmiers.ci)" 200

# ---------------------------------------------------------------- Blocage après 5 mots de passe actuels faux (§ 3 et 5)
for i in 1 2 3 4 5; do mdp yk "$(corps "Faux$i-2026" "$NOUVEAU")" >/dev/null; done
attendre "6ᵉ essai → 429 avec Retry-After" "$(mdp yk "$(corps "$MDP" "$NOUVEAU")") $([ -n "$(entete retry-after)" ] && echo retry)" "429 retry"
attendre "connexion du compte bloquée aussi → 429" "$(connexion yk2 k.yao@lespalmiers.ci)" 429

echo
echo "$OK OK, $KO KO"
[ "$KO" -eq 0 ]
