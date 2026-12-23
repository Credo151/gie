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
} from "../../services/congesService";
import { getActiveLeaveTypes } from "../../services/leaveTypesService";
import { readDocumentDataUrl } from "../../utils/documentUpload";
import { getEmployes } from "../../services/employesService";
import {
  computeLeaveBalances,
  congeYear,
  findAnnualLeaveType,
  findLeaveType,
  isDeductibleLeaveType,
  isUnlimitedLeaveType,
  validateCongeAgainstSolde,
} from "../../services/congesSolde";

const emptyForm = () => ({
  employeId: "",
  fullName: "",
  departement: "",
  decision: "En attente",
  nbJours: "",
  typeConge: "",
  dateDebut: "",
  dateFin: "",
  demiJournee: "Non",
  commentaires: "",
  deduireCongeAnnuel: false,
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
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [nbJoursManual, setNbJoursManual] = useState(false);
  const [submitError, setSubmitError] = useState("");

  useEffect(() => {
    getEmployes().then(setEmployes).catch(() => setEmployes([]));
    getActiveLeaveTypes().then(setLeaveTypes).catch(() => setLeaveTypes([]));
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
          typeConge: c.typeConge || "",
          dateDebut: c.dateDebut || "",
          dateFin: c.dateFin || "",
          demiJournee: c.demiJournee === "Oui" ? "Oui" : "Non",
          commentaires: c.motif || c.commentaireRh || "",
          deduireCongeAnnuel: c.deduireCongeAnnuel === true,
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

  const typeEffectif = form.typeConge;
  const selectedType = findLeaveType(leaveTypes, typeEffectif);
  const deductible = isDeductibleLeaveType(selectedType);
  const deduire = deductible && form.deduireCongeAnnuel;
  const soldeType =
    selectedType && !isUnlimitedLeaveType(selectedType)
      ? selectedType
      : deduire
        ? findAnnualLeaveType(leaveTypes)
        : null;
  const surSolde = Boolean(soldeType);

  const typeBalance = useMemo(() => {
    if (!form.employeId || !soldeType) return null;
    return (
      computeLeaveBalances({
        types: leaveTypes,
        conges: employeConges,
        employeId: form.employeId,
        year: congeYear({ dateDebut: form.dateDebut }),
      }).find((b) => b.label === soldeType.label) || null
    );
  }, [form.employeId, soldeType, leaveTypes, employeConges, form.dateDebut]);

  const soldePreview = useMemo(() => {
    if (!form.employeId || !surSolde || !form.nbJours) return { ok: true };
    return validateCongeAgainstSolde({
      types: leaveTypes,
      employeId: form.employeId,
      nbJours: Number(form.nbJours),
      typeConge: typeEffectif,
      dateDebut: form.dateDebut,
      deduireCongeAnnuel: deduire,
      conges: employeConges,
      allowInactive: isEdit,
    });
  }, [form.employeId, surSolde, form.nbJours, leaveTypes, typeEffectif, form.dateDebut, deduire, employeConges, isEdit]);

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

  const typeOptions = useMemo(() => {
    const options = leaveTypes.map((t) => ({ value: t.label, label: t.label }));
    if (form.typeConge && !findLeaveType(leaveTypes, form.typeConge)) {
      options.push({ value: form.typeConge, label: form.typeConge });
    }
    return options;
  }, [leaveTypes, form.typeConge]);

  const demiOptions = useMemo(
    () => DEMI_JOURNEES.map((value) => ({ value, label: value })),
    []
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError("");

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
    const payload = congeFromForm({ ...form, deduireCongeAnnuel: deduire, justificatif });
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
          {typeBalance ? (
            <p className="rh-conge-solde-inline">
              {typeBalance.label} — solde restant pour cet employé :{" "}
              <strong>{typeBalance.remaining} jour(s)</strong> sur{" "}
              {typeBalance.available}
              {typeBalance.pending > 0
                ? ` (${typeBalance.pending} jour(s) en attente)`
                : ""}
            </p>
          ) : selectedType && form.employeId ? (
            <p className="rh-conge-solde-inline">
              {selectedType.label} : pas de quota annuel.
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
            {deductible ? (
              <div className="rh-field rh-field--full">
                <label className="rh-conge-deduct" htmlFor="rh-conge-deduire-form">
                  <input
                    id="rh-conge-deduire-form"
                    type="checkbox"
                    checked={form.deduireCongeAnnuel}
                    onChange={(e) => patch({ deduireCongeAnnuel: e.target.checked })}
                  />
                  <span>
                    Déduire du congé annuel
                    <small>
                      {selectedType.label} sans quota : cochez pour imputer ces jours sur le
                      congé annuel de l'employé.
                    </small>
                  </span>
                </label>
              </div>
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

          {surSolde && form.nbJours && !soldePreview.ok ? (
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
            disabled={Boolean(surSolde && form.nbJours && !soldePreview.ok)}
          >
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
