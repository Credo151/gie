import React, { useEffect, useMemo, useState } from "react";
import Breadcrumb from "../../components/navigation/Breadcrumb";
import { Table, Badge } from "../../components/ui";
import { ActionsDropdown } from "../../components/OptionAction";
import {
  createCodePromo,
  deleteCodePromo,
  getCodesPromo,
  updateCodePromo,
} from "../../services/codePromoService";
import RhListFilterToggle from "../../components/features/ressources-humaines/RhListFilterToggle";
import EmptyState, { ListSkeleton } from "../../components/ui/EmptyState";
import ExporterButton from "../../components/shared/ExporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import "./code-promo.css";

const HEADERS = [
  { key: "code", label: "Code", align: "left", minWidth: "100px" },
  { key: "type", label: "Type", align: "left" },
  { key: "valeur", label: "Valeur", align: "left" },
  { key: "conditions", label: "Conditions", align: "left" },
  { key: "expireAt", label: "Expire le", align: "left" },
  { key: "utilisations", label: "Utilisations", align: "left" },
  { key: "statut", label: "Statut", align: "left", width: "110px" },
  { key: "actions", label: "Actions", align: "center", width: "80px" },
];

const STATUT_VARIANT = {
  Actif: "success",
  Expiré: "error",
};

const promoActions = [
  { id: "edit", label: "Modifier" },
  { id: "delete", label: "Supprimer", variant: "danger" },
];

const STEP_LABELS = [
  "Informations générales",
  "Conditions d'utilisation",
  "Validité",
  "Options avancées",
];

