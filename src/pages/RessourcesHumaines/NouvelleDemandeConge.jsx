import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import RhDatePicker from "../../components/ui/RhDatePicker";
import RhSelect from "../../components/ui/RhSelect";
import {
  appendConge,
  congeFromForm,
  DECISIONS_CONGE,
  getCongeById,
  TYPES_CONGE,
} from "../../services/congesService";
import { getEmployes } from "../../services/employesService";

const emptyForm = () => ({
  employeId: "",
  fullName: "",
  departement: "",
  decision: "En attente",
  nbJours: "",
  typeConge: "",
  dateDebut: "",
  dateFin: "",
  commentaires: "",
});

function diffDays(start, end) {
  const a = new Date(start);
  const b = new Date(end);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return "";
  const ms = b.getTime() - a.getTime();
  return String(Math.max(1, Math.floor(ms / (1000 * 60 * 60 * 24)) + 1));
}

function Field({ id, label, children, className = "" }) {
  return (
    <div className={`rh-field ${className}`.trim()}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
    </div>
  );
}

export default function NouvelleDemandeConge() {
  const navigate = useNavigate();
  const { congeId } = useParams();
  const isEdit = Boolean(congeId);
  const [form, setForm] = useState(emptyForm);
  const [employes, setEmployes] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [nbJoursManual, setNbJoursManual] = useState(false);

  useEffect(() => {
    getEmployes().then(setEmployes).catch(() => setEmployes([]));
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getCongeById(congeId)
      .then((c) => {
        if (!c) {
          navigate("/ressources-humaines/conges", { replace: true });
          return;
        }
        setForm({
          employeId: c.employeId ? String(c.employeId) : "",
          fullName: c.fullName || "",
          departement: c.departement || "",
          decision: c.statut || "En attente",
          nbJours: c.nbJours ? String(c.nbJours) : "",
          typeConge: c.typeConge || "",
          dateDebut: c.dateDebut || "",
          dateFin: c.dateFin || "",
          commentaires: c.motif || c.commentaireRh || "",
        });
        setNbJoursManual(true);
      })
      .finally(() => setLoading(false));
  }, [congeId, isEdit, navigate]);

  const patch = (patchObj) => setForm((f) => ({ ...f, ...patchObj }));

  const onDateChange = (field, value) => {
    setNbJoursManual(false);
    setForm((f) => {
      const next = { ...f, [field]: value };
      if (next.dateDebut && next.dateFin) {
        next.nbJours = diffDays(next.dateDebut, next.dateFin);
      }
      return next;
    });
  };

  const onEmployeChange = (id) => {
    const emp = employes.find((x) => String(x.id) === id);
    patch({
      employeId: id,
      fullName: emp?.fullName || "",
      departement: emp?.departement || "",
    });
  };

  const employeOptions = useMemo(
    () => employes.map((emp) => ({ value: String(emp.id), label: emp.fullName })),
    [employes]
  );

  const decisionOptions = useMemo(
    () => DECISIONS_CONGE.map((d) => ({ value: d, label: d })),
    []
  );

  const typeOptions = useMemo(
    () => TYPES_CONGE.map((t) => ({ value: t, label: t })),
    []
  );

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = congeFromForm(form);
    if (isEdit) {
      window.alert("Modification enregistrée (démo — persistance à brancher sur l'API).");
      navigate(`/ressources-humaines/conges/${congeId}`);
      return;
    }
    appendConge(payload);
    navigate("/ressources-humaines/conges");
  };

  if (loading) {
    return <div className="rh-nouvelle-demande-conge rh-nouvelle-demande-conge--loading">Chargement…</div>;
  }

  return (
    <div className="rh-nouvelle-demande-conge">
      <form className="rh-nouvelle-demande-conge__card" onSubmit={handleSubmit}>
        <header className="rh-nouvelle-demande-conge__head">
          <button
            type="button"
            className="rh-nouvelle-demande-conge__back"
            onClick={() => navigate("/ressources-humaines/conges")}
            aria-label="Retour à la liste"
          >
            <IconBackArrow />
          </button>
          <h1 className="rh-nouvelle-demande-conge__title">
            {isEdit ? "Modifier le congé" : "Nouveau congé"}
          </h1>
        </header>

        <div className="rh-nouvelle-demande-conge__body">
          <div className="rh-form-grid rh-conge-form-grid">
            <Field id="rh-conge-emp" label="Employé">
              <RhSelect
                id="rh-conge-emp"
                value={form.employeId}
                onChange={onEmployeChange}
                options={employeOptions}
                placeholder="Sélectionner un employé"
                required
              />
            </Field>
            <Field id="rh-conge-decision" label="Décision">
              <RhSelect
                id="rh-conge-decision"
                value={form.decision}
                onChange={(v) => patch({ decision: v })}
                options={decisionOptions}
                placeholder="Sélectionner une décision"
                required
              />
            </Field>
            <Field id="rh-conge-jours" label="Nombre de jour ouvrés">
              <input
                id="rh-conge-jours"
                type="number"
                min="1"
                placeholder="Ex. 5"
                value={form.nbJours}
                onChange={(e) => {
                  setNbJoursManual(true);
                  patch({ nbJours: e.target.value });
                }}
                required
              />
            </Field>
            <Field id="rh-conge-type" label="Type d'absence">
              <RhSelect
                id="rh-conge-type"
                value={form.typeConge}
                onChange={(v) => patch({ typeConge: v })}
                options={typeOptions}
                placeholder="Sélectionner un type"
                required
              />
            </Field>
            <Field id="rh-conge-debut" label="Date de début">
              <RhDatePicker
                id="rh-conge-debut"
                value={form.dateDebut}
                onChange={(v) => onDateChange("dateDebut", v)}
                placeholder="jj/mm/aaaa"
                required
              />
            </Field>
            <Field id="rh-conge-fin" label="Date de fin">
              <RhDatePicker
                id="rh-conge-fin"
                value={form.dateFin}
                onChange={(v) => onDateChange("dateFin", v)}
                placeholder="jj/mm/aaaa"
                required
              />
            </Field>
            <Field id="rh-conge-commentaires" label="Commentaires" className="rh-field--full">
              <textarea
                id="rh-conge-commentaires"
                className="rh-textarea"
                rows={5}
                placeholder="Ajouter un commentaire"
                value={form.commentaires}
                onChange={(e) => patch({ commentaires: e.target.value })}
              />
            </Field>
          </div>
        </div>

        <div className="rh-nouvelle-demande-conge__footer">
          <button
            type="button"
            className="rh-conge-btn rh-conge-btn--outline"
            onClick={() => navigate("/ressources-humaines/conges")}
          >
            Annuler
          </button>
          <button type="submit" className="rh-conge-btn rh-conge-btn--primary">
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
