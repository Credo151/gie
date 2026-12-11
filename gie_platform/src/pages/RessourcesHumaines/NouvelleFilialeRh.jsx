import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, FileText, MapPin, Phone, UserRound } from "lucide-react";
import { RH_BASE } from "../../constants/routes";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import authService from "../../services/authService";
import { createSubsidiary } from "../../services/groupService";
import {
  COUNTRY_CURRENCY_OPTIONS,
  getDeviseForPays,
} from "../../constants/countriesCurrencies";
import {
  getBulletinTemplateById,
  getDefaultBulletinTemplateIdForPays,
} from "../../payroll/bulletinTemplates";
import { missingRequiredKycDocuments } from "../../constants/companyKycDocuments";
import { serializeKycDocuments } from "../../utils/companyKycFiles";
import CompanyKycDocumentsField from "../../components/features/entreprise/CompanyKycDocumentsField";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import "../../styles/rh-group.css";
import "../../styles/company-kyc.css";

const EMPTY_FORM = {
  name: "",
  country: "",
  city: "",
  address: "",
  phone: "",
  email: "",
  taxId: "",
  adminEmail: "",
  adminFullName: "",
  documents: {},
};

export default function NouvelleFilialeRh() {
  const navigate = useNavigate();
  const user = authService.getUser();
  const groupeNom = user?.companyName || "Groupe";

  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [createdAccount, setCreatedAccount] = useState(null);

  const devise = useMemo(
    () => getDeviseForPays(form.country) || "",
    [form.country],
  );
  const templatePaie = useMemo(() => {
    if (!form.country) return null;
    return getBulletinTemplateById(
      getDefaultBulletinTemplateIdForPays(form.country),
    );
  }, [form.country]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError("Le nom de la filiale est requis.");
      return;
    }
    if (!form.country.trim()) {
      setError("Sélectionnez le pays de la filiale.");
      return;
    }
    const contactEmail = (
      form.email.trim() || form.adminEmail.trim()
    ).toLowerCase();
    if (!contactEmail) {
      setError("L’e-mail de la filiale (ou de l’administrateur) est requis.");
      return;
    }
    if (!form.adminEmail.trim()) {
      setError("L’email de l’administrateur est requis.");
      return;
    }
    const manquants = missingRequiredKycDocuments(form.documents);
    if (manquants.length) {
      setError(
        "Ajoutez les documents KYC obligatoires (registre de commerce et pièce d’identité).",
      );
      return;
    }

    setSaving(true);
    setError("");
    try {
      const result = await createSubsidiary({
        name: form.name.trim(),
        country: form.country.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: contactEmail,
        taxId: form.taxId.trim(),
        adminEmail: form.adminEmail.trim(),
        adminFullName: form.adminFullName.trim(),
        documents: serializeKycDocuments(form.documents),
        // Modules hérités du siège côté API.
      });
      setCreatedAccount({
        email: result.adminAccount.email,
        username: result.adminAccount.username,
        temporaryPassword: result.adminAccount.temporaryPassword,
        fullName: result.adminAccount.fullName,
        emailSent: result.adminAccount.emailSent,
        emailSimulated: result.adminAccount.emailSimulated,
        emailError: result.adminAccount.emailError,
      });
    } catch (err) {
      setError(err.message || "Impossible de créer la filiale");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rh-group-page rh-group-page--form">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        title="Filiale et compte créés"
        introPrefix="Le compte administrateur de"
        onClose={() => {
          setCreatedAccount(null);
          navigate(`${RH_BASE}/vue-groupe`);
        }}
      />

      <ListPageHeader
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Ressources Humaines", to: `${RH_BASE}/tableau-de-bord` },
              { label: "Vue groupe", to: `${RH_BASE}/vue-groupe` },
              { label: "Nouvelle filiale", current: true },
            ]}
          />
        }
        title="Créer une filiale"
      />

      <p className="rh-group-intro">
        Ajoutez une entreprise rattachée à <strong>{groupeNom}</strong>. Elle
        démarre sans données métier (employés, congés, paie) ; le pays fixe la
        devise et le modèle de fiche de paie.
      </p>

      <form
        className="rh-group-form rh-group-form--sections"
        onSubmit={handleSubmit}
      >
        <section
          className="rh-group-form__section"
          aria-labelledby="filiale-identite"
        >
          <header className="rh-group-form__section-head">
            <span className="rh-group-form__section-icon" aria-hidden>
              <Building2 size={18} strokeWidth={1.85} />
            </span>
            <div>
              <h2 id="filiale-identite">Identité de la filiale</h2>
              <p>Informations légales et de contact de l’entité.</p>
            </div>
          </header>

          <div className="rh-group-form__grid">
            <label className="rh-group-form__field">
              <span>
                Nom de la filiale <em aria-hidden>*</em>
              </span>
              <input
                className="crm-input"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                placeholder="Ex. Ezeck France, Ezeck Bénin…"
                required
                autoComplete="organization"
              />
            </label>

            <label className="rh-group-form__field">
              <span>
                Pays <em aria-hidden>*</em>
              </span>
              <span className="rh-group-form__select-row">
                <span className="rh-group-form__select-addon" aria-hidden>
                  <MapPin size={16} strokeWidth={1.85} />
                </span>
                <select
                  className="crm-select"
                  value={form.country}
                  onChange={(e) => setField("country", e.target.value)}
                  required
                >
                  <option value="" disabled>
                    Sélectionner un pays
                  </option>
                  {COUNTRY_CURRENCY_OPTIONS.map((c) => (
                    <option key={c.pays} value={c.pays}>
                      {c.pays}
                    </option>
                  ))}
                </select>
              </span>
            </label>

            <label className="rh-group-form__field">
              <span>Ville</span>
              <input
                className="crm-input"
                value={form.city}
                onChange={(e) => setField("city", e.target.value)}
                placeholder="Ex. Cotonou, Paris…"
                autoComplete="address-level2"
              />
            </label>

            <label className="rh-group-form__field">
              <span>Adresse</span>
              <input
                className="crm-input"
                value={form.address}
                onChange={(e) => setField("address", e.target.value)}
                placeholder="Rue, quartier, boîte postale…"
                autoComplete="street-address"
              />
            </label>

            <label className="rh-group-form__field">
              <span>Téléphone de l’entreprise</span>
              <span className="rh-group-form__select-row">
                <span className="rh-group-form__select-addon" aria-hidden>
                  <Phone size={16} strokeWidth={1.85} />
                </span>
                <input
                  type="tel"
                  className="crm-input"
                  value={form.phone}
                  onChange={(e) => setField("phone", e.target.value)}
                  placeholder="+229 …"
                  autoComplete="tel"
                />
              </span>
            </label>

            <label className="rh-group-form__field">
              <span>
                E-mail de la filiale <em aria-hidden>*</em>
              </span>
              <input
                type="email"
                className="crm-input"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                placeholder="contact.filiale@entreprise.com"
                required
                autoComplete="email"
              />
            </label>

            <label className="rh-group-form__field">
              <span>NIF / IFU / SIRET</span>
              <input
                className="crm-input"
                value={form.taxId}
                onChange={(e) => setField("taxId", e.target.value)}
                placeholder="Identifiant fiscal"
              />
            </label>

            <div
              className="rh-group-form__field rh-group-form__meta"
              aria-live="polite"
            >
              <span>Paramètres dérivés du pays</span>
              <div className="rh-group-form__meta-card rh-group-form__meta-card--row">
                <p>
                  <strong>Devise</strong>
                  <span>{devise || "—"}</span>
                </p>
                <span className="rh-group-form__meta-sep" aria-hidden>
                  ·
                </span>
                <p>
                  <strong>Modèle</strong>
                  <span>
                    {templatePaie
                      ? templatePaie.label
                      : "Sélectionnez un pays"}
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          className="rh-group-form__section"
          aria-labelledby="filiale-admin"
        >
          <header className="rh-group-form__section-head">
            <span className="rh-group-form__section-icon" aria-hidden>
              <UserRound size={18} strokeWidth={1.85} />
            </span>
            <div>
              <h2 id="filiale-admin">Administrateur de la filiale</h2>
              <p>
                Compte qui gérera cette filiale. Un mot de passe temporaire sera
                généré à la création.
              </p>
            </div>
          </header>

          <div className="rh-group-form__grid">
            <label className="rh-group-form__field">
              <span>Nom complet</span>
              <input
                className="crm-input"
                value={form.adminFullName}
                onChange={(e) => setField("adminFullName", e.target.value)}
                placeholder="Prénom Nom"
                autoComplete="name"
              />
            </label>
            <label className="rh-group-form__field">
              <span>
                Email professionnel <em aria-hidden>*</em>
              </span>
              <input
                type="email"
                className="crm-input"
                value={form.adminEmail}
                onChange={(e) => setField("adminEmail", e.target.value)}
                placeholder="admin.filiale@entreprise.com"
                required
                autoComplete="email"
              />
            </label>
          </div>
        </section>

        <section className="rh-group-form__section" aria-labelledby="filiale-kyc">
          <header className="rh-group-form__section-head">
            <span className="rh-group-form__section-icon" aria-hidden>
              <FileText size={18} strokeWidth={1.85} />
            </span>
            <div>
              <h2 id="filiale-kyc">Documents administratifs (KYC)</h2>
              <p>
                Pièces pour vérifier que la filiale est en règle dans son pays.
              </p>
            </div>
          </header>
          <CompanyKycDocumentsField
            value={form.documents}
            onChange={(documents) => setField("documents", documents)}
          />
        </section>

        {error ? <p className="rh-group-error">{error}</p> : null}

        <div className="rh-group-form__actions">
          <Link to={`${RH_BASE}/vue-groupe`} className="btn-outline">
            Annuler
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Création…" : "Créer la filiale"}
          </button>
        </div>
      </form>
    </div>
  );
}
