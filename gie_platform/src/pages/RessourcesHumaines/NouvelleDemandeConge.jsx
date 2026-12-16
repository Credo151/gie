import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import RhDatePicker from "../../components/ui/RhDatePicker";
import RhSelect from "../../components/ui/RhSelect";
import CongeJustificatifField from "../../components/features/ressources-humaines/CongeJustificatifField";
import {
  appendConge,
  congeFromForm,
  DECISIONS_CONGE,
  DEMI_JOURNEES,
  getCongeById,
  getConges,
  TYPE_CONGE_AUTRE,
  TYPES_CONGE,
  resolveTypeConge,
} from "../../services/congesService";
import { readDocumentDataUrl } from "../../utils/documentUpload";
import { getEmployes } from "../../services/employesService";
import {
  computeCongesSummary,
  isCongeSurSolde,
  validateCongeAgainstSolde,
} from "../../services/congesSolde";

const emptyForm = () => ({
  employeId: "",
  fullName: "",
  departement: "",
  decision: "En attente",
  nbJours: "",
  typeConge: "",
  typeLibre: "",
  dateDebut: "",
  dateFin: "",
  demiJournee: "Non",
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
  const [fichier, setFichier] = useState(null);
  const [fichierActuel, setFichierActuel] = useState("");
  const [employes, setEmployes] = useState([]);
  const [employeConges, setEmployeConges] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [nbJoursManual, setNbJoursManual] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    getEmployes().then(setEmployes).catch(() => setEmployes([]));
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getCongeById(congeId)
      .then((c) => {
        if (!c) {
          navigate("/admin/rh/conges", { replace: true });
          return;
        }
        setForm({
          employeId: c.employeId ? String(c.employeId) : "",
          fullName: c.fullName || "",
          departement: c.departement || "",
          decision: c.statut || "En attente",
          nbJours: c.nbJours ? String(c.nbJours) : "",
          typeConge: !c.typeConge || TYPES_CONGE.includes(c.typeConge) ? c.typeConge || "" : TYPE_CONGE_AUTRE,
          typeLibre: c.typeConge && !TYPES_CONGE.includes(c.typeConge) ? c.typeConge : "",
          dateDebut: c.dateDebut || "",
          dateFin: c.dateFin || "",
          demiJournee: c.demiJournee === "Oui" ? "Oui" : "Non",
          commentaires: c.motif || c.commentaireRh || "",
        });
        setFichier(null);
        setFichierActuel(c.justificatif?.filename || "");
        setNbJoursManual(true);
      })
      .finally(() => setLoading(false));
  }, [congeId, isEdit, navigate]);

  useEffect(() => {
    if (!form.employeId) {
      setEmployeConges([]);
      return;
    }
    getConges({ employeId: form.employeId })
      .then(setEmployeConges)
      .catch(() => setEmployeConges([]));
  }, [form.employeId]);

  const congesSummary = useMemo(
    () =>
      form.employeId
        ? computeCongesSummary(employeConges, form.employeId)
        : null,
    [employeConges, form.employeId],
  );

  const typeEffectif = resolveTypeConge(form);

  const soldePreview = useMemo(() => {
    if (!form.employeId || !typeEffectif || !form.nbJours) return { ok: true };
    return validateCongeAgainstSolde({
      employeId: form.employeId,
      nbJours: Number(form.nbJours),
      typeConge: typeEffectif,
      conges: employeConges,
    });
  }, [form.employeId, typeEffectif, form.nbJours, employeConges]);

  const patch = (patchObj) => {
    setSubmitError("");
    setForm((f) => ({ ...f, ...patchObj }));
  };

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
    () => [
      ...TYPES_CONGE.map((t) => ({ value: t, label: t })),
      { value: TYPE_CONGE_AUTRE, label: "Autre" },
    ],
    []
  );

  const demiOptions = useMemo(
    () => DEMI_JOURNEES.map((value) => ({ value, label: value })),
    []
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");

    if (form.typeConge === TYPE_CONGE_AUTRE && !form.typeLibre.trim()) {
      setSubmitError("Indiquez le type de congé souhaité.");
      return;
    }
    if (!String(form.commentaires || "").trim()) {
      setSubmitError("Indiquez le motif de la demande.");
      return;
    }

    let justificatif = null;
    if (fichier) {
      try {
        justificatif = await readDocumentDataUrl(fichier);
      } catch (err) {
        setSubmitError(err.message || "Impossible de lire le justificatif.");
        return;
      }
    }
    const payload = congeFromForm({ ...form, justificatif });
    if (!payload.typeConge) {
      setSubmitError("Indiquez le type de congé souhaité.");
      return;
    }
    if (isEdit) {
      window.alert("Modification enregistrée (démo — persistance à brancher sur l'API).");
      navigate(`/admin/rh/conges/${congeId}`);
      return;
    }

    try {
      await appendConge(payload);
      navigate("/admin/rh/conges");
    } catch (err) {
      setSubmitError(err.message || "Impossible d'enregistrer la demande.");
    }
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
            onClick={() => navigate("/admin/rh/conges")}
            aria-label="Retour à la liste"
          >
            <IconBackArrow />
          </button>
          <h1 className="rh-nouvelle-demande-conge__title">
            {isEdit ? "Modifier le congé" : "Nouveau congé"}
          </h1>
        </header>

        <div className="rh-nouvelle-demande-conge__body">
          {congesSummary ? (
            <p className="rh-conge-solde-inline">
              Solde restant pour cet employé :{" "}
              <strong>{congesSummary.remaining} jour(s)</strong> sur{" "}
              {congesSummary.total}
              {congesSummary.reserved > 0
                ? ` (${congesSummary.reserved} jour(s) en attente)`
                : ""}
            </p>
          ) : null}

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
            {form.typeConge === TYPE_CONGE_AUTRE ? (
              <Field id="rh-conge-type-libre" label="Type de congé souhaité">
                <input
                  id="rh-conge-type-libre"
                  value={form.typeLibre}
                  onChange={(e) => patch({ typeLibre: e.target.value })}
                  placeholder="Ex. Congé pour examen"
                  maxLength={80}
                  required
                />
              </Field>
            ) : (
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
            )}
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
            {form.typeConge === TYPE_CONGE_AUTRE ? (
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
            ) : null}
            <Field id="rh-conge-demi" label="Demi-journée" className="rh-field--full">
              <RhSelect
                id="rh-conge-demi"
                value={form.demiJournee}
                onChange={(v) => patch({ demiJournee: v })}
                options={demiOptions}
                placeholder="Sélectionner"
              />
            </Field>
            <Field id="rh-conge-commentaires" label="Motif" className="rh-field--full">
              <textarea
                id="rh-conge-commentaires"
                className="rh-textarea"
                rows={4}
                placeholder="Pourquoi cette demande de congé ?"
                value={form.commentaires}
                onChange={(e) => patch({ commentaires: e.target.value })}
                required
              />
            </Field>
            <Field id="rh-conge-fichier" label="Justificatif" className="rh-field--full">
              <CongeJustificatifField
                id="rh-conge-fichier"
                file={fichier}
                existingName={fichierActuel}
                onChange={(next) => {
                  setFichier(next);
                  if (!next) setFichierActuel("");
                }}
              />
              <p className="conge-file-field__hint">
                Facultatif. PDF, JPG ou PNG, 5 Mo maximum.
              </p>
            </Field>
          </div>

          {typeEffectif && isCongeSurSolde(typeEffectif) && form.nbJours && !soldePreview.ok ? (
            <p className="rh-conge-solde-error">{soldePreview.message}</p>
          ) : null}
          {submitError ? <p className="rh-conge-solde-error">{submitError}</p> : null}
        </div>

        <div className="rh-nouvelle-demande-conge__footer">
          <button
            type="button"
            className="rh-conge-btn rh-conge-btn--outline"
            onClick={() => navigate("/admin/rh/conges")}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="rh-conge-btn rh-conge-btn--primary"
            disabled={isCongeSurSolde(typeEffectif) && form.nbJours && !soldePreview.ok}
          >
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
