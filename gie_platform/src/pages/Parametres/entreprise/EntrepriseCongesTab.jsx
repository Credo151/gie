import React, { useCallback, useEffect, useMemo, useState } from "react";
import PlusIcon from "../../../components/icons/PlusIcon";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import RowActionsMenu from "../../../components/ui/RowActionsMenu";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import LoadingState from "../../../components/ui/LoadingState";
import {
  createLeaveType,
  deleteLeaveType,
  getLeaveTypesSettings,
  updateLeaveType,
} from "../../../services/leaveTypesService";
import authService from "../../../services/authService";
import { getSubsidiaryContext } from "../../../services/subsidiaryContext";

/** Seule l'entreprise elle-même modifie ses types ; le siège qui consulte une filiale reste en lecture. */
function canEditLeaveTypes() {
  const ctx = getSubsidiaryContext();
  if (ctx?.level !== "country" || !ctx.companyId) return true;
  return Number(ctx.companyId) === Number(authService.getUser()?.companyId);
}

function formatDays(n) {
  return `${n} jour${n > 1 ? "s" : ""}`;
}

function actionItemsFor(type) {
  return [
    { key: "edit", label: "Modifier", icon: "edit" },
    {
      key: "status",
      label: type.isActive ? "Désactiver" : "Réactiver",
      icon: type.isActive ? "ban" : "refresh",
    },
    { key: "delete", label: "Supprimer", icon: "trash", danger: true },
  ];
}

