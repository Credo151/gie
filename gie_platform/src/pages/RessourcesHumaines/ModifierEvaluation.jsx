import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import RhSelect from "../../components/ui/RhSelect";
import { getDepartements } from "../../services/departementsService";
import { getEmployes } from "../../services/employesService";
import {
  appendEvaluation,
  evaluationFromForm,
  getEvaluationById,
  STATUTS_EVALUATION,
  updateEvaluation,
} from "../../services/evaluationsService";

const emptyForm = () => ({
  employeId: "",
  employe: "",
  departement: "",
  campagne: "T2-2025",
  scoreGlobal: "",
  manager: "",
  dateEvaluation: "",
  statut: "En attente",
  commentaires: "",
});

function Field({ id, label, children, className = "" }) {
  return (
    <div className={`rh-field ${className}`.trim()}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
    </div>
  );
}

export default function ModifierEvaluation() {
  const navigate = useNavigate();
  const { evaluationId } = useParams();
  const isEdit = Boolean(evaluationId);
  const [form, setForm] = useState(emptyForm);
  const [departements, setDepartements] = useState([]);
  const [employes, setEmployes] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([getDepartements(), getEmployes()])
      .then(([depts, emps]) => {
        setDepartements(depts);
        setEmployes(emps);
      })
      .catch(() => {
        setDepartements([]);
        setEmployes([]);
      });
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getEvaluationById(evaluationId)
      .then((item) => {
        if (!item) {
          navigate("/admin/rh/performances", { replace: true });
          return;
        }
        setForm({
          employeId: item.employeId ? String(item.employeId) : "",
          employe: item.employe || "",
          departement: item.departement || "",
          campagne: item.campagne || "T2-2025",
          scoreGlobal: item.scoreGlobal || "",
          manager: item.manager || "",
          dateEvaluation: item.dateEvaluation || "",
          statut: item.statut || "En attente",
          commentaires: item.commentaires || "",
        });
      })
      .finally(() => setLoading(false));
  }, [evaluationId, isEdit, navigate]);

  const patch = (patchObj) => setForm((f) => ({ ...f, ...patchObj }));

  const employeOptions = useMemo(
    () =>
      employes.map((e) => ({
        value: String(e.id),
        label: e.fullName || e.matricule || `#${e.id}`,
      })),
    [employes],
  );

  const deptOptions = useMemo(
    () => departements.map((d) => ({ value: d.nom, label: d.nom })),
    [departements],
  );

  const statutOptions = useMemo(
    () => STATUTS_EVALUATION.map((s) => ({ value: s, label: s })),
    [],
  );

  const onEmployeChange = (employeId) => {
    const emp = employes.find((e) => String(e.id) === String(employeId));
    patch({
      employeId,
      employe: emp?.fullName || form.employe,
      departement: emp?.departement || form.departement,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = evaluationFromForm(form);
      if (isEdit) {
        await updateEvaluation(evaluationId, payload);
        navigate(`/admin/rh/performances/${evaluationId}`, {
          state: { reload: true, modifiedId: Number(evaluationId) },
        });
        return;
      }
      const created = await appendEvaluation(payload);
      navigate(`/admin/rh/performances/${created.id}`);
    } catch (err) {
      window.alert(err.message || "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rh-nouvelle-offre rh-nouvelle-offre--loading">
        Chargement…
      </div>
    );
  }

  return (
    <div className="rh-nouvelle-offre">
      <BreadcrumbTrail
        items={[
          { label: "Ressources Humaines", to: "/admin/rh/tableau-de-bord" },
          { label: "Performances", to: "/admin/rh/performances" },
          {
            label: isEdit ? "Modifier l'évaluation" : "Nouvelle évaluation",
            current: true,
          },
        ]}
      />

      <form className="rh-nouvelle-offre__card" onSubmit={handleSubmit}>
        <header className="rh-nouvelle-offre__head">
          <button
            type="button"
            className="rh-nouvelle-offre__back"
            onClick={() => navigate("/admin/rh/performances")}
            aria-label="Retour à la liste"
          >
            <IconBackArrow />
          </button>
          <h1 className="rh-nouvelle-offre__title">
            {isEdit ? "Modifier l'évaluation" : "Nouvelle évaluation"}
          </h1>
        </header>

        <div className="rh-nouvelle-offre__body">
          <div className="rh-offre-form">
            <Field id="rh-eval-employe" label="Employé">
              <RhSelect
                id="rh-eval-employe"
                value={form.employeId}
                onChange={onEmployeChange}
                options={employeOptions}
                placeholder="Sélectionner un employé"
                required
              />
            </Field>

            <div className="rh-offre-form__row2">
              <Field id="rh-eval-dept" label="Département">
                <RhSelect
                  id="rh-eval-dept"
                  value={form.departement}
                  onChange={(v) => patch({ departement: v })}
                  options={deptOptions}
                  placeholder="Sélectionner un département"
                  required
                />
              </Field>
              <Field id="rh-eval-campagne" label="Campagne">
                <input
                  id="rh-eval-campagne"
                  value={form.campagne}
                  onChange={(e) => patch({ campagne: e.target.value })}
                  required
                />
              </Field>
            </div>

            <div className="rh-offre-form__row2">
              <Field id="rh-eval-score" label="Score global">
                <input
                  id="rh-eval-score"
                  placeholder="Ex. 86%"
                  value={form.scoreGlobal}
                  onChange={(e) => patch({ scoreGlobal: e.target.value })}
                  required
                />
              </Field>
              <Field id="rh-eval-statut" label="Statut">
                <RhSelect
                  id="rh-eval-statut"
                  value={form.statut}
                  onChange={(v) => patch({ statut: v })}
                  options={statutOptions}
                  placeholder="Sélectionner un statut"
                  required
                />
              </Field>
            </div>

            <div className="rh-offre-form__row2">
              <Field id="rh-eval-manager" label="Manager">
                <input
                  id="rh-eval-manager"
                  value={form.manager}
                  onChange={(e) => patch({ manager: e.target.value })}
                />
              </Field>
              <Field id="rh-eval-date" label="Date d'évaluation">
                <input
                  id="rh-eval-date"
                  placeholder="jj/mm/aaaa"
                  value={form.dateEvaluation}
                  onChange={(e) => patch({ dateEvaluation: e.target.value })}
                  required
                />
              </Field>
            </div>

            <Field id="rh-eval-commentaires" label="Commentaires">
              <textarea
                id="rh-eval-commentaires"
                className="rh-textarea"
                rows={4}
                value={form.commentaires}
                onChange={(e) => patch({ commentaires: e.target.value })}
              />
            </Field>
          </div>
        </div>

        <div className="rh-nouvelle-offre__footer">
          <button
            type="button"
            className="rh-recrut-btn rh-recrut-btn--outline"
            onClick={() => navigate("/admin/rh/performances")}
            disabled={saving}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="rh-recrut-btn rh-recrut-btn--primary"
            disabled={saving}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </form>
    </div>
  );
}
