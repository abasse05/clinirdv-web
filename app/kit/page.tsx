"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Logo, LogoMark } from "@/components/brand/Logo";
import { BandeTissee, FriseTriangles, TrianglesVides, Zigzag, ZigzagCoin } from "@/components/brand/Motif";
import { Avatar } from "@/components/ui/Avatar";
import { Icon, ICON_NAMES } from "@/components/icons/Icon";
import { ThemeSwitcher } from "@/components/theme/ThemeSwitcher";
import { useTheme } from "@/components/theme/ThemeProvider";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Input, PasswordInput, SearchInput, Select, Textarea } from "@/components/ui/Input";
import { PhoneInput } from "@/components/ui/PhoneInput";
import { RadioCards } from "@/components/ui/RadioCards";
import { StatTile } from "@/components/ui/StatTile";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { EmptyState, ErrorState, Notice, Skeleton, SkeletonList } from "@/components/ui/States";
import { Switch } from "@/components/ui/Switch";
import { useToast } from "@/components/ui/Toast";
import { formatPourcentage, formatVariation } from "@/lib/format";
import { formatInternational, phoneError } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { STATUTS_RDV } from "@/lib/types";

const TOKENS: { name: string; label: string }[] = [
  { name: "fond", label: "Fond" },
  { name: "surface", label: "Surface" },
  { name: "lin", label: "Lin / brume" },
  { name: "filet", label: "Filet" },
  { name: "encre", label: "Encre" },
  { name: "texte-2", label: "Texte 2" },
  { name: "structure", label: "Structure" },
  { name: "action", label: "Action" },
  { name: "action-fonce", label: "Action foncée" },
  { name: "accent", label: "Accent" },
  { name: "accent-pale", label: "Accent pâle" },
  { name: "danger", label: "Danger" },
];

/** Échelle typographique (app/globals.css) : la classe est écrite en entier pour que Tailwind la génère. */
const ECHELLE: { classe: string; taille: string; interligne: string; espacement?: string; usage: string; exemple: string; titre?: boolean }[] = [
  { classe: "text-mini", taille: "11 px", interligne: "1,5", usage: "Libellés de la barre d’onglets, compteurs, badge compact, jours de DayStrip, histogramme et StatTile sm (mobile)", exemple: "12 RDV" },
  { classe: "text-detail", taille: "13 px", interligne: "1,5", usage: "Texte secondaire : aides, erreurs, lignes sous un nom, dates en sous-titre, badges, libellés de tuile et en majuscules", exemple: "Dr N’Guessan Paul · Médecine générale" },
  { classe: "text-corps", taille: "15 px", interligne: "1,5", usage: "Texte courant et par défaut (body), boutons, libellés de champ, messages, navigation, noms et heures en liste", exemple: "Ouattara Seydou, ECG de contrôle" },
  { classe: "text-saisie", taille: "16 px", interligne: "1,5", usage: "Champs de saisie uniquement : sous 16 px, Safari iOS zoome au toucher", exemple: "07 08 12 34 56" },
  { classe: "text-titre-carte", taille: "18 px", interligne: "1,25", usage: "Nom de la carte « compacte » (NextPatientCard), noms et heures en liste de l’Agenda", exemple: "Ouattara Seydou" },
  { classe: "text-titre-section", taille: "21 px", interligne: "1,25", usage: "Titres de section (mobile et ordinateur), de dialogue, d’état vide ou d’erreur, nom en carte (entete, empilee), chiffre de StatTile sm", exemple: "Ma journée", titre: true },
  { classe: "text-titre-ecran", taille: "28 px", interligne: "1,1", usage: "Titre d’écran mobile, salutation, nom mis en avant", exemple: "Bonjour Adjoua", titre: true },
  { classe: "text-chiffre", taille: "32 px", interligne: "1,1", usage: "Heure ou chiffre dans une carte, StatTile lg (mobile)", exemple: "09h30", titre: true },
  { classe: "text-chiffre-tuile", taille: "42 px", interligne: "1", usage: "Chiffre de StatTile md et xl (mobile)", exemple: "13", titre: true },
  { classe: "text-titre-page", taille: "42 px", interligne: "1,05", espacement: "−0,02 em", usage: "Titre d’écran sur ordinateur", exemple: "Vue d’ensemble", titre: true },
  { classe: "text-chiffre-grand", taille: "48 px", interligne: "1", usage: "Chiffre de StatTile lg sur ordinateur (AD-Bureau)", exemple: "13,0 %", titre: true },
  { classe: "text-affiche", taille: "56 px", interligne: "0,95", espacement: "−0,02 em", usage: "Accroche : connexion, chiffre de DashboardHero", exemple: "19", titre: true },
  { classe: "text-chiffre-geant", taille: "64 px", interligne: "1", usage: "Total du jour, heure du prochain patient, StatTile xl", exemple: "09h30", titre: true },
];

