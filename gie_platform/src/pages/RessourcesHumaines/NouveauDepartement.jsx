import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import {
  appendDepartement,
  departementFromForm,
  getDepartementById,
  getNextDepartementCode,
  updateDepartement,
} from "../../services/departementsService";
import { getEmployes } from "../../services/employesService";

const emptyForm = () => ({
  code: "",
  nom: "",
  description: "",
  responsableId: "",
  responsableName: "",
  statut: "Actif",
  budgetAnnuel: "",
  dateCreation: new Date().toISOString().slice(0, 10),
});

function Field({ id, label, children, className = "" }) {
  return (
    <div className={`rh-field ${className}`.trim()}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
    </div>
  );
}

export default function NouveauDepartement() {
  const navigate = useNavigate();
  const { departementId } = useParams();
  const isEdit = Boolean(departementId);
  const [form, setForm] = useState(emptyForm);
  const [employes, setEmployes] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getEmployes().then(setEmployes).catch(() => setEmployes([]));
  }, []);

  useEffect(() => {
    if (isEdit) return;
    getNextDepartementCode()
      .then((code) => setForm((f) => ({ ...f, code })))
      .catch(() => setForm((f) => ({ ...f, code: "DEPT-001" })));
  }, [isEdit]);

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getDepartementById(departementId)
      .then((d) => {
        if (!d) {
          navigate("/admin/rh/departements", { replace: true });
          return;
        }
        setForm({
          code: d.code || "",
          nom: d.nom || "",
          description: d.description || "",
          responsableId: d.responsableId ? String(d.responsableId) : "",
          responsableName: d.responsableName || "",
          statut: d.statut || "Actif",
          budgetAnnuel: d.budgetAnnuel || "",
          dateCreation: d.dateCreation || "",
        });
      })
      .finally(() => setLoading(false));
  }, [departementId, isEdit, navigate]);

  const patch = (patchObj) => setForm((f) => ({ ...f, ...patchObj }));

  const onResponsableChange = (e) => {
    const id = e.target.value;
    const emp = employes.find((x) => String(x.id) === id);
    patch({
      responsableId: id,
      responsableName: emp?.fullName || "",
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = departementFromForm(form, { isCreate: !isEdit });
      if (isEdit) {
        await updateDepartement(departementId, payload);
        navigate(`/admin/rh/departements/${departementId}`);
        return;
      }
      await appendDepartement(payload);
      navigate("/admin/rh/departements");
    } catch (err) {
      window.alert(err.message || "Impossible d'enregistrer le département.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="rh-nouveau-departement rh-nouveau-departement--loading">Chargement…</div>;
  }

  return (
    <div className="rh-nouveau-departement">
      <header className="rh-nouveau-departement__head">
        <button
          type="button"
          className="rh-nouveau-departement__back"
          onClick={() => navigate("/admin/rh/departements")}
          aria-label="Retour à la liste"
        >
          <IconBackArrow />
        </button>
        <h1 className="rh-nouveau-departement__title">
          {isEdit ? "Modifier le département" : "Nouveau département"}
        </h1>
      </header>

      <form className="rh-nouveau-departement__card" onSubmit={handleSubmit}>
        <div className="rh-dept-form-toprow">
          <div className="crm-detail-kv">
            <span className="crm-detail-kv-label">Statut</span>
            <button
              type="button"
              className={`product-edit-toggle ${form.statut === "Actif" ? "is-on" : ""}`}
              onClick={() => patch({ statut: form.statut === "Actif" ? "Inactif" : "Actif" })}
              aria-pressed={form.statut === "Actif"}
            >
              <span className="product-edit-toggle-knob" aria-hidden />
            </button>
            <span className="rh-dept-form-statut-label">{form.statut}</span>
          </div>
          <div className="crm-detail-kv">
            <span className="crm-detail-kv-label">Date de création</span>
            <span className="product-detail-chip">{form.dateCreation || "—"}</span>
          </div>
        </div>

        <div className="rh-dept-form-grid rh-dept-form-grid--row">
          <Field id="rh-dept-code" label="Code département" className="rh-field--code">
            <input
              id="rh-dept-code"
              className="rh-input--readonly"
              value={form.code || "—"}
              readOnly
              aria-readonly="true"
              title="Code généré automatiquement"
            />
          </Field>
          <Field id="rh-dept-nom" label="Nom du département">
            <input
              id="rh-dept-nom"
              placeholder="Nom du département"
              value={form.nom}
              onChange={(e) => patch({ nom: e.target.value })}
              required
            />
          </Field>
          <Field id="rh-dept-resp" label="Responsable du département">
            <select
              id="rh-dept-resp"
              className="crm-select"
              value={form.responsableId}
              onChange={onResponsableChange}
            >
              <option value="">Sélectionner un responsable</option>
              {employes.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} — {emp.poste}
                </option>
              ))}
            </select>
          </Field>
          <Field id="rh-dept-budget" label="Budget annuel (FCFA)">
            <input
              id="rh-dept-budget"
              placeholder="Budget annuel"
              value={form.budgetAnnuel}
              onChange={(e) => patch({ budgetAnnuel: e.target.value })}
            />
          </Field>
        </div>

        <div className="rh-form-grid rh-dept-form-grid">
          <Field id="rh-dept-desc" label="Description" className="rh-field--full">
            <textarea
              id="rh-dept-desc"
              className="rh-textarea"
              rows={5}
              placeholder="Description du département"
              value={form.description}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </Field>
        </div>

        <div className="crm-form-footer rh-nouveau-departement__footer">
          <button
            type="button"
            className="crm-btn-ghost"
            onClick={() => navigate("/admin/rh/departements")}
          >
            Annuler
          </button>
          <button type="submit" className="crm-btn-next" disabled={saving}>
            {saving
              ? "Enregistrement…"
              : isEdit
                ? "Enregistrer les modifications"
                : "Créer le département"}
          </button>
        </div>
      </form>
    </div>
  );
}
