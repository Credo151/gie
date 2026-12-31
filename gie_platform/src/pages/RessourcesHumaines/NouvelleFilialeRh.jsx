import React, { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Building2, FileText, MapPin, Phone, UserRound } from "lucide-react";
import { RH_BASE } from "../../constants/routes";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import authService from "../../services/authService";
import {
  createSubsidiary,
  listGroupMothers,
  peekGroupMothers,
  resendSubsidiaryCredentials,
} from "../../services/groupService";
import {
  canManageGroupEntities,
  isMotherAdmin,
  isTopGroupAdmin,
} from "../../constants/companyTypes";
import {
  COUNTRY_CURRENCY_OPTIONS,
  getDeviseForPays,
} from "../../constants/countriesCurrencies";
import { countryDisplayLabel } from "../../utils/countryFlag";
import {
  getBulletinTemplateById,
  getDefaultBulletinTemplateIdForPays,
} from "../../payroll/bulletinTemplates";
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
  motherId: "",
  attachTo: "mother",
};

/** @typedef {'mother' | 'subsidiary'} EntityKind */

export default function NouvelleFilialeRh() {
  const navigate = useNavigate();
  const user = authService.getUser();
  const groupeNom = user?.companyName || "Groupe";
  const estSiegeGroupe = isTopGroupAdmin(user);
  const estMere = isMotherAdmin(user);

  const [kind, setKind] = useState(/** @type {EntityKind} */ ("subsidiary"));
  const [meres, setMeres] = useState(() => peekGroupMothers() || []);
  const [meresLoading, setMeresLoading] = useState(
    () => estSiegeGroupe && !peekGroupMothers(),
  );
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [quitusIndisponible, setQuitusIndisponible] = useState(false);
  const [createdAccount, setCreatedAccount] = useState(null);

  useEffect(() => {
    if (!estSiegeGroupe) return;
    let ignore = false;
    const cached = peekGroupMothers();
    if (cached) {
      setMeres(cached);
      setMeresLoading(false);
    }
    listGroupMothers()
      .then((list) => {
        if (ignore) return;
        setMeres(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (ignore || cached) return;
        setMeres([]);
      })
      .finally(() => {
        if (!ignore) setMeresLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, [estSiegeGroupe]);

  const creerMere = estSiegeGroupe && kind === "mother";
  const entityLabel = creerMere ? "entreprise mère" : "filiale";
  const rattacheeAuGroupe =
    estSiegeGroupe && !creerMere && form.attachTo === "group";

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
    setQuitusIndisponible(false);
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!form.name.trim()) {
      setError(`Le nom de la ${entityLabel} est requis.`);
      return;
    }
    if (!creerMere && !form.country.trim()) {
      setError("Sélectionnez le pays de la filiale.");
      return;
    }
    if (estSiegeGroupe && !creerMere && !rattacheeAuGroupe && !form.motherId) {
      setError("Choisissez l’entreprise mère de rattachement.");
      return;
    }
    const contactEmail = (
      form.email.trim() || form.adminEmail.trim()
    ).toLowerCase();
    if (!contactEmail) {
      setError(
        `L’e-mail de la ${entityLabel} (ou de l’administrateur) est requis.`,
      );
      return;
    }
    if (!form.adminEmail.trim()) {
      setError("L’email de l’administrateur est requis.");
      return;
    }
    setSaving(true);
    setError("");
    setQuitusIndisponible(false);
    try {
      const result = await createSubsidiary({
        kind: creerMere ? "mother" : "subsidiary",
        attachTo: creerMere ? undefined : rattacheeAuGroupe ? "group" : "mother",
        motherId:
          creerMere || rattacheeAuGroupe ? undefined : form.motherId || undefined,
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
      });
      setCreatedAccount({
        companyId: result.company?.id,
        email: result.adminAccount.email,
        fullName: result.adminAccount.fullName,
        emailSent: result.adminAccount.emailSent,
        emailSimulated: result.adminAccount.emailSimulated,
      });
    } catch (err) {
      setError(err.message || `Impossible de créer la ${entityLabel}`);
      setQuitusIndisponible(err?.status === 503);
    } finally {
      setSaving(false);
    }
  };

  if (!canManageGroupEntities(user)) {
    return <Navigate to={`${RH_BASE}/vue-groupe`} replace />;
  }

  return (
    <div className="rh-group-page rh-group-page--form">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        title={creerMere ? "Entreprise mère créée" : "Filiale et compte créés"}
        introPrefix="Le compte administrateur de"
        onResend={() => resendSubsidiaryCredentials(createdAccount.companyId)}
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
              {
                label: creerMere ? "Nouvelle entreprise mère" : "Nouvelle filiale",
                current: true,
              },
            ]}
          />
        }
        title={creerMere ? "Créer une entreprise mère" : "Créer une filiale"}
      />

      <p className="rh-group-intro">
        {estMere ? (
          <>
            Ajoutez une filiale rattachée à <strong>{groupeNom}</strong>.
          </>
        ) : creerMere ? (
          <>
            Créez une entreprise mère du groupe <strong>{groupeNom}</strong>.
            Son admin pourra ensuite créer
            des filiales.
          </>
        ) : (
          <>
            {rattacheeAuGroupe ? (
              <>
                Ajoutez une filiale rattachée directement au groupe{" "}
                <strong>{groupeNom}</strong>
              </>
            ) : (
              <>
                Ajoutez une filiale rattachée à une entreprise mère de{" "}
                <strong>{groupeNom}</strong>
              </>
            )}
            . Le pays fixe la devise et le modèle de fiche de paie.
          </>
        )}
      </p>

      <form
        className="rh-group-form rh-group-form--sections"
        onSubmit={handleSubmit}
      >
        {estSiegeGroupe ? (
          <div className="rh-group-kind" role="group" aria-labelledby="filiale-kind">
            <p id="filiale-kind" className="rh-group-kind__label">
              Type d’entité
            </p>
            <div className="rh-group-kind__row">
              <label
                className={`rh-group-kind__card${kind === "mother" ? " is-active" : ""}`}
              >
                <input
                  type="radio"
                  name="entity-kind"
                  checked={kind === "mother"}
                  onChange={() => {
                    setKind("mother");
                    setError("");
                  }}
                />
                <span>Entreprise mère</span>
              </label>
              <label
                className={`rh-group-kind__card${kind === "subsidiary" ? " is-active" : ""}`}
              >
                <input
                  type="radio"
                  name="entity-kind"
                  checked={kind === "subsidiary"}
                  onChange={() => {
                    setKind("subsidiary");
                    setError("");
                  }}
                />
                <span>Filiale d’une mère</span>
              </label>
            </div>
          </div>
        ) : null}

        <section
          className="rh-group-form__section"
          aria-labelledby="filiale-identite"
        >
          <header className="rh-group-form__section-head">
            <span className="rh-group-form__section-icon" aria-hidden>
              <Building2 size={18} strokeWidth={1.85} />
            </span>
            <div>
              <h2 id="filiale-identite">
                Identité de {creerMere ? "l’entreprise mère" : "la filiale"}
              </h2>
              <p>Informations légales et de contact de l’entité.</p>
            </div>
          </header>

          <div className="rh-group-form__grid">
            {estSiegeGroupe && !creerMere ? (
              <label className="rh-group-form__field rh-group-form__field--full">
                <span>Rattachement</span>
                <select
                  className="crm-select"
                  value={form.attachTo}
                  onChange={(e) => {
                    setField("attachTo", e.target.value);
                    if (e.target.value === "group") setField("motherId", "");
                  }}
                >
                  <option value="mother">À une entreprise mère</option>
                  <option value="group">Directement au groupe ({groupeNom})</option>
                </select>
              </label>
            ) : null}

            {estSiegeGroupe && !creerMere && !rattacheeAuGroupe ? (
              <label className="rh-group-form__field rh-group-form__field--full">
                <span>
                  Entreprise mère <em aria-hidden>*</em>
                </span>
                <select
                  className="crm-select"
                  value={form.motherId}
                  onChange={(e) => setField("motherId", e.target.value)}
                  required
                >
                  <option value="" disabled>
                    {meresLoading
                      ? "Chargement des entreprises mères…"
                      : meres.length
                        ? "Sélectionner une entreprise mère"
                        : "Aucune entreprise mère — créez-en une d’abord"}
                  </option>
                  {meres.map((m) => (
                    <option key={String(m.id)} value={String(m.id)}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <label className="rh-group-form__field">
              <span>
                Nom {creerMere ? "de l’entreprise mère" : "de la filiale"}{" "}
                <em aria-hidden>*</em>
              </span>
              <input
                className="crm-input"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
                placeholder={
                  creerMere
                    ? "Ex. Holding Services, Holding Immobilier…"
                    : "Ex. Filiale Bénin, Filiale France…"
                }
                required
                autoComplete="organization"
              />
            </label>

            <label className="rh-group-form__field">
              <span>
                Pays {!creerMere ? <em aria-hidden>*</em> : null}
              </span>
              <span className="rh-group-form__select-row">
                <span className="rh-group-form__select-addon" aria-hidden>
                  <MapPin size={16} strokeWidth={1.85} />
                </span>
                <select
                  className="crm-select"
                  value={form.country}
                  onChange={(e) => setField("country", e.target.value)}
                  required={!creerMere}
                >
                  <option value="" disabled={!creerMere}>
                    {creerMere ? "Optionnel" : "Sélectionner un pays"}
                  </option>
                  {COUNTRY_CURRENCY_OPTIONS.map((c) => (
                    <option key={c.pays} value={c.pays}>
                      {countryDisplayLabel(c.pays)}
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
                E-mail {creerMere ? "de l’entreprise mère" : "de la filiale"}{" "}
                <em aria-hidden>*</em>
              </span>
              <input
                type="email"
                className="crm-input"
                value={form.email}
                onChange={(e) => setField("email", e.target.value)}
                placeholder="contact@entreprise.com"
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

            {!creerMere ? (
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
            ) : null}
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
              <h2 id="filiale-admin">
                Administrateur {creerMere ? "de l’entreprise mère" : "de la filiale"}
              </h2>
              <p>
                Compte qui gérera cette entité. Un mot de passe temporaire sera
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
                placeholder="admin@entreprise.com"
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
              <p>Pièces pour vérifier que l’entité est en règle.</p>
            </div>
          </header>
          <CompanyKycDocumentsField
            value={form.documents}
            onChange={(documents) => setField("documents", documents)}
          />
        </section>

        {error ? (
          <div className="rh-group-error">
            <p style={{ margin: 0 }}>{error}</p>
            {quitusIndisponible ? (
              <p style={{ margin: "0.5rem 0 0" }}>
                Vos informations sont conservées : rien n’a été créé.{" "}
                <button
                  type="button"
                  className="btn-outline"
                  disabled={saving}
                  onClick={() => handleSubmit()}
                >
                  {saving ? "Nouvel essai…" : "Réessayer"}
                </button>
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="rh-group-form__actions">
          <Link to={`${RH_BASE}/vue-groupe`} className="btn-outline">
            Annuler
          </Link>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving
              ? "Création…"
              : creerMere
                ? "Créer l’entreprise mère"
                : "Créer la filiale"}
          </button>
        </div>
      </form>
    </div>
  );
}
