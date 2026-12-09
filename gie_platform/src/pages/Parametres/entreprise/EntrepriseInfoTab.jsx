import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ImagePlus, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import LoadingState from "../../../components/ui/LoadingState";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import {
  getEntrepriseProfile,
  updateEntrepriseProfile,
} from "../../../services/entrepriseService";
import { getLienQuitus } from "../../../services/quitusLinkService";
import EntrepriseMatriculeFields from "./EntrepriseMatriculeFields";

const fieldLabelClass =
  "mb-1 block text-left text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]";
const fieldInputClass =
  "box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-left text-sm text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-[var(--brand-primary,#2563EB)] focus:ring-2 focus:ring-[var(--brand-primary,#2563EB)]/20";

function QuitusBadge({ label, value, tone = "default" }) {
  if (!value) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[4px] border px-2 py-1 text-xs font-semibold",
        tone === "groupe" &&
          "border-blue-200 bg-blue-50 text-[var(--Couleurs-Primaire-950,#1E3A8A)]",
        tone === "filiale" && "border-sky-200 bg-sky-50 text-sky-900",
        tone === "societe" && "border-slate-200 bg-slate-50 text-slate-800",
        tone === "default" && "border-slate-200 bg-white text-slate-700",
      )}
    >
      {label ? <em className="not-italic font-medium text-slate-500">{label}</em> : null}
      <strong className="font-bold">{value}</strong>
    </span>
  );
}

function affichage(valeur) {
  const texte = typeof valeur === "string" ? valeur.trim() : valeur;
  if (texte == null || texte === "") return null;
  return String(texte);
}

function cellule(valeur) {
  const affiche = affichage(valeur);
  return {
    texte: affiche || "—",
    vide: !affiche,
  };
}

function CompanyLogo({
  logoUrl,
  companyName,
  emptyLabel = "Ajouter un logo",
  className,
}) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`Logo ${companyName || "entreprise"}`}
        className={cn("pe-identity__logo-img object-cover", className)}
      />
    );
  }

  const initiales = String(companyName || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || "")
    .join("");

  return (
    <div
      className={cn("pe-identity__logo-empty", className)}
      role="img"
      aria-label={emptyLabel}
    >
      <span className="pe-identity__logo-initiales" aria-hidden>
        {initiales || "?"}
      </span>
    </div>
  );
}