export default function CodePromo() {
  const [view, setView] = useState("list"); // 'list' | 'create'
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [step, setStep] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [filtreType, setFiltreType] = useState("");
  const [draft, setDraft] = useState({
    id: null,
    code: "",
    description: "",
    type: "",
    valeur: "",
    minAchat: "",
    cible: "",
    expireAt: "",
    maxUses: "",
  });

  const reload = () => {
    getCodesPromo()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    reload();
  }, []);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) =>
          p.code?.toLowerCase().includes(q) ||
          p.conditions?.toLowerCase().includes(q) ||
          p.valeur?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut) list = list.filter((p) => p.statut === filtreStatut);
    if (filtreType) list = list.filter((p) => p.type === filtreType);
    return list;
  }, [items, recherche, filtreStatut, filtreType]);

  const activeFilters = [recherche.trim(), filtreStatut, filtreType].filter(Boolean).length;
  const resetFilters = () => {
    setRecherche("");
    setFiltreStatut("");
    setFiltreType("");
  };

  const breadcrumbItems = useMemo(() => {
    return [
      { label: "Gestion des factures", href: "#" },
      { label: "Ventes", href: "#" },
      { label: "Codes promotionnels", active: true },
    ];
  }, []);

  const openCreate = () => {
    setDraft({
      id: null,
      code: "",
      description: "",
      type: "",
      valeur: "",
      minAchat: "",
      cible: "",
      expireAt: "",
      maxUses: "",
    });
    setStep(0);
    setView("create");
  };

  const openEdit = (item) => {
    setDraft({
      id: item.id,
      code: item.code || "",
      description: item.description || "",
      type: item.type || "",
      valeur: item.valeur || "",
      minAchat: item.conditions || "",
      cible: item.cible || "",
      expireAt: item.expireAt || "",
      maxUses: String(item.utilisations || item.utilisationsMax || ""),
    });
    setStep(0);
    setView("create");
  };

  const saveDraft = async () => {
    if (saving) return;
    const payload = {
      code: (draft.code || "").trim(),
      description: draft.description || "",
      type: (draft.type || "").trim() || "%",
      valeur: (draft.valeur || "").trim(),
      conditions: (draft.minAchat || "").trim(),
      minAchat: (draft.minAchat || "").trim(),
      cible: draft.cible || "",
      expireAt: (draft.expireAt || "").trim(),
      maxUses: (draft.maxUses || "").trim() || "0/0",
      utilisations: (draft.maxUses || "").trim() || "0/0",
      statut: "Actif",
    };

    if (!payload.code) {
      window.alert("Le code promo est requis.");
      return;
    }

    setSaving(true);
    try {
      if (draft.id != null) {
        await updateCodePromo(draft.id, payload);
      } else {
        await createCodePromo(payload);
      }
      setView("list");
      reload();
    } catch (e) {
      console.error(e);
      window.alert(e?.message || "Impossible d'enregistrer le code promo.");
    } finally {
      setSaving(false);
    }
  };

  const onAction = (actionId, item) => {
    if (actionId === "edit") openEdit(item);
    if (actionId === "delete") setConfirmDelete(item);
  };

  const doDelete = async () => {
    const target = confirmDelete;
    if (!target) return;
    try {
      await deleteCodePromo(target.id);
      setConfirmDelete(null);
      reload();
    } catch (e) {
      console.error(e);
      window.alert(e?.message || "Suppression impossible.");
    }
  };

  return (
    <div className="code-promo-page">
      <Breadcrumb items={breadcrumbItems} />

      {view === "list" ? (
        <>
          <div className="code-promo-toolbar">
            <h1 className="code-promo-title list-page-header__title-row">
              <span className="list-page-header__title-text">Codes promotionnels</span>
              <RhListFilterToggle
                open={filtersOpen}
                onToggle={() => setFiltersOpen((o) => !o)}
                controlsId="codes-promo-filters"
                activeCount={activeFilters}
              />
            </h1>

            <div className="code-promo-actions">
              <ExporterButton
                data={filtered}
                filename="codes-promo-export.csv"
                fields={["code", "type", "valeur", "conditions", "expireAt", "utilisations", "statut"]}
                className="btn-outline"
              >
                Exporter
              </ExporterButton>
              <button type="button" className="btn-primary" onClick={openCreate}>
                <PlusIcon />
                <span>Créer un code promo</span>
              </button>
            </div>
          </div>

          {filtersOpen ? (
            <div id="codes-promo-filters" className="rh-list-filters">
              <label className="rh-list-filter rh-list-filter--search">
                <span>Recherche</span>
                <input
                  type="search"
                  className="crm-input"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Code, conditions, valeur…"
                />
              </label>
              <label className="rh-list-filter">
                <span>Type</span>
                <select
                  className="crm-select"
                  value={filtreType}
                  onChange={(e) => setFiltreType(e.target.value)}
                >
                  <option value="">Tous les types</option>
                  <option value="%">%</option>
                  <option value="Montant">Montant</option>
                </select>
              </label>
              <label className="rh-list-filter">
                <span>Statut</span>
                <select
                  className="crm-select"
                  value={filtreStatut}
                  onChange={(e) => setFiltreStatut(e.target.value)}
                >
                  <option value="">Tous les statuts</option>
                  <option value="Actif">Actif</option>
                  <option value="Expiré">Expiré</option>
                </select>
              </label>
              <div className="rh-list-filter-reset">
                <button type="button" className="btn-outline" onClick={resetFilters} disabled={!activeFilters}>
                  Réinitialiser
                </button>
              </div>
            </div>
          ) : null}

          {loading ? (
            <ListSkeleton label="Chargement des codes promo…" />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon="tag"
              filtered={items.length > 0}
              onResetFilters={resetFilters}
              title="Aucun code promotionnel"
              hint="Créez des codes de réduction (pourcentage ou montant fixe) avec conditions d'achat, date d'expiration et nombre d'utilisations."
              actions={
                <button type="button" className="btn-primary" onClick={openCreate}>
                  <PlusIcon />
                  <span>Créer un code promo</span>
                </button>
              }
            />
          ) : (
            <Table
              className="code-promo-table-wrap"
              headers={HEADERS}
              data={filtered}
              renderRow={(item) => (
                <>
                  <td className="ui-table-td">{item.code}</td>
                  <td className="ui-table-td">{item.type}</td>
                  <td className="ui-table-td">{item.valeur}</td>
                  <td className="ui-table-td">{item.conditions}</td>
                  <td className="ui-table-td">{item.expireAt}</td>
                  <td className="ui-table-td">{item.utilisations}</td>
                  <td className="ui-table-td">
                    <Badge variant={STATUT_VARIANT[item.statut] || "default"} size="md">
                      {item.statut}
                    </Badge>
                  </td>
                  <td className="ui-table-td ui-table-cell--center">
                    <ActionsDropdown actions={promoActions} item={item} onAction={onAction} align="right" />
                  </td>
                </>
              )}
            />
          )}

          {confirmDelete ? (
            <div className="code-promo-modal-backdrop" role="presentation" onClick={() => setConfirmDelete(null)}>
              <div className="code-promo-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
                <h3>Supprimer le code promo ?</h3>
                <p>
                  Voulez-vous supprimer <strong>{confirmDelete.code}</strong> ?
                </p>
                <div className="code-promo-modal-actions">
                  <button type="button" className="code-promo-btn code-promo-btn--secondary" onClick={() => setConfirmDelete(null)}>
                    Annuler
                  </button>
                  <button type="button" className="code-promo-btn code-promo-btn--danger" onClick={doDelete}>
                    Supprimer
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </>
      ) : (
        <div className="code-promo-create">
          <button type="button" className="code-promo-back" onClick={() => setView("list")}>
            ←
          </button>
          <h1 className="code-promo-title">Créer un code promo</h1>

          <div className="code-promo-card">
            <div className="code-promo-stepper">
              {STEP_LABELS.map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  className={`code-promo-step${idx === step ? " is-active" : ""}${idx < step ? " is-done" : ""}`}
                  onClick={() => setStep(idx)}
                >
                  {label}
                </button>
              ))}
            </div>

            {step === 0 ? (
              <div className="code-promo-form">
                <label>
                  <span>Code promo</span>
                  <input value={draft.code} onChange={(e) => setDraft((d) => ({ ...d, code: e.target.value }))} placeholder="Numéro CNSS" />
                </label>
                <label>
                  <span>Description</span>
                  <input value={draft.description} onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))} placeholder="Nom du produit" />
                </label>
                <label>
                  <span>Type</span>
                  <select value={draft.type} onChange={(e) => setDraft((d) => ({ ...d, type: e.target.value }))}>
                    <option value="">Type promotionnel</option>
                    <option value="%">%</option>
                    <option value="Montant">Montant</option>
                  </select>
                </label>
                <label>
                  <span>Valeur</span>
                  <input value={draft.valeur} onChange={(e) => setDraft((d) => ({ ...d, valeur: e.target.value }))} placeholder="champ relatif au type" />
                </label>
              </div>
            ) : (
              <div className="code-promo-form code-promo-form--single">
                {step === 1 ? (
                  <>
                    <label>
                      <span>Conditions</span>
                      <input value={draft.minAchat} onChange={(e) => setDraft((d) => ({ ...d, minAchat: e.target.value }))} placeholder="Min 20 000 FCFA" />
                    </label>
                    <label>
                      <span>Cible</span>
                      <input value={draft.cible} onChange={(e) => setDraft((d) => ({ ...d, cible: e.target.value }))} placeholder="Client VIP" />
                    </label>
                  </>
                ) : null}

                {step === 2 ? (
                  <>
                    <label>
                      <span>Expire le</span>
                      <input value={draft.expireAt} onChange={(e) => setDraft((d) => ({ ...d, expireAt: e.target.value }))} placeholder="30/10/2025" />
                    </label>
                    <label>
                      <span>Utilisations</span>
                      <input value={draft.maxUses} onChange={(e) => setDraft((d) => ({ ...d, maxUses: e.target.value }))} placeholder="18/50" />
                    </label>
                  </>
                ) : null}

                {step === 3 ? (
                  <>
                    <label>
                      <span>Options</span>
                      <input value="" readOnly placeholder="(à compléter)" />
                    </label>
                  </>
                ) : null}
              </div>
            )}

            <div className="code-promo-nav">
              <button type="button" className="code-promo-btn code-promo-btn--secondary" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
                Précédent
              </button>
              {step < 3 ? (
                <button type="button" className="code-promo-btn code-promo-btn--primary" onClick={() => setStep((s) => Math.min(3, s + 1))}>
                  Suivant
                </button>
              ) : (
                <button type="button" className="code-promo-btn code-promo-btn--primary" onClick={saveDraft}>
                  Enregistrer
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
