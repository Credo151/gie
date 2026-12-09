import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import RhSelect from "../../components/ui/RhSelect";
import RhDatePicker from "../../components/ui/RhDatePicker";
import authService from "../../services/authService";
import {
  appendConge,
  congeFromForm,
  diffDays,
  getCongesForEmploye,
  TYPES_CONGE,
} from "../../services/congesService";
import { getEmployeById } from "../../services/employesService";
import {
  computeCongesSummary,
  isCongeSurSolde,
  validateCongeAgainstSolde,
} from "../../services/congesSolde";

const emptyForm = () => ({
  typeConge: "",
  dateDebut: "",
  dateFin: "",
  motif: "",
});

export default function NouvelleDemandeCongeEmploye() {
  const navigate = useNavigate();
  const user = authService.getUser();
  const [form, setForm] = useState(emptyForm);
  const [conges, setConges] = useState([]);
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
  }, [user?.employeeId]);

  const summary = useMemo(
    () => computeCongesSummary(conges, user?.employeeId),
    [conges, user?.employeeId],
  );

  const nbJours = useMemo(() => {
    if (!form.dateDebut || !form.dateFin) return 0;
    return diffDays(form.dateDebut, form.dateFin);
  }, [form.dateDebut, form.dateFin]);

  const surSolde = isCongeSurSolde(form.typeConge);

  const validationPreview = useMemo(() => {
    if (!surSolde || !nbJours || !user?.employeeId) return { ok: true };
    return validateCongeAgainstSolde({
      employeId: user.employeeId,
      nbJours,
      typeConge: form.typeConge,
      conges,
    });
  }, [surSolde, nbJours, user?.employeeId, form.typeConge, conges]);

  const canSubmit =
    form.typeConge &&
    form.dateDebut &&
    form.dateFin &&
    nbJours > 0 &&
    (surSolde ? validationPreview.ok : true);

  const patch = (patchObj) => {
    setError("");
    setForm((f) => ({ ...f, ...patchObj }));
  };

  const typeOptions = TYPES_CONGE.map((t) => ({ value: t, label: t }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canSubmit) {
      if (surSolde && nbJours > 0 && !validationPreview.ok) {
        setError(
          validationPreview.message ||
            `Solde insuffisant : il vous reste ${summary.remaining} jour(s) disponible(s).`,
        );
      }
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const employe = await getEmployeById(user.employeeId).catch(() => null);
      const payload = congeFromForm({
        employeId: user.employeeId,
        fullName: user.fullName,
        departement: employe?.departement || "",
        typeConge: form.typeConge,
        dateDebut: form.dateDebut,
        dateFin: form.dateFin,
        motif: form.motif,
        statut: "En attente",
      });

      const check = validateCongeAgainstSolde({
        employeId: user.employeeId,
        nbJours: payload.nbJours,
        typeConge: payload.typeConge,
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

      <div className="employee-conges-solde-banner" aria-live="polite">
        <span>
          Solde restant : <strong>{summary.remaining} jour(s)</strong> sur{" "}
          {summary.total}
        </span>
        {summary.reserved > 0 ? (
          <span className="employee-conges-solde-banner__meta">
            ({summary.reserved} jour(s) déjà réservé(s) en attente)
          </span>
        ) : null}
      </div>

      <form className="employee-form-card" onSubmit={handleSubmit}>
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
          {form.typeConge && !surSolde ? (
            <p className="employee-form-hint">
              Ce type de congé ne consomme pas votre solde annuel de congés payés
              ({summary.total} jours).
            </p>
          ) : null}
        </div>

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

        <div className="employee-form-field">
          <label htmlFor="emp-conge-motif">Motif / commentaire</label>
          <textarea
            id="emp-conge-motif"
            className="employee-form-textarea"
            rows={4}
            value={form.motif}
            onChange={(e) => patch({ motif: e.target.value })}
            placeholder="Précisez le contexte de votre demande"
          />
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