export default function EntrepriseInfoTab({ onGoToQuitus }) {
  const [profile, setProfile] = useState(null);
  const [lien, setLien] = useState(() => getLienQuitus());
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const logoInputRef = useRef(null);

  const loadProfile = useCallback(() => {
    setLien(getLienQuitus());
    return getEntrepriseProfile()
      .then(setProfile)
      .catch(() =>
        window.alert("Impossible de charger les informations entreprise."),
      );
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const openEdit = () => {
    setDraft({ ...profile });
    setEditOpen(true);
  };

  const handleLogoFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      window.alert("Veuillez sélectionner une image (PNG, JPG, SVG…).");
      e.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      window.alert("L'image ne doit pas dépasser 2 Mo.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setDraft((d) => ({ ...d, logoUrl: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const actuel = getLienQuitus();
      // Pays / ville ne se saisissent plus ici : héritage Quitus si lié.
      const payload = {
        ...draft,
        // Le nom n'est pas modifiable ici (super-admin uniquement).
        companyName: profile.companyName,
        country: actuel?.filialeNom || draft.country || "",
        city: draft.city || "",
      };
      const updated = await updateEntrepriseProfile(payload);
      setProfile(updated);
      setLien(actuel);
      setEditOpen(false);
    } catch (err) {
      window.alert(err.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return <LoadingState variant="entreprise" label="Chargement de la fiche entreprise…" />;
  }

  const draftLogoUrl = draft.logoUrl || null;
  const groupe = affichage(lien?.groupeLibelle);
  const filiale = affichage(lien?.filialeNom);
  const societeQuitus = affichage(lien?.legalName);
  const metaLieu = lien
    ? [groupe, filiale, societeQuitus].filter(Boolean).join(" · ")
    : null;

  const colonnes = [
    { cle: "nom", label: "Nom", valeur: profile.companyName },
    { cle: "groupe", label: "Groupe", valeur: groupe },
    { cle: "filiale", label: "Filiale", valeur: filiale },
    { cle: "phone", label: "Téléphone", valeur: profile.phone },
    { cle: "email", label: "E-mail", valeur: profile.email },
    { cle: "address", label: "Adresse", valeur: profile.address },
  ];

  const manquantsOps = [profile.companyName, profile.phone, profile.email, profile.address].filter(
    (valeur) => !affichage(valeur),
  ).length;
  const manqueQuitus = !lien;
  const ficheOpsIncomplete = manquantsOps >= 2;

  return (
    <>
      <article className="pe-info-sheet">
        <header className="pe-identity">
          <CompanyLogo
            logoUrl={profile.logoUrl}
            companyName={profile.companyName}
          />
          <div className="pe-identity__texte">
            <p className="pe-identity__eyebrow">Entreprise</p>
            <h2 className="pe-identity__nom">{profile.companyName || "Sans nom"}</h2>
            <p className="pe-identity__meta">
              {metaLieu || "Groupe / filiale via Quitus — non associé"}
              {affichage(profile.email) ? ` · ${profile.email}` : ""}
            </p>
          </div>
          <div className="pe-identity__actions">
            {ficheOpsIncomplete ? (
              <button
                type="button"
                className="pe-btn pe-btn--primary"
                onClick={openEdit}
              >
                Compléter la fiche
              </button>
            ) : null}
            <button
              type="button"
              className="pe-btn pe-btn--edit"
              onClick={openEdit}
            >
              Modifier
            </button>
          </div>
        </header>

        {lien ? (
          <div className="flex flex-wrap items-center gap-2" aria-label="Structure Quitus">
            <QuitusBadge label="Groupe" value={groupe || "—"} tone="groupe" />
            <QuitusBadge label="Filiale" value={filiale || "—"} tone="filiale" />
            <QuitusBadge label="Société" value={societeQuitus || "—"} tone="societe" />
            <QuitusBadge label="Devise" value={affichage(lien.currencyCode)} />
          </div>
        ) : manqueQuitus ? (
          <div className="flex flex-col gap-3 rounded-lg border border-amber-300/80 bg-amber-50 px-3.5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
            <p className="m-0 text-sm font-semibold leading-snug text-amber-950">
              Associez une société Quitus pour récupérer le groupe et la filiale / pays.
              Ville et pays ne se saisissent plus ici.
            </p>
            {typeof onGoToQuitus === "function" ? (
              <button
                type="button"
                onClick={onGoToQuitus}
                className="pe-btn pe-btn--primary shrink-0 gap-2 px-4 py-2.5 text-sm font-bold shadow-sm"
              >
                Aller à Quitus
                <ArrowRight className="size-4 shrink-0" aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}

        {ficheOpsIncomplete ? (
          <div className="rounded-lg border border-blue-200/70 bg-blue-50/70 px-3 py-2.5 text-sm font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
            {manquantsOps} coordonnées opérationnelles manquent encore (téléphone, e-mail,
            adresse…).
          </div>
        ) : null}

        <div className="pe-info-table-wrap">
          <table className="pe-info-table">
            <caption className="pe-info-table__caption">
              Coordonnées — groupe et filiale issus de Quitus
            </caption>
            <thead>
              <tr>
                {colonnes.map((col) => (
                  <th key={col.cle} scope="col">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                {colonnes.map((col) => {
                  const { texte, vide } = cellule(col.valeur);
                  return (
                    <td key={col.cle} className={vide ? "is-empty" : undefined}>
                      {texte}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>

        <section className="pe-matricule-panel" aria-label="Matricule employés">
          <div className="pe-matricule-panel__head">
            <h3 className="pe-matricule-panel__title">Matricule employés</h3>
            <p className="pe-matricule-panel__desc">
              — Préfixe utilisé pour générer les matricules RH
            </p>
          </div>
          <EntrepriseMatriculeFields
            companyName={profile.companyName}
            matriculePrefix={profile.matriculePrefix}
            nextMatriculePreview={profile.nextMatriculePreview}
            onUpdated={setProfile}
          />
        </section>
      </article>

      <SurfaceModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        className="!flex !max-h-[calc(100dvh-1.5rem)] !w-[min(720px,calc(100vw-1.5rem))] !max-w-[720px] !flex-col !overflow-hidden !p-0 !text-left"
        ariaLabel="Modifier l'entreprise"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
          <div className="min-w-0 text-left">
            <h3 className="m-0 text-base font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
              Modifier l&apos;entreprise
            </h3>
            <p className="m-0 truncate text-[11px] text-slate-500">
              Groupe / filiale via Quitus · coordonnées GIE ici
            </p>
          </div>
          <button
            type="button"
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            onClick={() => setEditOpen(false)}
            aria-label="Fermer"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <form
          className="flex min-h-0 flex-1 flex-col text-left"
          onSubmit={handleSave}
        >
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3">
            {lien ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <QuitusBadge tone="groupe" value={groupe || "Groupe"} />
                <QuitusBadge label="Filiale" value={filiale || "—"} tone="filiale" />
                <QuitusBadge label="Société" value={societeQuitus || "—"} tone="societe" />
              </div>
            ) : (
              <div className="flex flex-col gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                <p className="m-0 text-xs font-semibold leading-snug text-amber-950">
                  Aucun lien Quitus — associez une société pour le groupe / la filiale.
                </p>
                {typeof onGoToQuitus === "function" ? (
                  <button
                    type="button"
                    className="pe-btn pe-btn--primary shrink-0 gap-1.5 px-3 py-1.5 text-xs font-bold"
                    onClick={() => {
                      setEditOpen(false);
                      onGoToQuitus();
                    }}
                  >
                    Aller à Quitus
                    <ArrowRight className="size-3.5 shrink-0" aria-hidden />
                  </button>
                ) : null}
              </div>
            )}

            <div className="flex items-center gap-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2">
              <CompanyLogo
                logoUrl={draftLogoUrl}
                companyName={draft.companyName}
                emptyLabel="Aucun logo"
                className="!size-10 !shrink-0 !rounded-md"
              />
              <div className="min-w-0 flex-1">
                <p className="m-0 text-xs font-semibold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
                  Logo
                </p>
                <p className="m-0 text-[11px] text-slate-500">PNG, JPG, SVG — 2 Mo max.</p>
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                className="hidden"
                onChange={handleLogoFile}
              />
              <div className="flex shrink-0 gap-1.5">
                <button
                  type="button"
                  className="pe-btn pe-btn--primary gap-1 px-2.5 py-1.5 text-xs"
                  onClick={() => logoInputRef.current?.click()}
                >
                  <ImagePlus className="size-3.5" aria-hidden />
                  {draftLogoUrl ? "Changer" : "Ajouter"}
                </button>
                {draftLogoUrl ? (
                  <button
                    type="button"
                    className="pe-btn pe-btn--ghost gap-1 px-2 py-1.5 text-xs text-red-700"
                    onClick={() => setDraft((d) => ({ ...d, logoUrl: null }))}
                    aria-label="Supprimer le logo"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-left">
              <span className={fieldLabelClass}>Nom de l&apos;entreprise</span>
              <p className="m-0 text-sm font-semibold text-slate-900">
                {draft.companyName || "—"}
              </p>
              <p className="m-0 mt-1 text-[11px] text-slate-500">
                Réservé à l&apos;équipe GIE — contactez le support pour un changement de
                raison sociale.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-left">
                <span className={fieldLabelClass}>Téléphone</span>
                <input
                  className={fieldInputClass}
                  type="tel"
                  value={draft.phone || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, phone: e.target.value }))
                  }
                  placeholder="+229 …"
                />
              </label>
              <label className="block text-left">
                <span className={fieldLabelClass}>E-mail</span>
                <input
                  className={fieldInputClass}
                  type="email"
                  value={draft.email || ""}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, email: e.target.value }))
                  }
                  placeholder="contact@entreprise.com"
                />
              </label>
            </div>

            <label className="block text-left">
              <span className={fieldLabelClass}>Adresse du site</span>
              <input
                className={fieldInputClass}
                value={draft.address || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, address: e.target.value }))
                }
                placeholder="Adresse opérationnelle"
              />
            </label>
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
            <button
              type="button"
              className="pe-btn pe-btn--ghost px-3 py-1.5 text-sm"
              onClick={() => setEditOpen(false)}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="pe-btn pe-btn--primary px-4 py-1.5 text-sm font-bold"
              disabled={saving}
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </SurfaceModal>
    </>
  );
}
