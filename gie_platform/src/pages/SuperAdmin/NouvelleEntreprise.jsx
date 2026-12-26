import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Building2, Network } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ADMIN_BASE,
  ALL_MODULE_KEYS,
  MODULE_LABELS,
  QUITUS_DEPENDENT_MODULES,
} from "../../constants/routes";
import {
  STANDALONE,
  HOLDING,
  COMPANY_TYPE_LABELS,
  COMPANY_TYPE_DESCRIPTIONS,
} from "../../constants/companyTypes";
import { COUNTRY_CURRENCY_OPTIONS } from "../../constants/countriesCurrencies";
import { createCompany } from "../../services/companiesService";
import { getPlatformSettings } from "../../services/adminPlatformService";
import { serializeKycDocuments } from "../../utils/companyKycFiles";
import CompanyKycDocumentsField from "../../components/features/entreprise/CompanyKycDocumentsField";
import EmployeAccountCreatedModal from "../../components/features/ressources-humaines/EmployeAccountCreatedModal";
import "../../styles/company-kyc.css";

const CHAMP =
  "h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-[14px] font-medium text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#557C91] focus:ring-2 focus:ring-[#557C91]/15";

const TYPES = [
  { id: STANDALONE, Icone: Building2 },
  { id: HOLDING, Icone: Network },
];

/** Traduit le résultat de l'envoi à Quitus en message pour le super-admin. */
function messageQuitus(demande) {
  switch (demande?.etat) {
    case undefined:
    case "sans_quitus":
    case "deja_relie":
      return {};
    case "file_attente":
      return {
        warning:
          "Quitus n'a pas pu recevoir la demande pour l'instant. Elle est en attente et sera renvoyée automatiquement.",
      };
    case "erreur":
      return {
        warning: `Quitus a refusé la demande d'approbation${
          demande.message ? ` : ${demande.message}` : "."
        } L'entreprise est bien créée dans GIE.`,
      };
    default:
      return {
        info: "Demande d'approbation envoyée à Quitus. L'entreprise sera reliée dès que Quitus l'aura validée.",
      };
  }
}

