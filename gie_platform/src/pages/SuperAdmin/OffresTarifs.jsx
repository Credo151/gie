import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  ExternalLink,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ADMIN_BASE, TARIFS } from "../../constants/routes";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import SurfaceModal from "../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import AppToast from "../../components/ui/AppToast";
import PricingCards, { BillingToggle } from "../../components/features/pricing/PricingCards";
import { BILLING_MONTHLY } from "../../components/features/pricing/pricingBilling";
import {
  createPricingPlan,
  deletePricingPlan,
  getPricingPlans,
  reorderPricingPlans,
  updatePricingPlan,
} from "../../services/pricingPlansService";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import { GIE_ROLE_LABELS } from "../../constants/platformRoles";

const CURRENCIES = ["XOF", "XAF", "EUR", "USD", "CDF", "GNF"];

const EMPTY_PLAN = {
  name: "",
  tagline: "",
  badge: "",
  highlighted: false,
  priceMonthly: "",
  priceYearly: "",
  currency: "XOF",
  priceLabel: "",
  priceCaption: "",
  maxEmployees: "",
  features: [""],
  ctaLabel: "",
  ctaUrl: "",
  status: "draft",
};

const labelClass = "flex flex-col gap-1 text-[12px] font-semibold text-slate-600";
const inputClass =
  "h-9 rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-normal text-slate-900 outline-none focus:border-[#557C91] focus:ring-2 focus:ring-[#557C91]/20";
const iconButton =
  "inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md !border !border-solid !border-slate-300 !bg-white !p-0 !text-slate-600 hover:!border-slate-400 hover:!bg-slate-50 hover:!text-slate-900 disabled:cursor-not-allowed disabled:opacity-40";

function toDraft(plan) {
  if (!plan) return { ...EMPTY_PLAN, features: [""] };
  return {
    ...EMPTY_PLAN,
    ...plan,
    tagline: plan.tagline || "",
    badge: plan.badge || "",
    priceMonthly: plan.priceMonthly ?? "",
    priceYearly: plan.priceYearly ?? "",
    priceLabel: plan.priceLabel || "",
    priceCaption: plan.priceCaption || "",
    maxEmployees: plan.maxEmployees ?? "",
    features: plan.features?.length ? [...plan.features] : [""],
    ctaLabel: plan.ctaLabel || "",
    ctaUrl: plan.ctaUrl || "",
  };
}

/** Brouillon du formulaire → forme attendue par l'API (et par l'aperçu). */
function toPayload(draft) {
  const number = (value) => (String(value).trim() === "" ? null : Number(String(value).replace(/\s/g, "").replace(",", ".")));
  return {
    ...draft,
    priceMonthly: number(draft.priceMonthly),
    priceYearly: number(draft.priceYearly),
    maxEmployees: number(draft.maxEmployees),
    features: draft.features.map((f) => f.trim()).filter(Boolean),
  };
}

function priceSummary(plan) {
  const format = (n) => new Intl.NumberFormat("fr-FR").format(n);
  const parts = [];
  if (plan.priceMonthly != null) parts.push(`${format(plan.priceMonthly)} ${plan.currency} / mois`);
  if (plan.priceYearly != null) parts.push(`${format(plan.priceYearly)} ${plan.currency} / an`);
  if (!parts.length) parts.push(plan.priceLabel || "Sur devis");
  return parts.join(" · ");
}

