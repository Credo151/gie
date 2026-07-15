import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import ArrowBackIcon from "../../components/icons/ArrowBackIcon";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import "../../styles/nouvelle-formation.css";

export default function NouvelleFormation() {
  const navigate = useNavigate();
  const [expandExtra, setExpandExtra] = useState(false);
  const [formData, setFormData] = useState({
    titre: "",
    type: "",
    formateur: "",
    departement: "",
    employesConcernes: "",
    date: "",
    duree: "",
    objectifs: "",
    notes: "",
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    // Logique de soumission du formulaire
    console.log("Nouvelle formation:", formData);
    navigate("/ressources-humaines/developpement", {
      state: { reload: true },
    });
  };

  return (
    <div className="nouvelle-formation">
      {/* Header avec breadcrumb */}
      <div className="nouvelle-formation__breadcrumb">
        <BreadcrumbTrail
          items={[
            {
              label: "Ressources Humaines",
              to: "/ressources-humaines/tableau-de-bord",
            },
            {
              label: "Développement",
              to: "/ressources-humaines/developpement",
            },
            { label: "Ajouter une formation", current: true },
          ]}
        />
      </div>

      <div className="nouvelle-formation__container">
        {/* Header du formulaire */}
        <div className="nouvelle-formation__header">
          <button
            type="button"
            className="nouvelle-formation__back-btn"
            onClick={() => navigate("/ressources-humaines/developpement")}
            aria-label="Retour"
          >
            <ArrowBackIcon />
          </button>
          <h1 className="nouvelle-formation__title">Ajouter une formation</h1>
        </div>

        {/* Contenu du formulaire */}
        <form onSubmit={handleSubmit} className="nouvelle-formation__form">
          <div className="nouvelle-formation__form-content">
            {/* Ligne 1: Titre et Type */}
            <div className="nouvelle-formation__row">
              <div className="nouvelle-formation__field">
                <label htmlFor="titre">Titre de la formation</label>
                <input
                  type="text"
                  id="titre"
                  name="titre"
                  placeholder="Numéro CNSS"
                  value={formData.titre}
                  onChange={handleChange}
                  className="nouvelle-formation__input"
                />
              </div>
              <div className="nouvelle-formation__field">
                <label htmlFor="type">Type de la formation</label>
                <input
                  type="text"
                  id="type"
                  name="type"
                  placeholder="Nom du produit"
                  value={formData.type}
                  onChange={handleChange}
                  className="nouvelle-formation__input"
                />
              </div>
            </div>

            {/* Ligne 2: Formateur et Département */}
            <div className="nouvelle-formation__row">
              <div className="nouvelle-formation__field">
                <label htmlFor="formateur">Formateur</label>
                <select
                  id="formateur"
                  name="formateur"
                  value={formData.formateur}
                  onChange={handleChange}
                  className="nouvelle-formation__select"
                >
                  <option value="">Catégories du produit</option>
                  <option value="Alain Koffi">Alain Koffi</option>
                  <option value="Marie Dupont">Marie Dupont</option>
                  <option value="Samuel Tchao">Samuel Tchao</option>
                  <option value="Clara Boussif">Clara Boussif</option>
                  <option value="Nicolas Girard">Nicolas Girard</option>
                  <option value="Sophie Martin">Sophie Martin</option>
                </select>
              </div>
              <div className="nouvelle-formation__field">
                <label htmlFor="departement">Département</label>
                <input
                  type="text"
                  id="departement"
                  name="departement"
                  placeholder="Numéro CNSS"
                  value={formData.departement}
                  onChange={handleChange}
                  className="nouvelle-formation__input"
                />
              </div>
            </div>

            {/* Ligne 3: Employés concernés, Date et Durée */}
            <div className="nouvelle-formation__row date-row">
              <div className="nouvelle-formation__field">
                <label htmlFor="employesConcernes">Employés concernés</label>
                <input
                  type="text"
                  id="employesConcernes"
                  name="employesConcernes"
                  placeholder="Nom du produit"
                  value={formData.employesConcernes}
                  onChange={handleChange}
                  className="nouvelle-formation__input"
                />
              </div>
              <div className="nouvelle-formation__field">
                <label htmlFor="date">Date</label>
                <input
                  type="date"
                  id="date"
                  name="date"
                  value={formData.date}
                  onChange={handleChange}
                  className="nouvelle-formation__input nouvelle-formation__date-input"
                />
              </div>
              <div className="nouvelle-formation__field">
                <label htmlFor="duree">Durée</label>
                <input
                  type="text"
                  id="duree"
                  name="duree"
                  placeholder="Durée"
                  value={formData.duree}
                  onChange={handleChange}
                  className="nouvelle-formation__input"
                />
              </div>
            </div>

            {/* Objectifs (textarea) */}
            <div className="nouvelle-formation__row full-width">
              <div className="nouvelle-formation__field">
                <label htmlFor="objectifs">Objectifs</label>
                <textarea
                  id="objectifs"
                  name="objectifs"
                  placeholder="Numéro CNSS"
                  value={formData.objectifs}
                  onChange={handleChange}
                  className="nouvelle-formation__textarea"
                  rows="4"
                />
              </div>
            </div>

            {/* Données supplémentaires (section collapsible) */}
            <div className="nouvelle-formation__extra-section">
              <div className="nouvelle-formation__extra-header">
                <span className="nouvelle-formation__extra-title">
                  Données supplémentaires ( optionnel )
                </span>
                <div className="nouvelle-formation__extra-line" />
              </div>
              <button
                type="button"
                className="nouvelle-formation__extra-toggle"
                onClick={() => setExpandExtra(!expandExtra)}
              >
                {expandExtra ? "▼" : "▶"}
              </button>
            </div>

            {expandExtra && (
              <div className="nouvelle-formation__row full-width">
                <div className="nouvelle-formation__field">
                  <label htmlFor="notes">Notes supplémentaires</label>
                  <textarea
                    id="notes"
                    name="notes"
                    placeholder="Ajouter des notes..."
                    value={formData.notes}
                    onChange={handleChange}
                    className="nouvelle-formation__textarea"
                    rows="3"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Boutons d'action */}
          <div className="nouvelle-formation__actions">
            <button
              type="button"
              className="btn-outline"
              onClick={() => navigate("/ressources-humaines/developpement")}
            >
              Annuler
            </button>
            <button type="submit" className="btn-primary">
              Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