function Section({ id, title, description, children }: { id: string; title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 rounded-panneau bg-fond p-6 shadow-[inset_0_0_0_1px_var(--filet)] sm:p-8">
      <div>
        <h2 id={id} className="font-titre text-titre-section font-extrabold leading-normal tracking-tight">
          {title}
        </h2>
        {description && <p className="mt-1 text-detail text-texte-2">{description}</p>}
      </div>
      {children}
    </section>
  );
}

export default function KitPage() {
  const { theme } = useTheme();
  const { show } = useToast();

  const [phone, setPhone] = useState("0708123");
  const [phoneTouched, setPhoneTouched] = useState(true);
  const [search, setSearch] = useState("Kou");
  const [sms, setSms] = useState(true);
  const [medecin, setMedecin] = useState<string | null>("np");
  const [loading, setLoading] = useState(false);

  const phoneMessage = phoneTouched ? phoneError(phone) : null;

  return (
    <div className="min-h-screen bg-surface">
      <header className="bg-structure text-sur-structure">
        <BandeTissee />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-6">
          <div>
            <Logo surface="sombre" />
            <p className="mt-2 text-detail text-structure-texte-2">
              Kit de composants · thème actif : <strong>{theme === "bleu" ? "Bleu médical" : "Terracotta"}</strong>
            </p>
            <Link href="/kit/metier" className="mt-3 inline-flex h-11 items-center gap-2 rounded-bouton bg-accent-pale px-4 text-corps font-bold text-structure">
              Voir les composants métier →
            </Link>
          </div>
          <ThemeSwitcher surface="sombre" className="w-full max-w-sm" />
        </div>
      </header>

      <main className="mx-auto flex min-w-0 max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6">
        <Section id="palette" title="Palette" description="Variables CSS du thème actif. Changer de thème change toutes les valeurs, pas les noms.">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {TOKENS.map((t) => (
              <div key={t.name}>
                <div className="h-14 rounded-xl shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]" style={{ background: `var(--${t.name})` }} />
                <p className="mt-1.5 text-detail font-bold">{t.label}</p>
                <code className="text-detail text-texte-2">--{t.name}</code>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-3 rounded-carte bg-structure p-4 text-sur-structure">
            <p className="text-detail font-bold uppercase tracking-wider text-structure-texte-2">Voiles, uniquement sur fond structure</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { name: "voile", classe: "bg-voile", usage: "Survols, bloc profil, sélecteur de thème" },
                { name: "voile-fort", classe: "bg-voile-fort", usage: "Pastilles de compteurs, bouton d’un toast" },
              ].map((v) => (
                <div key={v.name} className={cn("flex flex-col gap-1 rounded-xl p-3", v.classe)}>
                  <span className="text-corps font-bold">Texte sur-structure</span>
                  <span className="text-detail text-structure-texte-2">{v.usage}</span>
                  <code className="text-detail text-accent-pale">--{v.name}</code>
                </div>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-detail font-bold uppercase tracking-wider text-texte-2">Rayons</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              {[
                { classe: "rounded-champ", taille: "16 px", usage: "Champs de saisie" },
                { classe: "rounded-bouton", taille: "16 px", usage: "Boutons" },
                { classe: "rounded-carte", taille: "20 px", usage: "Cartes, lignes de liste" },
                { classe: "rounded-bloc", taille: "24 px", usage: "Tuiles d’indicateur, carte de l’en-tête médecin" },
                { classe: "rounded-panneau", taille: "28 px", usage: "Panneaux, cartes mises en avant" },
                { classe: "rounded-b-entete", taille: "32 px", usage: "Bas des en-têtes mobiles" },
              ].map((r) => (
                <div key={r.classe}>
                  <div className={cn("h-16 bg-structure", r.classe)} />
                  <p className="mt-1.5 text-detail font-bold">
                    {r.taille} · {r.usage}
                  </p>
                  <code className="text-detail text-texte-2">{r.classe}</code>
                </div>
              ))}
            </div>
          </div>
        </Section>

        <Section
          id="typographie"
          title="Typographie"
          description="Treize jetons nommés par rôle (app/globals.css) ; l’échelle par défaut de Tailwind (text-sm, text-xl…) est désactivée. Une valeur de maquette se ramène au jeton le plus proche si l’écart est de 2 px au plus. Une classe leading-* ou tracking-* standard posée à côté l’emporte sur le jeton."
        >
          <div className="flex flex-wrap items-end gap-8">
            <div>
              <p className="font-titre text-chiffre-tuile font-extrabold tracking-tight">09h30</p>
              <p className="text-detail text-texte-2">Bricolage Grotesque (font-titre) — titres, heures, chiffres</p>
            </div>
            <div className="max-w-md">
              <p className="text-corps leading-relaxed">
                <strong>Figtree</strong> (font-sans) — texte et interface. Ouattara Seydou, ECG de contrôle, Dr Yao Kouadio.
              </p>
              <p className="text-detail text-texte-2">400 · 600 · 700 · 800</p>
            </div>
          </div>
          <ul className="flex flex-col divide-y divide-filet rounded-carte bg-surface px-4 sm:px-5">
            {ECHELLE.map((e) => (
              <li key={e.classe} className="flex flex-col gap-1 py-4 lg:flex-row lg:items-center lg:gap-6">
                <p className={cn("min-w-0 truncate lg:flex-1", e.classe, e.titre && "font-titre font-extrabold")}>{e.exemple}</p>
                <div className="lg:w-80 lg:shrink-0">
                  <code className="text-detail font-bold">{e.classe}</code>
                  <p className="text-detail text-texte-2">
                    {e.taille} · interligne {e.interligne}
                    {e.espacement && ` · lettres ${e.espacement}`} — {e.usage}
                  </p>
                </div>
              </li>
            ))}
            <li className="flex flex-col gap-1 py-4 lg:flex-row lg:items-center lg:gap-6">
              <p className="min-w-0 text-detail font-bold uppercase tracking-wider text-texte-2 lg:flex-1">Prochain patient · dans 10 min</p>
              <div className="lg:w-80 lg:shrink-0">
                <code className="text-detail font-bold">text-detail font-bold uppercase tracking-wider</code>
                <p className="text-detail text-texte-2">Libellé en majuscules : pas de jeton propre, l’espacement standard suffit</p>
              </div>
            </li>
          </ul>
        </Section>

        <Section id="marque" title="Marque">
          <div className="flex flex-wrap items-center gap-6">
            <Logo />
            <Logo size={32} />
            <LogoMark size={64} />
            <LogoMark size={24} />
            <span className="rounded-2xl bg-structure p-3">
              <Logo surface="sombre" size={36} />
            </span>
          </div>
          <div className="flex flex-col gap-3">
            <BandeTissee />
            <div className="flex items-center gap-3 text-corps text-texte-2">
              <Zigzag /> Pause · 12h00 – 14h00 <Zigzag />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="relative overflow-hidden rounded-b-entete bg-structure px-5 pb-6 pt-4 text-corps text-sur-structure">
              FriseTriangles : pied d’un en-tête sur fond structure (DashboardHero).
              <div className="absolute inset-x-0 bottom-0">
                <FriseTriangles />
              </div>
            </div>
            <div className="relative min-h-28 overflow-hidden rounded-panneau bg-accent-pale p-5 text-corps text-accent-pale-texte">
              <p className="relative z-10 max-w-60">ZigzagCoin : décor d’angle de la carte mise en avant, à 35 % d’opacité, sous le contenu.</p>
              <ZigzagCoin />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Avatar nom="Kouassi Aya" size="sm" />
            <Avatar nom="Kouassi Aya" />
            <Avatar nom="Kouassi Aya" size="lg" />
            <span className="flex items-center gap-3 rounded-2xl bg-structure p-3 text-corps text-sur-structure">
              <Avatar nom="Yapi Adjoua" variante="profil" /> Avatar « profil » (utilisateur connecté)
            </span>
          </div>
        </Section>

        <Section id="boutons" title="Boutons" description="Hauteur 44 px (sm, minimum tactile), 48 px (md) ou 56 px (lg). L'état de chargement bloque le bouton.">
          <div className="flex flex-wrap gap-3">
            <Button icon={<Icon name="plus" strokeWidth={2.4} />}>Nouveau RDV</Button>
            <Button variant="structure" icon={<Icon name="check" strokeWidth={2.6} />}>
              Marquer honoré
            </Button>
            <Button variant="secondaire">Secondaire</Button>
            <Button variant="danger-contour">Annuler le RDV…</Button>
            <Button variant="danger">Confirmer l’annulation</Button>
            <Button variant="fantome">Fantôme</Button>
            <Button disabled>Désactivé</Button>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              size="lg"
              loading={loading}
              loadingLabel="Connexion…"
              onClick={() => {
                setLoading(true);
                setTimeout(() => setLoading(false), 1800);
              }}
            >
              Se connecter
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 rounded-panneau bg-accent-pale p-5">
            <span className="mr-2 text-detail font-semibold text-accent-pale-texte">Taille sm, sur carte « Prochain arrivant » :</span>
            <Button variant="structure" size="sm">
              Patient arrivé
            </Button>
            <Button variant="contour" size="sm">
              Appeler
            </Button>
          </div>
        </Section>

        <Section id="champs" title="Champs de formulaire" description="Libellé, aide et erreur sont reliés au champ (aria-describedby).">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Nom">
              <Input defaultValue="Kouassi" />
            </Field>
            <Field label="Prénoms">
              <Input defaultValue="Aya" />
            </Field>
            <Field label="Mot de passe" error="Email ou mot de passe incorrect.">
              <PasswordInput defaultValue="palmiers2026" />
            </Field>
            <Field
              label="Téléphone"
              hint={phoneMessage ? undefined : <>Envoyé à l’API : <span className="whitespace-nowrap">{formatInternational(phone)}</span></>}
              error={phoneMessage ?? undefined}
            >
              <PhoneInput value={phone} onValueChange={setPhone} onBlur={() => setPhoneTouched(true)} />
            </Field>
            <Field label="Spécialité">
              <Select defaultValue="mg">
                <option value="mg">Médecine générale</option>
                <option value="ped">Pédiatrie</option>
                <option value="gyn">Gynécologie</option>
                <option value="car">Cardiologie</option>
              </Select>
            </Field>
            <Field label="Date de naissance" hint="Format jj/mm/aaaa">
              <Input defaultValue="14/03/1981" inputMode="numeric" />
            </Field>
            <Field label="Précisions" optional className="md:col-span-2">
              <Textarea defaultValue="Contrôle après traitement pour fièvre persistante." />
            </Field>
            <div className="md:col-span-2">
              <SearchInput label="Rechercher un patient par nom ou téléphone" placeholder="Nom ou téléphone" value={search} onChange={(e) => setSearch(e.target.value)} onClear={() => setSearch("")} />
            </div>
          </div>
        </Section>

        <Section id="choix" title="Choix et réglages">
          <div className="grid gap-5 md:grid-cols-2">
            <RadioCards
              legend="Avec quel médecin ?"
              value={medecin}
              onValueChange={setMedecin}
              options={[
                { value: "np", label: "Dr N’Guessan Paul", description: "Médecine générale · libre aujourd’hui 11h30", leading: <Initiales>NP</Initiales> },
                { value: "kd", label: "Dr Kambiré Désiré", description: "Médecine générale · libre mardi 8 à 08h30", leading: <Initiales>KD</Initiales> },
                { value: "ec", label: "Dr Ehui Clarisse", description: "En congé jusqu’au 14 décembre", leading: <Initiales>EC</Initiales>, disabled: true },
              ]}
            />
            <div className="flex flex-col gap-3">
              <Switch checked={sms} onCheckedChange={setSms} label="Rappel par SMS la veille" description={<>au <span className="whitespace-nowrap">+225 07 49 12 70 44</span></>} />
              <Switch checked={false} onCheckedChange={() => undefined} label="Médecin actif" description="Exemple désactivé" disabled />
            </div>
          </div>
        </Section>

        <Section id="statuts" title="Statuts de rendez-vous" description="Couleur + icône + libellé, contrastes AA dans les deux thèmes.">
          <div className="flex flex-wrap gap-3">
            {STATUTS_RDV.map((s) => (
              <StatusBadge key={s} statut={s} />
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {STATUTS_RDV.map((s) => (
              <StatusBadge key={s} statut={s} size="md" />
            ))}
          </div>
        </Section>

        <Section
          id="tuiles"
          title="Tuiles d’indicateur"
          description="StatTile : un chiffre et son libellé. Taille md (tableau de bord ordinateur, rayon 24) ou sm (en-tête mobile). Tailles lg et xl (vue d’ensemble Admin) : libellé en haut, complément sur la ligne du chiffre, ligne de détail ; plus petites sous 1024 px. Le ton « voile » se pose uniquement sur un fond structure."
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <StatTile ton="structure" valeur={2} libelle="honorés" />
            <StatTile ton="surface" valeur={6} libelle="restants" />
            <StatTile ton="accent-pale" valeur="5 / 6" libelle="médecins actifs" />
            <StatTile ton="danger-pale" valeur="8,8 %" libelle="taux d’annulation" />
          </div>
          <p className="text-detail font-bold uppercase tracking-wider text-texte-2">Tailles xl et lg · vue d’ensemble Admin</p>
          <div className="flex flex-wrap gap-3.5">
            <StatTile
              taille="xl"
              ton="structure"
              className="flex-[2_1_280px]"
              libelle="RDV de la semaine"
              valeur={68}
              complement={`${formatVariation(0.09)} vs semaine 49`}
              detail="dont 41 honorés, 6 annulés, 3 absents, 18 à venir"
            />
            <StatTile taille="lg" ton="danger-pale" className="flex-[1_1_200px]" libelle="Taux d’annulation" valeur={formatPourcentage(6 / 68)} detail="Objectif : sous 10 %" />
            <StatTile taille="lg" ton="accent-pale" className="flex-[1_1_200px]" libelle="Médecins actifs" valeur="5 / 6" detail="Dr Ehui Clarisse · en congé" />
            <StatTile taille="lg" ton="surface" className="flex-[1_1_200px]" libelle="Nouveaux patients" valeur={11} detail="cette semaine" />
          </div>
          <div className="rounded-panneau bg-structure p-5">
            <p className="mb-3 text-detail font-bold uppercase tracking-wider text-structure-texte-2">Ton voile, taille sm · sur fond structure</p>
            <div className="grid max-w-[350px] grid-cols-3 gap-2">
              <StatTile ton="voile" taille="sm" valeur={2} libelle="honorés" />
              <StatTile ton="voile" taille="sm" valeur={6} libelle="restants" />
              <StatTile ton="voile" taille="sm" valeur={2} libelle="absent / annulé" />
            </div>
          </div>
        </Section>

        <Section id="etats" title="États : vide, chargement, erreur, hors connexion">
          <div className="grid gap-5 md:grid-cols-3">
            <div className="rounded-panneau bg-surface shadow-[inset_0_0_0_1px_var(--filet)]">
              <EmptyState
                title="Aucun rendez-vous aujourd’hui"
                description="La journée de Dr Koné Mariam est entièrement libre."
                action={<Button icon={<Icon name="plus" strokeWidth={2.4} />}>Créer un rendez-vous</Button>}
              />
            </div>
            <div className="rounded-panneau bg-surface p-6 shadow-[inset_0_0_0_1px_var(--filet)]">
              <p className="mb-3 text-corps font-semibold text-texte-2">Chargement des patients…</p>
              <SkeletonList rows={4} label="Chargement des patients" />
              <Skeleton className="mt-4 h-20 rounded-carte" />
            </div>
            <div className="rounded-panneau bg-surface p-6 shadow-[inset_0_0_0_1px_var(--filet)]">
              <ErrorState
                title="Impossible de charger les patients"
                description="Le serveur de la clinique ne répond pas. Vos données ne sont pas perdues."
                code="ERR-PAT-500"
                action={<Button variant="secondaire">Réessayer</Button>}
              />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Notice ton="info" titre="Votre session a expiré">
              Par sécurité, reconnectez-vous pour continuer. Vous reviendrez ensuite à la page que vous consultiez.
            </Notice>
            <Notice ton="erreur">Adresse e-mail ou mot de passe incorrect.</Notice>
            <Notice ton="hors-ligne" titre="Hors connexion." className="md:col-span-2">
              Données de 09h12. Les modifications reprendront au retour du réseau.
            </Notice>
          </div>
        </Section>

        <Section id="toasts" title="Messages (toasts)" description="Succès : 6 s, avec « Annuler ». Erreur : reste affichée jusqu’à une action.">
          <div className="flex flex-wrap gap-3">
            <Button
              variant="structure"
              onClick={() =>
                show({
                  message: (
                    <>
                      <strong>Bamba Koffi</strong> est marqué honoré.
                    </>
                  ),
                  action: { label: "Annuler", onAction: () => show({ message: "Statut rétabli : Planifié." }) },
                })
              }
            >
              Afficher un succès
            </Button>
            <Button
              variant="danger-contour"
              onClick={() =>
                show({
                  kind: "erreur",
                  message: (
                    <>
                      <strong>Échec de l’enregistrement.</strong> Vos données sont conservées.
                    </>
                  ),
                  action: { label: "Réessayer", onAction: () => undefined },
                })
              }
            >
              Afficher une erreur
            </Button>
          </div>
        </Section>

        <Section id="icones" title="Icônes maison" description={`${ICON_NAMES.length} icônes au trait, 24 × 24, couleur héritée.`}>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-8">
            {ICON_NAMES.map((name) => (
              <li key={name} className="flex flex-col items-center gap-2 rounded-2xl bg-surface p-3 text-center shadow-[inset_0_0_0_1px_var(--filet)]">
                <Icon name={name} size={24} />
                <code className="text-mini text-texte-2">{name}</code>
              </li>
            ))}
          </ul>
          <div className="flex items-center gap-3 text-corps text-texte-2">
            <TrianglesVides /> Signature des états vides
          </div>
        </Section>
      </main>
    </div>
  );
}

function Initiales({ children }: { children: ReactNode }) {
  return (
    <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-honore-bg font-bold text-honore-fg">
      {children}
    </span>
  );
}