function LeaveTypeFormModal({ open, initial, onClose, onSaved }) {
  const [draft, setDraft] = useState({
    label: "",
    unlimited: false,
    annualDays: "",
    carryOverMax: "",
    deductibleFromAnnual: false,
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const isEdit = Boolean(initial?.id);

  useEffect(() => {
    if (!open) return;
    setDraft({
      label: initial?.label || "",
      unlimited: isEdit ? initial.annualDays == null : false,
      annualDays: initial?.annualDays != null ? String(initial.annualDays) : "",
      carryOverMax: initial?.carryOverMax ? String(initial.carryOverMax) : "",
      deductibleFromAnnual: Boolean(initial?.deductibleFromAnnual),
    });
    setError("");
    setSaving(false);
  }, [open, initial, isEdit]);

  const patch = (next) => setDraft((d) => ({ ...d, ...next }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const annualDays = draft.unlimited ? null : Number(draft.annualDays);
    const carryOverMax = draft.unlimited ? 0 : Number(draft.carryOverMax || 0);
    if (!draft.unlimited && (!Number.isFinite(annualDays) || annualDays < 0)) {
      setError("Indiquez le nombre de jours par an.");
      return;
    }
    if (!draft.unlimited && carryOverMax > annualDays) {
      setError("Le report maximum ne peut pas dépasser le quota annuel.");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        label: draft.label.trim(),
        annualDays,
        carryOverMax,
        deductibleFromAnnual: draft.unlimited && draft.deductibleFromAnnual,
      };
      const result = isEdit
        ? await updateLeaveType(initial.id, payload)
        : await createLeaveType(payload);
      onSaved(result);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="products-modal--center pe-edit-modal"
      ariaLabel={isEdit ? "Modifier le type de congé" : "Nouveau type de congé"}
    >
      <h3 className="pe-edit-modal__title">
        {isEdit ? "Modifier le type de congé" : "Nouveau type de congé"}
      </h3>
      <form className="pe-edit-form" onSubmit={handleSubmit}>
        <label className="pe-edit-form__field">
          <span>Libellé</span>
          <input
            value={draft.label}
            maxLength={80}
            onChange={(e) => patch({ label: e.target.value })}
            placeholder="Ex. Congé annuel"
            required
            autoFocus
          />
        </label>
        <label className="pe-leave-check">
          <input
            type="checkbox"
            checked={draft.unlimited}
            onChange={(e) => patch({ unlimited: e.target.checked })}
          />
          <span>Sans quota annuel (les jours posés ne sont pas décomptés)</span>
        </label>
        {draft.unlimited ? (
          <label className="pe-leave-check">
            <input
              type="checkbox"
              checked={draft.deductibleFromAnnual}
              onChange={(e) => patch({ deductibleFromAnnual: e.target.checked })}
            />
            <span>
              Peut être déduit du congé annuel (au choix, demande par demande — ex. Permission)
            </span>
          </label>
        ) : null}
        {!draft.unlimited ? (
          <>
            <label className="pe-edit-form__field">
              <span>Nombre de jours par an</span>
              <input
                type="number"
                min="0"
                max="366"
                step="0.5"
                value={draft.annualDays}
                onChange={(e) => patch({ annualDays: e.target.value })}
                placeholder="Ex. 30"
                required
              />
            </label>
            <label className="pe-edit-form__field">
              <span>Jours reportables sur l'année suivante (maximum)</span>
              <input
                type="number"
                min="0"
                max="366"
                step="0.5"
                value={draft.carryOverMax}
                onChange={(e) => patch({ carryOverMax: e.target.value })}
                placeholder="0 = aucun report"
              />
            </label>
            <p className="pe-perm-hint">
              Le quota est disponible dès le 1er janvier. Les jours non pris en fin d'année sont
              reportés dans la limite indiquée ; au-delà, ils sont perdus.
            </p>
          </>
        ) : null}
        {isEdit && draft.label.trim() !== initial.label ? (
          <p className="pe-perm-hint">
            Les demandes déjà enregistrées sous « {initial.label} » prendront le nouveau libellé.
          </p>
        ) : null}

        {error ? <p className="pe-form-error">{error}</p> : null}
        <div className="pe-edit-form__actions">
          <button type="button" className="pe-btn pe-btn--ghost" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="pe-btn pe-btn--primary" disabled={saving}>
            {saving ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer le type"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}

export default function EntrepriseCongesTab() {
  const [types, setTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const canEdit = canEditLeaveTypes();

  const load = useCallback(async () => {
    try {
      setTypes(await getLeaveTypesSettings());
    } catch (err) {
      setFeedback(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = useCallback(
    async (action) => {
      setFeedback("");
      try {
        await action();
        await load();
      } catch (err) {
        setFeedback(err.message);
      }
    },
    [load],
  );

  const handleAction = useCallback(
    (key, type) => {
      setMenuOpenId(null);
      if (key === "edit") setEditing(type);
      if (key === "status") run(() => updateLeaveType(type.id, { isActive: !type.isActive }));
      if (key === "delete") setConfirmDelete(type);
    },
    [run],
  );

  const columns = useMemo(
    () => [
      { key: "label", header: "Type de congé", render: (row) => <strong>{row.label}</strong> },
      {
        key: "annualDays",
        header: "Jours par an",
        render: (row) =>
          row.annualDays != null
            ? formatDays(row.annualDays)
            : row.deductibleFromAnnual
              ? "Sans quota · déductible du congé annuel"
              : "Sans quota",
      },
      {
        key: "carryOverMax",
        header: "Report maximum",
        render: (row) =>
          row.annualDays == null || !row.carryOverMax ? "Aucun" : formatDays(row.carryOverMax),
      },
      {
        key: "status",
        header: "Statut",
        render: (row) => (
          <span className={`pe-status-badge ${row.isActive ? "is-active" : "is-inactive"}`}>
            {row.isActive ? "Actif" : "Désactivé"}
          </span>
        ),
      },
      ...(canEdit
        ? [
            {
              key: "actions",
              header: "Actions",
              align: "center",
              render: (row) => (
                <RowActionsMenu
                  open={menuOpenId === row.id}
                  onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
                  items={actionItemsFor(row)}
                  onAction={(key) => handleAction(key, row)}
                  variant="crm"
                />
              ),
            },
          ]
        : []),
    ],
    [menuOpenId, handleAction, canEdit],
  );

  return (
    <div className="pe-table-section">
      <div className="pe-section-head">
        <div>
          <h2 className="pe-section-title">Types de congés</h2>
          <p className="pe-muted">
            {canEdit
              ? "Le nombre de jours défini ici fixe le solde annuel que chaque employé voit dans son espace."
              : "Consultation seule : ces types sont gérés par la direction de cette filiale."}
          </p>
        </div>
        {canEdit ? (
          <button type="button" className="pe-btn pe-btn--add" onClick={() => setEditing({})}>
            <PlusIcon />
            Ajouter un type
          </button>
        ) : null}
      </div>

      {feedback ? <p className="pe-form-error">{feedback}</p> : null}

      {loading ? (
        <LoadingState label="Chargement des types de congés…" />
      ) : types.length === 0 ? (
        <div className="pe-empty-state">
          <p>Aucun type de congé défini.</p>
        </div>
      ) : (
        <ZebraDataTable columns={columns} rows={types} getRowKey={(row) => row.id} />
      )}

      <LeaveTypeFormModal
        open={editing != null}
        initial={editing}
        onClose={() => setEditing(null)}
        onSaved={async () => {
          setEditing(null);
          await load();
        }}
      />

      <ConfirmDangerModal
        open={confirmDelete != null}
        title="Supprimer ce type de congé ?"
        message={`« ${confirmDelete?.label} » sera supprimé. Un type déjà utilisé par des demandes ne peut être que désactivé.`}
        confirmLabel="Supprimer"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => {
          const target = confirmDelete;
          setConfirmDelete(null);
          run(() => deleteLeaveType(target.id));
        }}
      />
    </div>
  );
}