function PlanEditor({ open, plan, onClose, onSaved, onError }) {
  const [draft, setDraft] = useState(() => toDraft(plan));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setDraft(toDraft(plan));
      setError("");
    }
  }, [open, plan]);

  const set = (key, value) => setDraft((prev) => ({ ...prev, [key]: value }));
  const setFeature = (index, value) =>
    setDraft((prev) => ({
      ...prev,
      features: prev.features.map((f, i) => (i === index ? value : f)),
    }));
  const addFeature = () => setDraft((prev) => ({ ...prev, features: [...prev.features, ""] }));
  const removeFeature = (index) =>
    setDraft((prev) => {
      const next = prev.features.filter((_, i) => i !== index);
      return { ...prev, features: next.length ? next : [""] };
    });
  const moveFeature = (index, delta) =>
    setDraft((prev) => {
      const next = [...prev.features];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, features: next };
    });

  const previewPlan = useMemo(() => {
    const payload = toPayload(draft);
    return {
      ...payload,
      id: "preview",
      name: payload.name || "Nom de l'offre",
      priceMonthly: Number.isFinite(payload.priceMonthly) ? payload.priceMonthly : null,
      priceYearly: Number.isFinite(payload.priceYearly) ? payload.priceYearly : null,
      maxEmployees: Number.isFinite(payload.maxEmployees) ? payload.maxEmployees : null,
    };
  }, [draft]);
  const [previewBilling, setPreviewBilling] = useState(BILLING_MONTHLY);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = toPayload(draft);
      const saved = plan?.id
        ? await updatePricingPlan(plan.id, payload)
        : await createPricingPlan(payload);
      onSaved(saved, !plan?.id);
    } catch (err) {
      setError(err.message || "Enregistrement impossible.");
      onError?.(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={() => !saving && onClose()}
      className="!flex !max-h-[calc(100dvh-1.5rem)] !w-[min(1080px,calc(100vw-1.5rem))] !max-w-[1080px] !flex-col !overflow-hidden !p-0 !text-left"
      ariaLabel={plan?.id ? "Modifier l'offre" : "Nouvelle offre"}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
        <h3 className="m-0 text-base font-bold text-[#1A2630]">
          {plan?.id ? `Modifier l'offre « ${plan.name} »` : "Nouvelle offre"}
        </h3>
        <button type="button" className={iconButton} onClick={onClose} aria-label="Fermer">
          <X className="size-4" aria-hidden />
        </button>
      </div>

      <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit}>
        <div className="grid min-h-0 flex-1 gap-0 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-5 px-5 py-4">
            {error ? (
              <p className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                {error}
              </p>
            ) : null}

            <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
              <legend className="mb-2 text-[13px] font-bold text-slate-800">Présentation</legend>
              <label className={labelClass}>
                Nom de l'offre *
                <input className={inputClass} value={draft.name} maxLength={60} required onChange={(e) => set("name", e.target.value)} placeholder="Business" />
              </label>
              <label className={labelClass}>
                Badge (facultatif)
                <input className={inputClass} value={draft.badge} maxLength={30} onChange={(e) => set("badge", e.target.value)} placeholder="Recommandé" />
              </label>
              <label className={cn(labelClass, "sm:col-span-2")}>
                Accroche
                <input className={inputClass} value={draft.tagline} maxLength={200} onChange={(e) => set("tagline", e.target.value)} placeholder="Pour les entreprises en croissance" />
              </label>
              <label className="flex items-center gap-2 text-[13px] font-semibold text-slate-700 sm:col-span-2">
                <input type="checkbox" checked={draft.highlighted} onChange={(e) => set("highlighted", e.target.checked)} />
                Mettre cette offre en avant (carte encadrée)
              </label>
            </fieldset>

            <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-3">
              <legend className="mb-2 text-[13px] font-bold text-slate-800">Prix</legend>
              <label className={labelClass}>
                Prix mensuel
                <input className={inputClass} inputMode="decimal" value={draft.priceMonthly} onChange={(e) => set("priceMonthly", e.target.value)} placeholder="150000" />
              </label>
              <label className={labelClass}>
                Prix annuel
                <input className={inputClass} inputMode="decimal" value={draft.priceYearly} onChange={(e) => set("priceYearly", e.target.value)} placeholder="1500000" />
              </label>
              <label className={labelClass}>
                Devise
                <select className={inputClass} value={draft.currency} onChange={(e) => set("currency", e.target.value)}>
                  {CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                Libellé de prix
                <input className={inputClass} value={draft.priceLabel} maxLength={40} onChange={(e) => set("priceLabel", e.target.value)} placeholder="Sur devis / À partir de" />
              </label>
              <label className={cn(labelClass, "sm:col-span-2")}>
                Mention sous le prix
                <input className={inputClass} value={draft.priceCaption} maxLength={80} onChange={(e) => set("priceCaption", e.target.value)} placeholder="HT, par entreprise" />
              </label>
              <p className="m-0 text-[11px] text-slate-500 sm:col-span-3">
                Sans prix, le libellé s'affiche à la place (ex. « Sur devis »). Avec un prix, il
                s'affiche au-dessus (ex. « À partir de »). Le sélecteur Mensuel / Annuel apparaît dès
                qu'une offre publiée a un prix annuel.
              </p>
            </fieldset>

            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-2 text-[13px] font-bold text-slate-800">Éléments de l'offre</legend>
              <label className={cn(labelClass, "mb-3 max-w-[260px]")}>
                Employés inclus (vide = non affiché)
                <input className={inputClass} type="number" min={1} step={1} value={draft.maxEmployees} onChange={(e) => set("maxEmployees", e.target.value)} placeholder="300" />
              </label>
              <div className="space-y-2">
                {draft.features.map((feature, index) => (
                  <div key={index} className="flex items-center gap-1.5">
                    <input
                      className={cn(inputClass, "min-w-0 flex-1")}
                      value={feature}
                      maxLength={140}
                      onChange={(e) => setFeature(index, e.target.value)}
                      placeholder={`Élément ${index + 1} (ex. Paie et bulletins)`}
                      aria-label={`Élément ${index + 1}`}
                    />
                    <button type="button" className={iconButton} disabled={index === 0} onClick={() => moveFeature(index, -1)} aria-label="Monter">
                      <ArrowUp className="size-3.5" aria-hidden />
                    </button>
                    <button type="button" className={iconButton} disabled={index === draft.features.length - 1} onClick={() => moveFeature(index, 1)} aria-label="Descendre">
                      <ArrowDown className="size-3.5" aria-hidden />
                    </button>
                    <button type="button" className={iconButton} onClick={() => removeFeature(index)} aria-label="Retirer">
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="mt-2 inline-flex cursor-pointer items-center gap-1 !border-0 !bg-transparent !p-0 text-[13px] font-semibold text-[#3f6377] hover:underline disabled:opacity-50"
                onClick={addFeature}
                disabled={draft.features.length >= 20}
              >
                <Plus className="size-3.5" aria-hidden /> Ajouter un élément
              </button>
            </fieldset>

            <fieldset className="m-0 grid gap-3 border-0 p-0 sm:grid-cols-2">
              <legend className="mb-2 text-[13px] font-bold text-slate-800">Bouton et publication</legend>
              <label className={labelClass}>
                Texte du bouton
                <input className={inputClass} value={draft.ctaLabel} maxLength={40} onChange={(e) => set("ctaLabel", e.target.value)} placeholder="Commencer" />
              </label>
              <label className={labelClass}>
                Lien du bouton (vide = inscription)
                <input className={inputClass} value={draft.ctaUrl} maxLength={300} onChange={(e) => set("ctaUrl", e.target.value)} placeholder="/inscription ou mailto:contact@…" />
              </label>
              <label className={labelClass}>
                Statut
                <select className={inputClass} value={draft.status} onChange={(e) => set("status", e.target.value)}>
                  <option value="draft">Brouillon (invisible au public)</option>
                  <option value="published">Publiée (visible sur la page des tarifs)</option>
                </select>
              </label>
            </fieldset>
          </div>

          <aside className="border-t border-slate-200 bg-[#F3F5F5] px-5 py-4 lg:border-t-0 lg:border-l">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12px] font-bold tracking-wide text-slate-500 uppercase">Aperçu</span>
              <BillingToggle billing={previewBilling} onChange={setPreviewBilling} plans={[previewPlan]} />
            </div>
            <PricingCards plans={[previewPlan]} billing={previewBilling} preview className="!max-w-none sm:!grid-cols-1" />
          </aside>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-5 py-3">
          <button type="button" className="pe-btn pe-btn--ghost px-3 py-1.5 text-sm" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={saving || !draft.name.trim()}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}

export default function OffresTarifs() {
  const currentUser = authService.getUser();
  const canManage = isStrictSuperAdmin(currentUser);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState({ open: false, plan: null });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [showDrafts, setShowDrafts] = useState(false);
  const [billing, setBilling] = useState(BILLING_MONTHLY);
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const notify = useCallback((message, tone = "success") => setToast({ open: true, message, tone }), []);
  const closeToast = useCallback(() => setToast((t) => ({ ...t, open: false })), []);

  useEffect(() => {
    getPricingPlans()
      .then(setPlans)
      .catch((err) => setError(err.message || "Impossible de charger les offres."))
      .finally(() => setLoading(false));
  }, []);

  const published = plans.filter((plan) => plan.status === "published");
  const previewPlans = showDrafts ? plans : published;

  const togglePublish = async (plan) => {
    setBusyId(plan.id);
    try {
      const next = plan.status === "published" ? "draft" : "published";
      const saved = await updatePricingPlan(plan.id, { ...plan, status: next });
      setPlans((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      notify(next === "published" ? `« ${plan.name} » est visible sur la page des tarifs.` : `« ${plan.name} » est retirée de la page des tarifs.`);
    } catch (err) {
      notify(err.message || "Action impossible.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const move = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= plans.length) return;
    const ordered = [...plans];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    setPlans(ordered);
    try {
      setPlans(await reorderPricingPlans(ordered.map((p) => p.id)));
    } catch (err) {
      notify(err.message || "Réorganisation impossible.", "error");
      setPlans(await getPricingPlans().catch(() => plans));
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await deletePricingPlan(deleteTarget.id);
      setPlans((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      notify(`Offre « ${deleteTarget.name} » supprimée.`);
      setDeleteTarget(null);
    } catch (err) {
      notify(err.message || "Suppression impossible.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleSaved = (saved, created) => {
    setPlans((prev) => (created ? [...prev, saved] : prev.map((p) => (p.id === saved.id ? saved : p))));
    setEditor({ open: false, plan: null });
    notify(created ? "Offre créée." : "Offre enregistrée.");
  };

  return (
    <div className="admin-page flex flex-col gap-4">
      <BreadcrumbTrail
        items={[
          { label: "Administration GIE", to: ADMIN_BASE },
          { label: "Offres & tarifs", current: true },
        ]}
      />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <ListPageHeader className="admin-page-header" title="Offres & tarifs" />
          <p className="m-0 text-sm text-slate-600">
            Les cartes de la page publique des tarifs. Seules les offres publiées sont visibles,
            dans l'ordre ci-dessous.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={TARIFS}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 no-underline hover:bg-slate-50"
          >
            <ExternalLink className="size-3.5" aria-hidden /> Voir la page publique
          </a>
          {canManage ? (
            <button
              type="button"
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md !border-0 !bg-[#557C91] px-3 text-xs font-semibold !text-white hover:!bg-[#446578] disabled:opacity-50"
              onClick={() => setEditor({ open: true, plan: null })}
              disabled={plans.length >= 12}
            >
              <Plus className="size-3.5" aria-hidden /> Nouvelle offre
            </button>
          ) : null}
        </div>
      </div>

      {!canManage ? (
        <p className="m-0 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
          Lecture seule : seuls les comptes « Super-admin PDG » et « Support technique / IT » peuvent
          créer ou modifier les offres.
          {currentUser?.role
            ? ` Vous êtes connecté avec le rôle « ${GIE_ROLE_LABELS[currentUser.role] || currentUser.role} ».`
            : " Votre session ne contient pas de rôle : déconnectez-vous puis reconnectez-vous."}
        </p>
      ) : null}

      {error ? <p className="admin-error">{error}</p> : null}

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : (
        <>
          <section className="rounded-2xl border border-slate-200/70 bg-white">
            {plans.length === 0 ? (
              <p className="m-0 px-4 py-6 text-sm text-slate-500">
                Aucune offre. Créez-en une pour l'afficher sur la page des tarifs.
              </p>
            ) : (
              <ul className="m-0 list-none p-0">
                {plans.map((plan, index) => {
                  const isPublished = plan.status === "published";
                  return (
                    <li key={plan.id} className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-4 py-3 first:border-t-0">
                      <span className="w-6 text-center text-[12px] font-bold text-slate-400">{index + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-[14px] text-slate-900">{plan.name}</strong>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                              isPublished ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600",
                            )}
                          >
                            {isPublished ? "Publiée" : "Brouillon"}
                          </span>
                          {plan.highlighted ? (
                            <span className="rounded-full bg-[#DCE8ED] px-2 py-0.5 text-[11px] font-semibold text-[#263746]">
                              Mise en avant
                            </span>
                          ) : null}
                        </div>
                        <p className="m-0 mt-0.5 truncate text-[12px] text-slate-500">
                          {priceSummary(plan)}
                          {plan.maxEmployees ? ` · jusqu'à ${plan.maxEmployees} employés` : ""}
                          {` · ${plan.features.length} élément${plan.features.length > 1 ? "s" : ""}`}
                        </p>
                      </div>
                      {canManage ? (
                        <div className="flex items-center gap-1.5">
                          <button type="button" className={iconButton} disabled={index === 0} onClick={() => move(index, -1)} aria-label={`Monter ${plan.name}`} title="Monter">
                            <ArrowUp className="size-3.5" aria-hidden />
                          </button>
                          <button type="button" className={iconButton} disabled={index === plans.length - 1} onClick={() => move(index, 1)} aria-label={`Descendre ${plan.name}`} title="Descendre">
                            <ArrowDown className="size-3.5" aria-hidden />
                          </button>
                          <button
                            type="button"
                            className={iconButton}
                            disabled={busyId === plan.id}
                            onClick={() => togglePublish(plan)}
                            aria-label={isPublished ? `Dépublier ${plan.name}` : `Publier ${plan.name}`}
                            title={isPublished ? "Retirer de la page publique" : "Publier"}
                          >
                            {isPublished ? <EyeOff className="size-3.5" aria-hidden /> : <Eye className="size-3.5" aria-hidden />}
                          </button>
                          <button type="button" className={iconButton} onClick={() => setEditor({ open: true, plan })} aria-label={`Modifier ${plan.name}`} title="Modifier">
                            <Pencil className="size-3.5" aria-hidden />
                          </button>
                          <button type="button" className={cn(iconButton, "hover:!text-rose-600")} onClick={() => setDeleteTarget(plan)} aria-label={`Supprimer ${plan.name}`} title="Supprimer">
                            <Trash2 className="size-3.5" aria-hidden />
                          </button>
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-[#F3F5F5] px-4 py-5 sm:px-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="m-0 text-base font-bold text-black">Aperçu de la page des tarifs</h2>
                <p className="m-0 text-[12px] text-slate-500">
                  {showDrafts
                    ? "Toutes les offres, brouillons compris (les brouillons restent invisibles au public)."
                    : `${published.length} offre${published.length > 1 ? "s" : ""} publiée${published.length > 1 ? "s" : ""}, telle${published.length > 1 ? "s" : ""} que les visiteurs les voient.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-[12px] font-semibold text-slate-600">
                  <input type="checkbox" checked={showDrafts} onChange={(e) => setShowDrafts(e.target.checked)} />
                  Inclure les brouillons
                </label>
                <BillingToggle billing={billing} onChange={setBilling} plans={previewPlans} />
              </div>
            </div>
            {previewPlans.length ? (
              <PricingCards plans={previewPlans} billing={billing} preview />
            ) : (
              <p className="m-0 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">
                Aucune offre publiée : la section des tarifs est masquée sur la page publique.
              </p>
            )}
          </section>
        </>
      )}

      <PlanEditor
        open={editor.open}
        plan={editor.plan}
        onClose={() => setEditor({ open: false, plan: null })}
        onSaved={handleSaved}
      />

      <ConfirmDangerModal
        open={Boolean(deleteTarget)}
        onCancel={() => busyId == null && setDeleteTarget(null)}
        onConfirm={confirmDelete}
        title={`Supprimer l'offre « ${deleteTarget?.name || ""} » ?`}
        message={
          deleteTarget?.status === "published"
            ? "Elle disparaîtra immédiatement de la page publique des tarifs."
            : "Ce brouillon sera définitivement supprimé."
        }
        confirmLabel={busyId ? "Suppression…" : "Supprimer"}
        ariaLabel="Confirmer la suppression de l'offre"
      />

      <AppToast open={toast.open} message={toast.message} tone={toast.tone} onClose={closeToast} />
    </div>
  );
}
