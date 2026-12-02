import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import RhSelect from "../../components/ui/RhSelect";
import { getDepartements } from "../../services/departementsService";
import {
  appendOffre,
  offreFromForm,
  PAYS_OPTIONS,
  POSTES_OPTIONS,
  TELETRAVAIL_OPTIONS,
  TYPES_CONTRAT,
  updateOffre,
  VILLES_BY_PAYS,
  getOffreById,
} from "../../services/recrutementService";

const emptyForm = () => ({
  titrePoste: "",
  departement: "",
  typeContrat: "",
  pays: "",
  ville: "",
  teletravail: "",
  missions: "",
  competences: "",
});

function Field({ id, label, children, className = "" }) {
  return (
    <div className={`rh-field ${className}`.trim()}>
      {label ? <label htmlFor={id}>{label}</label> : null}
      {children}
    </div>
  );
}

export default function NouvelleOffre() {
  const navigate = useNavigate();
  const { offreId } = useParams();
  const isEdit = Boolean(offreId);
  const [form, setForm] = useState(emptyForm);
  const [departements, setDepartements] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getDepartements().then(setDepartements).catch(() => setDepartements([]));
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getOffreById(offreId)
      .then((o) => {
        if (!o) {
          navigate("/admin/rh/recrutement", { replace: true });
          return;
        }
        setForm({
          titrePoste: o.titrePoste || "",
          departement: o.departement || "",
          typeContrat: o.typeContrat || "",
          pays: o.pays || "",
          ville: o.ville || o.lieu || "",
          teletravail: o.teletravail || "",
          missions: o.missions || "",
          competences: o.competences || "",
        });
      })
      .finally(() => setLoading(false));
  }, [offreId, isEdit, navigate]);

  const patch = (patchObj) => setForm((f) => ({ ...f, ...patchObj }));

  const onPaysChange = (pays) => {
    patch({ pays, ville: "" });
  };

  const posteOptions = useMemo(() => POSTES_OPTIONS.map((p) => ({ value: p, label: p })), []);
  const deptOptions = useMemo(
    () => departements.map((d) => ({ value: d.nom, label: d.nom })),
    [departements]
  );
  const contratOptions = useMemo(() => TYPES_CONTRAT.map((t) => ({ value: t, label: t })), []);
  const paysOptions = useMemo(() => PAYS_OPTIONS.map((p) => ({ value: p, label: p })), []);
  const villeOptions = useMemo(() => {
    const villes = VILLES_BY_PAYS[form.pays] || [];
    return villes.map((v) => ({ value: v, label: v }));
  }, [form.pays]);
  const teletravailOptions = useMemo(
    () => TELETRAVAIL_OPTIONS.map((t) => ({ value: t, label: t })),
    []
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const payload = offreFromForm(form);
      if (isEdit) {
        await updateOffre(offreId, payload);
        navigate(`/admin/rh/recrutement/${offreId}`);
        return;
      }
      const created = await appendOffre(payload);
      navigate(`/admin/rh/recrutement/${created.id}`);
    } catch (err) {
      window.alert(err.message || "Impossible d'enregistrer l'offre.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="rh-nouvelle-offre rh-nouvelle-offre--loading">Chargement…</div>;
  }

  return (
    <div className="rh-nouvelle-offre">
      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
          { label: "Recrutements", to: "/admin/rh/recrutement" },
          { label: isEdit ? "Modifier l'offre" : "Nouvelle Offre", current: true },
        ]}
      />

      <form className="rh-nouvelle-offre__card" onSubmit={handleSubmit}>
        <header className="rh-nouvelle-offre__head">
          <button
            type="button"
            className="rh-nouvelle-offre__back"
            onClick={() => navigate("/admin/rh/recrutement")}
            aria-label="Retour à la liste"
          >
            <IconBackArrow />
          </button>
          <h1 className="rh-nouvelle-offre__title">{isEdit ? "Modifier l'offre" : "Nouvelle Offre"}</h1>
        </header>

        <div className="rh-nouvelle-offre__body">
          <div className="rh-offre-form">
            <Field id="rh-offre-titre" label="Titre du poste">
              <RhSelect
                id="rh-offre-titre"
                value={form.titrePoste}
                onChange={(v) => patch({ titrePoste: v })}
                options={posteOptions}
                placeholder="Sélectionner un poste"
                required
              />
            </Field>

            <div className="rh-offre-form__row2">
              <Field id="rh-offre-dept" label="Département">
                <RhSelect
                  id="rh-offre-dept"
                  value={form.departement}
                  onChange={(v) => patch({ departement: v })}
                  options={deptOptions}
                  placeholder="Sélectionner un département"
                  required
                />
              </Field>
              <Field id="rh-offre-contrat" label="Type de contrat">
                <RhSelect
                  id="rh-offre-contrat"
                  value={form.typeContrat}
                  onChange={(v) => patch({ typeContrat: v })}
                  options={contratOptions}
                  placeholder="Sélectionner un type de contrat"
                  required
                />
              </Field>
            </div>

            <Field id="rh-offre-lieu" label="Lieu">
              <div className="rh-offre-lieu-row">
                <RhSelect
                  id="rh-offre-pays"
                  value={form.pays}
                  onChange={onPaysChange}
                  options={paysOptions}
                  placeholder="Sélectionner un pays"
                  required
                />
                <RhSelect
                  id="rh-offre-ville"
                  value={form.ville}
                  onChange={(v) => patch({ ville: v })}
                  options={villeOptions}
                  placeholder="Sélectionner une ville"
                  required
                  disabled={!form.pays}
                />
                <RhSelect
                  id="rh-offre-tt"
                  value={form.teletravail}
                  onChange={(v) => patch({ teletravail: v })}
                  options={teletravailOptions}
                  placeholder="Télétravail"
                  required
                />
              </div>
            </Field>

            <Field id="rh-offre-missions" label="Mission principales">
              <textarea
                id="rh-offre-missions"
                className="rh-textarea"
                rows={5}
                placeholder="Décrire les missions principales du poste"
                value={form.missions}
                onChange={(e) => patch({ missions: e.target.value })}
                required
              />
            </Field>

            <Field id="rh-offre-competences" label="Compétences requises">
              <textarea
                id="rh-offre-competences"
                className="rh-textarea"
                rows={5}
                placeholder="Lister les compétences requises"
                value={form.competences}
                onChange={(e) => patch({ competences: e.target.value })}
              />
            </Field>
          </div>
        </div>

        <div className="rh-nouvelle-offre__footer">
          <button
            type="button"
            className="rh-recrut-btn rh-recrut-btn--outline"
            onClick={() => navigate("/admin/rh/recrutement")}
          >
            Annuler
          </button>
          <button
            type="submit"
            className="rh-recrut-btn rh-recrut-btn--primary"
            disabled={saving}
          >
            {saving
              ? "Enregistrement…"
              : isEdit
                ? "Enregistrer les modifications"
                : "Publier l'offre"}
          </button>
        </div>
      </form>
    </div>
  );
}