export default function NouvelleEntreprise() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminFullName, setAdminFullName] = useState("");
  const [companyType, setCompanyType] = useState(STANDALONE);
  const [withQuitus, setWithQuitus] = useState(false);
  const [modules, setModules] = useState(["rh"]);
  const [documents, setDocuments] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [createdAccount, setCreatedAccount] = useState(null);

  useEffect(() => {
    getPlatformSettings()
      .then((settings) => {
        const defaults = Array.isArray(settings?.defaultModules)
          ? settings.defaultModules.filter((key) => ALL_MODULE_KEYS.includes(key))
          : [];
        if (defaults.length) setModules(defaults);
      })
      .catch(() => {});
  }, []);

  const toggleModule = (key) => {
    if (!withQuitus && QUITUS_DEPENDENT_MODULES.includes(key)) return;
    setModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key],
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    const contactEmail = (email.trim() || adminEmail.trim()).toLowerCase();
    if (!contactEmail) {
      setError("L’e-mail de l’entreprise (ou de l’administrateur) est requis.");
      return;
    }
    if (!adminEmail.trim()) {
      setError("L’e-mail de l’administrateur est requis.");
      return;
    }
    setLoading(true);
    try {
      const result = await createCompany({
        name,
        country,
        city,
        address,
        phone,
        email: contactEmail,
        adminEmail,
        adminFullName,
        modules,
        withQuitus,
        companyType,
        groupMode: companyType === HOLDING,
        documents: serializeKycDocuments(documents),
      });
      setCreatedAccount({
        companyId: result.company?.id,
        quitus: messageQuitus(result.quitusDemande),
        email: result.adminAccount.email,
        username: result.adminAccount.username,
        temporaryPassword: result.adminAccount.temporaryPassword,
        fullName: result.adminAccount.fullName,
        emailSent: result.adminAccount.emailSent,
        emailSimulated: result.adminAccount.emailSimulated,
        emailError: result.adminAccount.emailError,
        credentialsEmailScheduled:
          result.adminAccount.credentialsEmailScheduled,
        credentialsEmailDelayMs: result.adminAccount.credentialsEmailDelayMs,
      });
    } catch (err) {
      setError(err.message || "Impossible de créer l'entreprise");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="admin-page flex flex-col gap-4">
      <EmployeAccountCreatedModal
        open={Boolean(createdAccount)}
        account={createdAccount}
        employeName={createdAccount?.fullName}
        title="Entreprise et compte créés"
        introPrefix="Le compte administrateur de"
        warning={createdAccount?.quitus?.warning}
        info={createdAccount?.quitus?.info}
        onClose={() => {
          const id = createdAccount?.companyId;
          setCreatedAccount(null);
          navigate(
            id ? `${ADMIN_BASE}/entreprises/${id}` : `${ADMIN_BASE}/entreprises`,
          );
        }}
      />

      <header>
        <Link
          to={`${ADMIN_BASE}/entreprises`}
          className="mb-1 inline-flex items-center gap-1 text-[13px] font-semibold !text-slate-500 no-underline hover:!text-[#3f6377]"
        >
          <ArrowLeft size={14} aria-hidden />
          Entreprises
        </Link>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">
            Nouvelle entreprise
          </h2>
          <p className="m-0 text-[14px] font-medium text-slate-600">
            Choisissez le type, puis le compte qui administrera cette organisation.
          </p>
        </div>
      </header>

      <form className="flex flex-col gap-4" onSubmit={handleSubmit}>
        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <h3 className="m-0 text-[15px] font-extrabold tracking-tight text-[#263746]">
            Type d&apos;organisation
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {TYPES.map(({ id, Icone }) => {
              const actif = companyType === id;
              return (
                <label
                  key={id}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors",
                    actif
                      ? "border-[#557C91] bg-[#eef3f6]"
                      : "border-slate-200 bg-white hover:border-slate-300",
                  )}
                >
                  <input
                    type="radio"
                    name="companyType"
                    value={id}
                    checked={actif}
                    onChange={() => setCompanyType(id)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-lg",
                      actif ? "bg-[#557C91] text-white" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    <Icone size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-extrabold text-[#263746]">
                      {COMPANY_TYPE_LABELS[id]}
                    </span>
                    <span className="mt-1 block text-[13px] font-medium leading-snug text-slate-600">
                      {COMPANY_TYPE_DESCRIPTIONS[id]}
                    </span>
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1 grid size-4 shrink-0 place-items-center rounded-full border",
                      actif ? "border-[#3f6377] bg-[#557C91]" : "border-slate-300 bg-white",
                    )}
                  >
                    <span className={cn("size-1.5 rounded-full", actif ? "bg-white" : "bg-transparent")} />
                  </span>
                </label>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <h3 className="m-0 text-[15px] font-extrabold tracking-tight text-[#263746]">
            Entreprise
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 md:col-span-2">
              <span className="text-[13px] font-bold text-slate-700">Nom de l&apos;entreprise</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Nom commercial"
                autoComplete="organization"
                className={CHAMP}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">Pays</span>
              <select
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className={`${CHAMP} cursor-pointer`}
              >
                <option value="">Choisir un pays</option>
                {COUNTRY_CURRENCY_OPTIONS.map((option) => (
                  <option key={option.pays} value={option.pays}>
                    {option.pays}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">Ville</span>
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="ex. Cotonou"
                autoComplete="address-level2"
                className={CHAMP}
              />
            </label>
            <label className="flex flex-col gap-1.5 md:col-span-2">
              <span className="text-[13px] font-bold text-slate-700">Adresse</span>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                autoComplete="street-address"
                className={CHAMP}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">Téléphone de l&apos;entreprise</span>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
                className={CHAMP}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">
                E-mail de l&apos;entreprise
              </span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="contact@entreprise.com"
                className={CHAMP}
              />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <h3 className="m-0 text-[15px] font-extrabold tracking-tight text-[#263746]">
            Administrateur
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">Nom complet</span>
              <input
                value={adminFullName}
                onChange={(e) => setAdminFullName(e.target.value)}
                placeholder="Prénom Nom"
                autoComplete="name"
                className={CHAMP}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[13px] font-bold text-slate-700">Email</span>
              <input
                type="email"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                required
                autoComplete="email"
                placeholder="admin@entreprise.com"
                className={CHAMP}
              />
            </label>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <h3 className="m-0 text-[15px] font-extrabold tracking-tight text-[#263746]">
            Documents administratifs (KYC)
          </h3>
          <div className="mt-3">
            <CompanyKycDocumentsField
              value={documents}
              onChange={setDocuments}
              dense
            />
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <h3 className="m-0 text-[15px] font-extrabold tracking-tight text-[#263746]">
            Offre
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={!withQuitus}
              onClick={() => {
                setWithQuitus(false);
                setModules((prev) =>
                  prev.filter((k) => !QUITUS_DEPENDENT_MODULES.includes(k)),
                );
              }}
              className={cn(
                "rounded-xl border px-3 py-3 text-left text-[14px] font-bold",
                !withQuitus
                  ? "!border-[#557C91]/50 !bg-[#eef3f6] !text-[#263746]"
                  : "!border-slate-200 !bg-white !text-slate-600",
              )}
            >
              GIE uniquement
            </button>
            <button
              type="button"
              aria-pressed={withQuitus}
              onClick={() => setWithQuitus(true)}
              className={cn(
                "rounded-xl border px-3 py-3 text-left text-[14px] font-bold",
                withQuitus
                  ? "!border-[#557C91]/50 !bg-[#eef3f6] !text-[#263746]"
                  : "!border-slate-200 !bg-white !text-slate-600",
              )}
            >
              GIE + Quitus
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h3 className="m-0 text-[15px] font-extrabold tracking-tight text-[#263746]">
              Modules activés
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[12px] font-bold text-slate-600">
              {modules.length} / {ALL_MODULE_KEYS.length}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {ALL_MODULE_KEYS.map((key) => {
              const coche = modules.includes(key);
              const locked =
                QUITUS_DEPENDENT_MODULES.includes(key) && !withQuitus;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={coche}
                  disabled={locked}
                  onClick={() => toggleModule(key)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 !rounded-xl !px-3 !py-3 text-left text-[14px] font-bold",
                    locked && "cursor-not-allowed opacity-50",
                    coche
                      ? "!border !border-[#557C91]/50 !bg-[#eef3f6] !text-[#263746]"
                      : "!border !border-slate-200 !bg-white !text-slate-600 hover:!border-slate-300",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded border text-[11px] leading-none",
                      coche
                        ? "border-[#3f6377] bg-[#557C91] text-white"
                        : "border-slate-300 bg-white text-transparent",
                    )}
                  >
                    ✓
                  </span>
                  {MODULE_LABELS[key]}
                </button>
              );
            })}
          </div>
        </section>

        {error ? (
          <p className="m-0 rounded-lg bg-red-50 px-3 py-2 text-[14px] font-semibold text-red-800">
            {error}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link
            to={`${ADMIN_BASE}/entreprises`}
            className="inline-flex h-10 items-center !rounded-lg !border !border-slate-200 !bg-white px-4 text-[14px] font-bold !text-slate-700 no-underline hover:!bg-slate-50 hover:!text-slate-900"
          >
            Annuler
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex h-10 cursor-pointer items-center !rounded-lg !border !border-[#3f6377] !bg-[#557C91] px-4 !text-[14px] font-bold !text-white hover:!bg-[#446578] hover:!text-white disabled:cursor-wait disabled:opacity-60"
          >
            {loading ? "Création…" : "Créer l'entreprise"}
          </button>
        </div>
      </form>
    </div>
  );
}
