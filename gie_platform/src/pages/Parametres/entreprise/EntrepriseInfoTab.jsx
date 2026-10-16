import React, { useCallback, useEffect, useRef, useState } from "react";
import SurfaceModal from "../../../components/ui/SurfaceModal";
import {
  getEntrepriseProfile,
  updateEntrepriseProfile,
} from "../../../services/entrepriseService";
import EntrepriseMatriculeFields from "./EntrepriseMatriculeFields";

function InfoCell({ label, value, className = "" }) {
  return (
    <div className={`pe-info-cell ${className}`.trim()}>
      <span className="pe-info-cell__label">{label}</span>
      <span className="pe-info-cell__value">{value || "—"}</span>
    </div>
  );
}

function CompanyLogo({ logoUrl, companyName, emptyLabel = "Aucun logo" }) {
  if (logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`Logo ${companyName || "entreprise"}`}
        className="pe-logo-card__img"
      />
    );
  }

  return (
    <div className="pe-logo-card__empty" role="img" aria-label={emptyLabel}>
      <span className="pe-logo-card__empty-text">{emptyLabel}</span>
    </div>
  );
}

export default function EntrepriseInfoTab() {
  const [profile, setProfile] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState({});
  const [saving, setSaving] = useState(false);
  const logoInputRef = useRef(null);

  const loadProfile = useCallback(() => {
    return getEntrepriseProfile()
      .then(setProfile)
      .catch(() =>
        window.alert("Impossible de charger les informations entreprise."),
      );
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const openEdit = () => {
    setDraft({ ...profile });
    setEditOpen(true);
  };

  const handleLogoFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      window.alert("Veuillez sélectionner une image (PNG, JPG, SVG…).");
      e.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      window.alert("L'image ne doit pas dépasser 2 Mo.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setDraft((d) => ({ ...d, logoUrl: String(reader.result || "") }));
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await updateEntrepriseProfile(draft);
      setProfile(updated);
      setEditOpen(false);
    } catch (err) {
      window.alert(err.message || "Erreur lors de l'enregistrement.");
    } finally {
      setSaving(false);
    }
  };

  if (!profile) {
    return <p className="pe-loading">Chargement…</p>;
  }

  const draftLogoUrl = draft.logoUrl || null;

  return (
    <>
      <div className="pe-info-layout">
        <div className="pe-info-card">
          <header className="pe-info-card__header">
            <div>
              <h2 className="pe-info-card__title">Informations générales</h2>
              <p className="pe-info-card__subtitle">
                Identité et coordonnées de l&apos;entreprise
              </p>
            </div>
            <button
              type="button"
              className="pe-btn pe-btn--edit"
              onClick={openEdit}
            >
              <span aria-hidden>✎</span> Modifier
            </button>
          </header>

          <div className="pe-info-grid">
            <InfoCell label="Nom de l'entreprise" value={profile.companyName} />
            <InfoCell label="Pays" value={profile.country} />
            <InfoCell label="Ville" value={profile.city} />
            <InfoCell label="Téléphone" value={profile.phone} />
            <InfoCell label="E-mail" value={profile.email} />
            <InfoCell
              label="Adresse"
              value={profile.address}
              className="pe-info-cell--span-2"
            />
          </div>

          <section className="pe-matricule-panel" aria-label="Matricule employés">
            <div className="pe-matricule-panel__head">
              <h3 className="pe-matricule-panel__title">Matricule employés</h3>
              <p className="pe-matricule-panel__desc">
                Préfixe utilisé pour générer les matricules RH
              </p>
            </div>
            <EntrepriseMatriculeFields
              companyName={profile.companyName}
              matriculePrefix={profile.matriculePrefix}
              nextMatriculePreview={profile.nextMatriculePreview}
              onUpdated={setProfile}
            />
          </section>
        </div>

        <aside className="pe-logo-card" aria-label="Logo entreprise">
          <span className="pe-logo-card__label">Logo</span>
          <CompanyLogo
            logoUrl={profile.logoUrl}
            companyName={profile.companyName}
          />
        </aside>
      </div>

      <SurfaceModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        className="products-modal--center pe-edit-modal"
        ariaLabel="Modifier l'entreprise"
      >
        <h3 className="pe-edit-modal__title">Modifier l&apos;entreprise</h3>
        <form className="pe-edit-form" onSubmit={handleSave}>
          <label className="pe-edit-form__field">
            <span>Nom de l&apos;entreprise</span>
            <input
              value={draft.companyName || ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, companyName: e.target.value }))
              }
              required
            />
          </label>
          <div className="pe-edit-form__row">
            <label className="pe-edit-form__field">
              <span>Pays</span>
              <input
                value={draft.country || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, country: e.target.value }))
                }
              />
            </label>
            <label className="pe-edit-form__field">
              <span>Ville</span>
              <input
                value={draft.city || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, city: e.target.value }))
                }
              />
            </label>
          </div>
          <div className="pe-edit-form__row">
            <label className="pe-edit-form__field">
              <span>Téléphone</span>
              <input
                type="tel"
                value={draft.phone || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, phone: e.target.value }))
                }
              />
            </label>
            <label className="pe-edit-form__field">
              <span>E-mail</span>
              <input
                type="email"
                value={draft.email || ""}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, email: e.target.value }))
                }
              />
            </label>
          </div>
          <label className="pe-edit-form__field">
            <span>Adresse</span>
            <textarea
              rows={3}
              value={draft.address || ""}
              onChange={(e) =>
                setDraft((d) => ({ ...d, address: e.target.value }))
              }
            />
          </label>

          <div className="pe-edit-form__field pe-edit-form__field--logo">
            <span>Logo de l&apos;entreprise</span>
            <div className="pe-edit-logo-preview">
              <CompanyLogo
                logoUrl={draftLogoUrl}
                companyName={draft.companyName}
                emptyLabel="Aucun logo — ajoutez une image"
              />
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
              className="pe-edit-logo-input"
              onChange={handleLogoFile}
            />
            <div className="pe-edit-logo-actions">
              <button
                type="button"
                className="pe-btn pe-btn--ghost"
                onClick={() => logoInputRef.current?.click()}
              >
                {draftLogoUrl ? "Changer le logo" : "Ajouter un logo"}
              </button>
              {draftLogoUrl ? (
                <button
                  type="button"
                  className="pe-btn pe-btn--ghost"
                  onClick={() => setDraft((d) => ({ ...d, logoUrl: null }))}
                >
                  Supprimer le logo
                </button>
              ) : null}
            </div>
            <small className="pe-edit-logo-hint">
              PNG, JPG ou SVG — 2 Mo max.
            </small>
          </div>

          <div className="pe-edit-form__actions">
            <button
              type="button"
              className="pe-btn pe-btn--ghost"
              onClick={() => setEditOpen(false)}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="pe-btn pe-btn--primary"
              disabled={saving}
            >
              {saving ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </SurfaceModal>
    </>
  );
}
