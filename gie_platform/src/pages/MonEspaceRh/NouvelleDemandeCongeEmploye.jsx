import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import RhSelect from "../../components/ui/RhSelect";
import RhDatePicker from "../../components/ui/RhDatePicker";
import authService from "../../services/authService";
import CongeJustificatifField from "../../components/features/ressources-humaines/CongeJustificatifField";
import {
  appendConge,
  congeFromForm,
  DEMI_JOURNEES,
  diffDays,
  getCongesForEmploye,
} from "../../services/congesService";
import { getActiveLeaveTypes } from "../../services/leaveTypesService";
import { readDocumentDataUrl } from "../../utils/documentUpload";
import { getEmployeById } from "../../services/employesService";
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
  typeConge: "",
  dateDebut: "",
  dateFin: "",
  demiJournee: "Non",
  motif: "",
  deduireCongeAnnuel: false,
});

export default function NouvelleDemandeCongeEmploye() {
  const navigate = useNavigate();
  const user = authService.getUser();
  const [form, setForm] = useState(emptyForm);
  const [fichier, setFichier] = useState(null);
  const [conges, setConges] = useState([]);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!authService.isAuthenticated() || user?.role !== "employee") {
      navigate(authService.getLoginPath(), { replace: true });
    }
  }, [navigate, user?.role]);

  useEffect(() => {
    if (!user?.employeeId) return;
    getCongesForEmploye(user.employeeId).then(setConges).catch(() => setConges([]));
    getActiveLeaveTypes().then(setLeaveTypes).catch(() => setLeaveTypes([]));
  }, [user?.employeeId]);

  const nbJours = useMemo(() => {
    if (!form.dateDebut || !form.dateFin) return 0;
    return diffDays(form.dateDebut, form.dateFin);
  }, [form.dateDebut, form.dateFin]);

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
    if (!soldeType || !user?.employeeId) return null;
    return (
      computeLeaveBalances({
        types: leaveTypes,
        conges,
        employeId: user.employeeId,
        year: congeYear({ dateDebut: form.dateDebut }),
      }).find((b) => b.label === soldeType.label) || null
    );
  }, [soldeType, leaveTypes, conges, user?.employeeId, form.dateDebut]);

  const validationPreview = useMemo(() => {
    if (!surSolde || !nbJours || !user?.employeeId) return { ok: true };
    return validateCongeAgainstSolde({
      types: leaveTypes,
      employeId: user.employeeId,
      nbJours,
      typeConge: typeEffectif,
      dateDebut: form.dateDebut,
      deduireCongeAnnuel: deduire,
      conges,
    });
  }, [surSolde, nbJours, user?.employeeId, typeEffectif, leaveTypes, form.dateDebut, deduire, conges]);

  const canSubmit =
    typeEffectif &&
    form.motif.trim() &&
    form.dateDebut &&
    form.dateFin &&
    nbJours > 0 &&
    (surSolde ? validationPreview.ok : true);

  const patch = (patchObj) => {
    setError("");
    setForm((f) => ({ ...f, ...patchObj }));
  };

  const typeOptions = leaveTypes.map((t) => ({ value: t.label, label: t.label }));
  const demiOptions = DEMI_JOURNEES.map((value) => ({ value, label: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) {
      if (!form.motif.trim()) {
        setError("Indiquez le motif de la demande.");
      } else if (surSolde && nbJours > 0 && !validationPreview.ok) {
        setError(validationPreview.message);
      }
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const employe = await getEmployeById(user.employeeId).catch(() => null);
      const justificatif = fichier ? await readDocumentDataUrl(fichier) : null;
      const payload = congeFromForm({
        employeId: user.employeeId,
        fullName: user.fullName,
        departement: employe?.departement || "",
        typeConge: typeEffectif,
        dateDebut: form.dateDebut,
        dateFin: form.dateFin,
        demiJournee: form.demiJournee,
        motif: form.motif,
        justificatif,
        statut: "En attente",
        deduireCongeAnnuel: deduire,
      });

      const check = validateCongeAgainstSolde({
        types: leaveTypes,
        employeId: user.employeeId,
        nbJours: payload.nbJours,
        typeConge: payload.typeConge,
        dateDebut: payload.dateDebut,
        deduireCongeAnnuel: payload.deduireCongeAnnuel,
        conges,
      });
      if (!check.ok) {
        setError(check.message);
        return;
      }

      const created = await appendConge(payload);
      navigate(`/mon-espace/conges/${created.id}`);
    } catch (err) {
      setError(err.message || "Impossible d'enregistrer la demande.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="employee-page employee-page--admin">
      <BreadcrumbTrail
        items={[
          { label: "Mon espace RH", to: "/mon-espace" },
          { label: "Mes congés", to: "/mon-espace/conges" },
          { label: "Nouvelle demande", current: true },
        ]}
      />

      <header className="employee-page__head">
        <h1>Nouvelle demande de congé</h1>
      </header>

      {typeBalance ? (
        <div className="employee-conges-solde-banner" aria-live="polite">
          <span>
            {typeBalance.label} : <strong>{typeBalance.remaining} jour(s)</strong> restant(s)
            sur {typeBalance.available}
          </span>
          {typeBalance.pending > 0 ? (
            <span className="employee-conges-solde-banner__meta">
              ({typeBalance.pending} jour(s) déjà réservé(s) en attente)
            </span>
          ) : null}
        </div>
      ) : null}

      <form className="employee-form-card" onSubmit={handleSubmit}>
        <div className="employee-form-block">
          <div className="employee-form-row">
            <div className="employee-form-field">
              <label htmlFor="emp-conge-type">Type de congé</label>
              <RhSelect
                id="emp-conge-type"
                value={form.typeConge}
                onChange={(v) => patch({ typeConge: v })}
                options={typeOptions}
                placeholder="Sélectionner"
                required
              />
            </div>
          </div>
          {selectedType && isUnlimitedLeaveType(selectedType) && !deductible ? (
            <p className="employee-form-hint">
              Ce type de congé n'est pas soumis à un quota annuel.
            </p>
          ) : null}
          {deductible ? (
            <label className="rh-conge-deduct" htmlFor="emp-conge-deduire">
              <input
                id="emp-conge-deduire"
                type="checkbox"
                checked={form.deduireCongeAnnuel}
                onChange={(e) => patch({ deduireCongeAnnuel: e.target.checked })}
              />
              <span>
                Déduire de mon congé annuel
                <small>
                  Sans quota. Cochez pour imputer ces jours sur votre congé annuel ; le
                  responsable peut ajuster ce choix à la validation.
                </small>
              </span>
            </label>
          ) : null}
        </div>

        <div className="employee-form-block">
          <div className="employee-form-row">
            <div className="employee-form-field">
              <label htmlFor="emp-conge-debut">Date de début</label>
              <RhDatePicker
                id="emp-conge-debut"
                value={form.dateDebut}
                onChange={(v) => patch({ dateDebut: v })}
                required
              />
            </div>
            <div className="employee-form-field">
              <label htmlFor="emp-conge-fin">Date de fin</label>
              <RhDatePicker
                id="emp-conge-fin"
                value={form.dateFin}
                onChange={(v) => patch({ dateFin: v })}
                required
              />
            </div>
          </div>
          {nbJours > 0 ? (
            <p className="employee-form-hint">
              Durée calculée : <strong>{nbJours} jour(s)</strong>
            </p>
          ) : null}
          {surSolde && nbJours > 0 && !validationPreview.ok ? (
            <p className="employee-form-error" role="alert">
              {validationPreview.message}
            </p>
          ) : null}
        </div>

        <div className="employee-form-field">
          <label htmlFor="emp-conge-demi">Demi-journée</label>
          <RhSelect
            id="emp-conge-demi"
            value={form.demiJournee}
            onChange={(v) => patch({ demiJournee: v })}
            options={demiOptions}
            placeholder="Sélectionner"
          />
          <p className="employee-form-hint">
            Choisissez Oui si l'absence ne couvre qu'une demi-journée.
          </p>
        </div>

        <div className="employee-form-field">
          <label htmlFor="emp-conge-motif">Motif</label>
          <textarea
            id="emp-conge-motif"
            className="employee-form-textarea"
            rows={2}
            value={form.motif}
            onChange={(e) => patch({ motif: e.target.value })}
            placeholder="Pourquoi demandez-vous ce congé ?"
            required
          />
        </div>

        <div className="employee-form-field">
          <label htmlFor="emp-conge-fichier">Justificatif</label>
          <CongeJustificatifField
            id="emp-conge-fichier"
            file={fichier}
            onChange={setFichier}
          />
          <p className="employee-form-hint">
            Facultatif. PDF, JPG ou PNG, 5 Mo maximum.
          </p>
        </div>

        {error ? <p className="employee-form-error">{error}</p> : null}

        <div className="employee-form-actions">
          <button
            type="button"
            className="btn-outline"
            onClick={() => navigate("/mon-espace/conges")}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={submitting || !canSubmit}
          >
            Envoyer la demande
          </button>
        </div>
      </form>
    </div>
  );
}
