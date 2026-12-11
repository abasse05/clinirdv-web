#!/usr/bin/env bash
# Tests des routes du journal d'audit (GET /api/audit filtré et paginé, GET /api/audit/{id}), en mode démo
# (AUTH_MODE=demo), horloge par défaut (DEMO_MAINTENANT vide : lundi 7 décembre 2026, 09h20). Voir scripts/verif/README.md.
# Lecture seule : ne modifie rien. Les chiffres portent sur les entrées antérieures au 7 décembre (AUDIT_DEMO_HISTORIQUE,
# lib/demo.ts), que les autres scripts ne changent pas : il peut donc passer avant ou après eux.
# Mot de passe utilisé : celui des comptes de démonstration.
B=${B:-http://localhost:3000}
MDP=${MOT_DE_PASSE_DEMO:-Palmiers2026!}
D=$(mktemp -d); OK=0; KO=0
trap 'rm -rf "$D"' EXIT
connexion() { curl -s -o "$D/corps" -w '%{http_code}' -c "$D/$1" -H "Origin: $B" -H 'Content-Type: application/json' \
  --data "$(python3 -I -c 'import json,sys; print(json.dumps({"email":sys.argv[1],"motDePasse":sys.argv[2]}))' "$2" "${3:-$MDP}")" "$B/api/auth/connexion"; }
get() { curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' ${2:+-b "$D/$2"} "$B$1"; }
envoi() { local m=$1 c=$2 compte=$3; shift 3
  curl -s -o "$D/corps" -D "$D/entetes" -w '%{http_code}' -X "$m" -b "$D/$compte" -H "Origin: $B" -H 'Content-Type: application/json' "$@" "$B$c"; }
entete() { grep -i "^$1:" "$D/entetes" | head -1 | cut -d' ' -f2- | tr -d '\r'; }
attendre() { local nom=$1 obtenu=$2 attendu=$3
  if [ "$obtenu" = "$attendu" ]; then OK=$((OK+1)); echo "OK  $nom"; else KO=$((KO+1)); echo "KO  $nom : $obtenu (attendu $attendu)"; fi; }
jq_() { python3 -I -c "import json,sys; d=json.load(open('$D/corps')); print($1)"; }

CONNEXIONS="$(connexion admin s.kouadio@lespalmiers.ci) $(connexion sec secretariat@lespalmiers.ci) $(connexion med n.paul@lespalmiers.ci)"
if [ "$CONNEXIONS" != "200 200 200" ]; then
  echo "Connexion des comptes de démo impossible sur $B (codes : $CONNEXIONS). Serveur lancé avec AUTH_MODE=demo ?" >&2
  exit 2
fi
AVANT='du=2026-10-01&au=2026-12-06'   # tout l'historique, sans le 7 décembre (que les autres scripts complètent)

# ---------------------------------------------------------------- Droits (§ 3)
attendre "liste sans cookie → 401" "$(get /api/audit)" 401
attendre "liste secrétaire → 403" "$(get /api/audit sec)" 403
attendre "liste médecin → 403" "$(get /api/audit med)" 403
attendre "détail secrétaire → 403" "$(get /api/audit/a-418 sec)" 403
attendre "liste Admin → 200, no-store" "$(get /api/audit admin) $(entete cache-control)" "200 no-store"

# ---------------------------------------------------------------- Lecture seule
attendre "POST /api/audit → 405" "$(envoi POST /api/audit admin --data '{}')" 405
attendre "DELETE /api/audit/a-418 → 405" "$(envoi DELETE /api/audit/a-418 admin)" 405
attendre "PATCH /api/audit/a-418 → 405" "$(envoi PATCH /api/audit/a-418 admin --data '{}')" 405

# ---------------------------------------------------------------- Paramètres invalides (§ 1)
for cas in "taille=0" "taille=51" "page=0" "type=Suppression" "type=creation" "utilisateur=u%20ya" "du=2026-12-01" "au=2026-12-07" \
  "du=2026-02-30&au=2026-03-01" "du=07/12/2026&au=2026-12-07" "du=2026-12-07&au=2026-12-01" "du=2026-01-01&au=2027-01-02"; do
  attendre "$cas → 400" "$(get "/api/audit?$cas" admin) $(jq_ 'd["status"]')" "400 400"
done
attendre "366 jours (2028, bissextile) → 200" "$(get '/api/audit?du=2028-01-01&au=2028-12-31' admin) $(jq_ 'd["total"]')" "200 0"

# ---------------------------------------------------------------- Filtres et bornes (§ 1)
attendre "historique : 26 entrées avant le 7 décembre" "$(get "/api/audit?$AVANT" admin) $(jq_ 'd["total"]')" "200 26"
attendre "tri du plus récent au plus ancien" "$(get "/api/audit?$AVANT&taille=50" admin >/dev/null; jq_ 'all(a["date"] >= b["date"] for a, b in zip(d["items"], d["items"][1:]))')" True
attendre "samedi 5 décembre : 5 entrées, toutes ce jour-là" \
  "$(get '/api/audit?du=2026-12-05&au=2026-12-05' admin >/dev/null; jq_ 'd["total"], all(e["date"].startswith("2026-12-05") for e in d["items"])')" "5 True"
attendre "borne : 30 novembre (dont 17h00) seul → 2" "$(get '/api/audit?du=2026-11-30&au=2026-11-30' admin >/dev/null; jq_ '[e["id"] for e in d["items"]]')" "['a-390', 'a-389']"
attendre "borne : 1er décembre seul → 2 (changement de mois)" "$(get '/api/audit?du=2026-12-01&au=2026-12-01' admin >/dev/null; jq_ '[e["id"] for e in d["items"]]')" "['a-392', 'a-391']"
attendre "dimanche 6 décembre : aucune entrée" "$(get '/api/audit?du=2026-12-06&au=2026-12-06' admin >/dev/null; jq_ 'd["total"], d["items"]')" "0 []"
attendre "type Compte : 3 entrées" "$(get "/api/audit?$AVANT&type=Compte" admin >/dev/null; jq_ '[e["id"] for e in d["items"]]')" "['a-409', 'a-390', 'a-385']"
attendre "utilisateur u-tf : 5 entrées, toutes de lui" \
  "$(get "/api/audit?$AVANT&utilisateur=u-tf" admin >/dev/null; jq_ 'd["total"], all(e["utilisateur"]["id"] == "u-tf" for e in d["items"])')" "5 True"
attendre "connexion refusée d'une adresse inconnue : auteur null" \
  "$(get '/api/audit?du=2026-12-02&au=2026-12-02&type=ConnexionRefusee' admin >/dev/null; jq_ 'd["total"], d["items"][0]["utilisateur"]["id"]')" "1 None"
attendre "filtre utilisateur : jamais d'auteur null" "$(get '/api/audit?utilisateur=u-ya&type=ConnexionRefusee' admin >/dev/null; jq_ 'd["total"]')" 0
attendre "filtres combinés (u-ks, Modification, 3 décembre)" \
  "$(get '/api/audit?utilisateur=u-ks&type=Modification&du=2026-12-03&au=2026-12-03' admin >/dev/null; jq_ '[e["action"] for e in d["items"]]')" "['Modification de fiche médecin']"

# ---------------------------------------------------------------- Pagination (§ 1)
attendre "page 3 de 10 : 6 entrées, total 26" "$(get "/api/audit?$AVANT&taille=10&page=3" admin >/dev/null; jq_ 'len(d["items"]), d["total"], d["page"], d["taillePage"]')" "6 26 3 10"
attendre "page au-delà de la dernière : vide, total exact" "$(get "/api/audit?$AVANT&taille=10&page=4" admin) $(jq_ 'd["items"], d["total"]')" "200 [] 26"
attendre "pages sans recouvrement" \
  "$(get "/api/audit?$AVANT&taille=10&page=1" admin >/dev/null; P1=$(jq_ '",".join(e["id"] for e in d["items"])'); get "/api/audit?$AVANT&taille=10&page=2" admin >/dev/null; jq_ "len(set('$P1'.split(',')) & {e['id'] for e in d['items']})")" 0

# ---------------------------------------------------------------- Détail (§ 2)
attendre "détail a-418 → 200, avant / après et inchangés" "$(get /api/audit/a-418 admin) $(jq_ 'len(d["changements"]), len(d["champsInchanges"]), d["reference"]')" "200 2 4 AUD-20261207-0418"
attendre "détail hors des 7 derniers jours (a-385)" "$(get /api/audit/a-385 admin) $(jq_ 'd["action"]')" "200 Compte créé"
attendre "détail inconnu → 404" "$(get /api/audit/a-999 admin) $(jq_ 'd["status"]')" "404 404"
attendre "détail id invalide → 400" "$(get /api/audit/a.418 admin)" 400

# ---------------------------------------------------------------- Contenu : jamais de mot de passe (§ 4)
get '/api/audit?taille=50' admin >/dev/null
attendre "journal : aucun mot de passe de démo" "$(grep -c -e "$MDP" -e 'Baobab-4827' "$D/corps")" 0

echo
echo "$OK OK, $KO KO"
[ "$KO" -eq 0 ]
