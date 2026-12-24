import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import {
  createClient,
  getClientById,
  updateClient,
} from "../../services/clientService";
import {
  getActiveGroups,
  getGroups,
  loadGroups,
  GROUPS_UPDATED_EVENT,
} from "../../services/crmClientGroupsService";
import { COUNTRIES_FOR_SELECT, getCountryLabelFr } from "../../utils/countryIso";
import {
  DIAL_CODE_OPTIONS,
  DIAL_CODES_DESC,
  getDialCodeForCountry,
} from "../../utils/phoneDialCodes";

const TABS = [
  { id: "billing", label: "Adresse de facturation" },
  { id: "shipping", label: "Adresse de livraison" },
  { id: "other", label: "Autres paramètres" },
];

const DEVISE_OPTIONS = [
  { value: "XOF", label: "Franc CFA (XOF)" },
  { value: "EUR", label: "Euro (EUR)" },
  { value: "USD", label: "Dollar US (USD)" },
  { value: "XAF", label: "Franc CFA (XAF)" },
  { value: "GNF", label: "Franc guinéen (GNF)" },
  { value: "MAD", label: "Dirham (MAD)" },
  { value: "GBP", label: "Livre sterling (GBP)" },
];

function normalizeDevise(value) {
  const raw = String(value || "").trim();
  if (!raw) return "XOF";
  const upper = raw.toUpperCase();
  if (upper === "DOLLARS" || upper === "DOLLAR") return "USD";
  if (upper === "EUROS" || upper === "EURO") return "EUR";
  if (DEVISE_OPTIONS.some((d) => d.value === upper)) return upper;
  return raw;
}

const emptyBilling = () => ({
  nom: "",
  entreprise: "",
  phoneCountry: "+229",
  phone: "",
  email: "",
  address: "",
  ville: "",
  region: "",
  countryIso: "",
});

const emptyShipping = () => ({
  nom: "",
  phoneCountry: "+229",
  phone: "",
  email: "",
  address: "",
  ville: "",
  region: "",
  countryIso: "",
  boiteLettre: "",
});

const CC_OPTIONS = DIAL_CODE_OPTIONS;

function billingToShippingCore(b) {
  return {
    nom: b.nom,
    phoneCountry: b.phoneCountry,
    phone: b.phone,
    email: b.email,
    address: b.address,
    ville: b.ville,
    region: b.region,
    countryIso: b.countryIso,
  };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Indicatif + numéro ; vide si aucun numéro n'est saisi (l'indicatif seul n'est pas un téléphone). */
function joinPhone(phoneCountry, phone) {
  const number = String(phone || "").trim();
  if (!number) return "";
  return [phoneCountry, number].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
}

function parseTelephone(telephone) {
  const t = (telephone || "").replace(/\s+/g, " ").trim();
  for (const code of DIAL_CODES_DESC) {
    if (t.startsWith(code)) {
      return { phoneCountry: code, phone: t.slice(code.length).trim() };
    }
  }
  const m = t.match(/^(\+\d{1,4})\s*(.*)$/);
  if (m) return { phoneCountry: m[1], phone: (m[2] || "").trim() };
  return { phoneCountry: "+229", phone: t };
}

function splitNomEntreprise(nom) {
  const s = (nom || "").trim();
  if (!s) return { nom: "", entreprise: "" };
  const em = s.split(/\s*—\s*/);
  if (em.length >= 2) {
    return { nom: em[0].trim(), entreprise: em.slice(1).join(" ").trim() };
  }
  const hy = s.split(/\s+-\s+/);
  if (hy.length >= 2) {
    return { nom: hy[0].trim(), entreprise: hy.slice(1).join(" - ").trim() };
  }
  return { nom: s, entreprise: "" };
}

function shippingMatchesBillingCore(b, s) {
  const core = billingToShippingCore(b);
  return (
    core.nom === s.nom &&
    core.phoneCountry === s.phoneCountry &&
    core.phone === s.phone &&
    core.email === s.email &&
    core.address === s.address &&
    core.ville === s.ville &&
    core.region === s.region &&
    core.countryIso === s.countryIso
  );
}

function buildFormStateFromClient(client) {
  const ex = client.crmExtended;
  const bill = ex?.billing;
  const ship = ex?.shipping;
  const oth = ex?.other;

  let billing = emptyBilling();
  if (bill) {
    billing = {
      nom: bill.contactName || "",
      entreprise: bill.entreprise || "",
      ...parseTelephone(client.telephone || ""),
      email: (client.email || "").trim(),
      address: bill.address || "",
      ville: bill.city || "",
      region: bill.region || "",
      countryIso: String(bill.countryIso2 || "").trim().toUpperCase(),
    };
  } else {
    const { nom, entreprise } = splitNomEntreprise(client.nom);
    billing = {
      nom,
      entreprise,
      ...parseTelephone(client.telephone || ""),
      email: (client.email || "").trim(),
      address: "",
      ville: "",
      region: "",
      countryIso: "",
    };
  }

  let shipping = emptyShipping();
  if (ship) {
    const shipTel = (ship.phone || client.telephone || "").trim();
    shipping = {
      nom: ship.contactName || billing.nom,
      ...parseTelephone(shipTel),
      email: (ship.email || billing.email || "").trim(),
      address: ship.address || "",
      ville: ship.city || "",
      region: ship.region || "",
      countryIso: String(ship.countryIso2 || "").trim().toUpperCase(),
      boiteLettre: (ship.mailbox || bill?.mailbox || "").trim(),
    };
  } else {
    shipping = {
      ...emptyShipping(),
      nom: billing.nom,
      phoneCountry: billing.phoneCountry,
      phone: billing.phone,
      email: billing.email,
    };
  }

  const other = {
    rabais: oth?.rabais ?? "",
    devise: normalizeDevise(oth?.devise),
    nif: (oth?.nif || bill?.taxId || "").trim(),
    groupeClient: oth?.groupeClient || "",
  };

  const sameAsBilling = shippingMatchesBillingCore(billing, shipping);
  return { billing, shipping, other, sameAsBilling };
}

export default function NouveauClient() {
  const navigate = useNavigate();
  const { clientId: editClientId } = useParams();
  const isEdit = Boolean(editClientId);
  const [tab, setTab] = useState(0);
  const [billing, setBilling] = useState(emptyBilling);
  const [shipping, setShipping] = useState(emptyShipping);
  const [sameAsBilling, setSameAsBilling] = useState(false);
  const [other, setOther] = useState({
    rabais: "",
    devise: "XOF",
    nif: "",
    groupeClient: "",
  });
  const [editBase, setEditBase] = useState(null);
  const [editLoadError, setEditLoadError] = useState(false);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [groupOptions, setGroupOptions] = useState([]);

  useEffect(() => {
    const reloadGroups = () => {
      loadGroups()
        .then(() => setGroupOptions(getActiveGroups()))
        .catch(() => setGroupOptions([]));
    };
    reloadGroups();
    window.addEventListener(GROUPS_UPDATED_EVENT, reloadGroups);
    return () => window.removeEventListener(GROUPS_UPDATED_EVENT, reloadGroups);
  }, []);

  // Si le groupe du client est inactif, le garder visible dans le select
  const groupeSelectOptions = (() => {
    const active = groupOptions;
    const current = other.groupeClient;
    if (!current) return active;
    if (active.some((g) => g.slug === current)) return active;
    const all = getGroups();
    const found = all.find((g) => g.slug === current);
    return found ? [...active, found] : active;
  })();

  useEffect(() => {
    if (!sameAsBilling) return;
    setShipping((prev) => ({
      ...billingToShippingCore(billing),
      boiteLettre: prev.boiteLettre,
    }));
  }, [sameAsBilling, billing]);

  useEffect(() => {
    if (!isEdit) {
      setEditBase(null);
      setEditLoadError(false);
      return;
    }
    let cancelled = false;
    setEditLoadError(false);
    getClientById(editClientId)
      .then((c) => {
        if (cancelled) return;
        const next = buildFormStateFromClient(c);
        setBilling(next.billing);
        setShipping(next.shipping);
        setOther(next.other);
        setSameAsBilling(next.sameAsBilling);
        setEditBase(c);
        setTab(0);
      })
      .catch(() => {
        if (!cancelled) setEditLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isEdit, editClientId]);

  const isFirst = tab === 0;
  const isLast = tab === TABS.length - 1;

  const setShip = (patch) => {
    if (sameAsBilling) return;
    setShipping((s) => ({ ...s, ...patch }));
  };

  const handleSaveClient = async () => {
    if (saving) return;
    const contactName = (billing.nom || "").trim();
    const email = (billing.email || "").trim();
    const phone = (billing.phone || "").trim();
    const address = (billing.address || "").trim();
    const shipEmail = (shipping.email || "").trim();

    if (!contactName) {
      setFormError("Le nom du contact est requis.");
      setTab(0);
      return;
    }
    if (!email && !phone) {
      setFormError("Indiquez au moins un e-mail ou un numéro de téléphone.");
      setTab(0);
      return;
    }
    if (email && !EMAIL_RE.test(email)) {
      setFormError(`Adresse e-mail invalide : ${email}`);
      setTab(0);
      return;
    }
    if (phone && phone.replace(/\D/g, "").length < 6) {
      setFormError("Le numéro de téléphone semble incomplet.");
      setTab(0);
      return;
    }
    if (!address) {
      setFormError("L'adresse de facturation est requise pour les factures.");
      setTab(0);
      return;
    }
    if (shipEmail && !EMAIL_RE.test(shipEmail)) {
      setFormError(`Adresse e-mail de livraison invalide : ${shipEmail}`);
      setTab(1);
      return;
    }
    setFormError("");

    const nom = contactName;
    const paysFacturation =
      getCountryLabelFr(billing.countryIso) || (billing.countryIso ? billing.countryIso : "");
    const adresse = [billing.address, billing.ville, billing.region, paysFacturation]
      .filter(Boolean)
      .join(", ");
    const telephone = joinPhone(billing.phoneCountry, billing.phone);
    const shipPhone = joinPhone(shipping.phoneCountry, shipping.phone);

    const defaultStats = { wallet: "—", expenses: "—", totalDue: "—", discount: "—" };
    const baseEx =
      isEdit && editBase?.crmExtended && typeof editBase.crmExtended === "object"
        ? editBase.crmExtended
        : {};

    const crmExtended = {
      ...baseEx,
      stats: baseEx.stats || defaultStats,
      billing: {
        contactName: billing.nom,
        entreprise: billing.entreprise,
        address: billing.address,
        region: billing.region,
        mailbox: (shipping.boiteLettre || "").trim() || String(baseEx.billing?.mailbox || "").trim(),
        taxId: other.nif,
        city: billing.ville,
        countryIso2: (billing.countryIso || "").trim().toUpperCase(),
        country: paysFacturation,
      },
      shipping: {
        contactName: shipping.nom,
        entreprise: billing.entreprise,
        address: shipping.address,
        region: shipping.region,
        mailbox: (shipping.boiteLettre || "").trim(),
        taxId: other.nif,
        city: shipping.ville,
        countryIso2: (shipping.countryIso || "").trim().toUpperCase(),
        country:
          getCountryLabelFr(shipping.countryIso) ||
          (shipping.countryIso ? shipping.countryIso : ""),
        phone: shipPhone,
        email: shipping.email,
      },
      other: {
        rabais: other.rabais,
        devise: normalizeDevise(other.devise),
        nif: other.nif,
        groupeClient: other.groupeClient,
      },
      documents: Array.isArray(baseEx.documents) ? baseEx.documents : [],
    };

    setSaving(true);
    try {
      if (isEdit) {
        if (!editBase) return;
        const payload = {
          nom,
          adresse,
          telephone,
          email,
          entrepotId: String(editBase.entrepotId || "").trim(),
          crmExtended,
        };
        if (editBase.avatarUrl) payload.avatarUrl = editBase.avatarUrl;
        await updateClient(editBase.id, payload);
        navigate(`/admin/crm/clients/${editBase.id}`);
        return;
      }

      await createClient({
        nom,
        adresse,
        telephone,
        email,
        entrepotId: "",
        crmExtended: {
          ...crmExtended,
          stats: defaultStats,
          documents: [],
        },
      });
      navigate("/admin/crm/clients", { state: { clientCreated: true } });
    } catch (e) {
      setFormError(e?.message || "Impossible d'enregistrer le client.");
    } finally {
      setSaving(false);
    }
  };

  if (isEdit && editLoadError) {
    return (
      <div className="crm-nouveau-client-page crm-page-body">
        <BreadcrumbTrail
          items={[
            { label: "CRM", to: "/admin/crm/clients" },
            { label: "Liste des clients", to: "/admin/crm/clients" },
            { label: "Modifier", current: true },
          ]}
        />
        <p className="crm-detail-notfound">Client introuvable.</p>
        <button type="button" className="crm-btn-ghost" onClick={() => navigate("/admin/crm/clients")}>
          Retour à la liste
        </button>
      </div>
    );
  }

  if (isEdit && !editBase) {
    return (
      <div className="crm-nouveau-client-page crm-page-body crm-detail-loading">
        Chargement…
      </div>
    );
  }

  return (
    <div className="crm-nouveau-client-page crm-page-body">
      <BreadcrumbTrail
        items={
          isEdit
            ? [
                { label: "CRM", to: "/admin/crm/clients" },
                { label: "Liste des clients", to: "/admin/crm/clients" },
                { label: "Modifier le client", current: true },
              ]
            : [
                { label: "CRM", to: "/admin/crm/clients" },
                { label: "Nouveau client", current: true },
              ]
        }
      />
      <h3 className="crm-page-title">{isEdit ? "Modifier le client" : "Nouveau client"}</h3>

      <div className="crm-form-card">
        <div className="crm-tabs" role="tablist" aria-label="Étapes fiche client">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === i}
              className={`crm-tab${tab === i ? " crm-tab--active" : ""}`}
              onClick={() => setTab(i)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 0 && (
          <div className="crm-form-grid" role="tabpanel" aria-labelledby="tab-billing">
            <div className="crm-field">
              <label htmlFor="crm-bill-nom">Nom</label>
              <input
                id="crm-bill-nom"
                placeholder="Nom"
                value={billing.nom}
                onChange={(e) => setBilling((s) => ({ ...s, nom: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-bill-entreprise">Entreprise</label>
              <input
                id="crm-bill-entreprise"
                placeholder="Entreprise"
                value={billing.entreprise}
                onChange={(e) => setBilling((s) => ({ ...s, entreprise: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-bill-phone">Numéro de téléphone</label>
              <div className="crm-phone-row">
                <select
                  id="crm-bill-phone-cc"
                  aria-label="Indicatif pays"
                  className="crm-select"
                  value={billing.phoneCountry}
                  onChange={(e) => setBilling((s) => ({ ...s, phoneCountry: e.target.value }))}
                >
                  {CC_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <input
                  id="crm-bill-phone"
                  placeholder="Numéro de téléphone"
                  value={billing.phone}
                  onChange={(e) => setBilling((s) => ({ ...s, phone: e.target.value }))}
                />
              </div>
            </div>
            <div className="crm-field">
              <label htmlFor="crm-bill-email">Adresse mail</label>
              <input
                id="crm-bill-email"
                type="email"
                placeholder="Email"
                value={billing.email}
                onChange={(e) => setBilling((s) => ({ ...s, email: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-bill-address">Adresse</label>
              <input
                id="crm-bill-address"
                placeholder="Adresse"
                value={billing.address}
                onChange={(e) => setBilling((s) => ({ ...s, address: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-bill-ville">Ville</label>
              <input
                id="crm-bill-ville"
                placeholder="Ville"
                value={billing.ville}
                onChange={(e) => setBilling((s) => ({ ...s, ville: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-bill-region">Région</label>
              <input
                id="crm-bill-region"
                placeholder="Région"
                value={billing.region}
                onChange={(e) => setBilling((s) => ({ ...s, region: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-bill-pays">Pays de résidence</label>
              <select
                id="crm-bill-pays"
                className="crm-select"
                value={billing.countryIso}
                onChange={(e) => {
                  const nextIso = e.target.value;
                  const dial = getDialCodeForCountry(nextIso);
                  setBilling((s) => ({
                    ...s,
                    countryIso: nextIso,
                    ...(dial ? { phoneCountry: dial } : {}),
                  }));
                }}
              >
                <option value="">Sélectionner un pays</option>
                {COUNTRIES_FOR_SELECT.map((c) => (
                  <option key={c.iso2} value={c.iso2}>
                    {c.nameFr}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {tab === 1 && (
          <div role="tabpanel" aria-labelledby="tab-shipping">
            <div className="crm-shipping-header">
              <label className="crm-checkbox-label">
                <input
                  type="checkbox"
                  checked={sameAsBilling}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setSameAsBilling(on);
                    if (on) {
                      setShipping((prev) => ({
                        ...billingToShippingCore(billing),
                        boiteLettre: prev.boiteLettre,
                      }));
                    }
                  }}
                />
                <span>Identique à la facturation</span>
              </label>
              <p className="crm-help-text">
                Veuillez laisser le champ Adresse de livraison vide si vous ne souhaitez pas qu&apos;elle figure sur la
                facture.
              </p>
            </div>

            <div className={`crm-form-grid${sameAsBilling ? " crm-form-grid--muted" : ""}`}>
              <div className="crm-field">
                <label htmlFor="crm-ship-nom">Nom</label>
                <input
                  id="crm-ship-nom"
                  placeholder="Nom"
                  value={shipping.nom}
                  disabled={sameAsBilling}
                  onChange={(e) => setShip({ nom: e.target.value })}
                />
              </div>
              <div className="crm-field">
                <label htmlFor="crm-ship-phone">Numéro de téléphone</label>
                <div className="crm-phone-row">
                  <select
                    id="crm-ship-phone-cc"
                    aria-label="Indicatif pays"
                    className="crm-select"
                    value={shipping.phoneCountry}
                    disabled={sameAsBilling}
                    onChange={(e) => setShip({ phoneCountry: e.target.value })}
                  >
                    {CC_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                  <input
                    id="crm-ship-phone"
                    placeholder="Numéro de téléphone"
                    value={shipping.phone}
                    disabled={sameAsBilling}
                    onChange={(e) => setShip({ phone: e.target.value })}
                  />
                </div>
              </div>
              <div className="crm-field">
                <label htmlFor="crm-ship-email">Adresse mail</label>
                <input
                  id="crm-ship-email"
                  type="email"
                  placeholder="Adresse mail"
                  value={shipping.email}
                  disabled={sameAsBilling}
                  onChange={(e) => setShip({ email: e.target.value })}
                />
              </div>
              <div className="crm-field">
                <label htmlFor="crm-ship-address">Adresse</label>
                <input
                  id="crm-ship-address"
                  placeholder="Adresse"
                  value={shipping.address}
                  disabled={sameAsBilling}
                  onChange={(e) => setShip({ address: e.target.value })}
                />
              </div>
              <div className="crm-field">
                <label htmlFor="crm-ship-ville">Ville</label>
                <input
                  id="crm-ship-ville"
                  placeholder="Ville"
                  value={shipping.ville}
                  disabled={sameAsBilling}
                  onChange={(e) => setShip({ ville: e.target.value })}
                />
              </div>
              <div className="crm-field">
                <label htmlFor="crm-ship-region">Région</label>
                <input
                  id="crm-ship-region"
                  placeholder="Région"
                  value={shipping.region}
                  disabled={sameAsBilling}
                  onChange={(e) => setShip({ region: e.target.value })}
                />
              </div>
              <div className="crm-field">
                <label htmlFor="crm-ship-pays">Pays de résidence</label>
                <select
                  id="crm-ship-pays"
                  className="crm-select"
                  value={shipping.countryIso}
                  disabled={sameAsBilling}
                  onChange={(e) => {
                    const nextIso = e.target.value;
                    const dial = getDialCodeForCountry(nextIso);
                    setShip({
                      countryIso: nextIso,
                      ...(dial ? { phoneCountry: dial } : {}),
                    });
                  }}
                >
                  <option value="">Sélectionner un pays</option>
                  {COUNTRIES_FOR_SELECT.map((c) => (
                    <option key={c.iso2} value={c.iso2}>
                      {c.nameFr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="crm-field">
                <label htmlFor="crm-ship-boite">Boîte postale</label>
                <input
                  id="crm-ship-boite"
                  placeholder="Boîte postale"
                  value={shipping.boiteLettre}
                  onChange={(e) => setShipping((s) => ({ ...s, boiteLettre: e.target.value }))}
                />
              </div>
            </div>
          </div>
        )}

        {tab === 2 && (
          <div className="crm-form-grid" role="tabpanel" aria-labelledby="tab-other">
            <div className="crm-field">
              <label htmlFor="crm-other-rabais">Rabais</label>
              <input
                id="crm-other-rabais"
                placeholder="Remise personnalisée"
                value={other.rabais}
                onChange={(e) => setOther((s) => ({ ...s, rabais: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-other-devise">Devise</label>
              <select
                id="crm-other-devise"
                className="crm-select"
                value={normalizeDevise(other.devise)}
                onChange={(e) => setOther((s) => ({ ...s, devise: e.target.value }))}
              >
                {DEVISE_OPTIONS.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="crm-field">
              <label htmlFor="crm-other-nif">Numéro d&apos;identification fiscale</label>
              <input
                id="crm-other-nif"
                placeholder="Numéro d&apos;identification fiscale"
                value={other.nif}
                onChange={(e) => setOther((s) => ({ ...s, nif: e.target.value }))}
              />
            </div>
            <div className="crm-field">
              <label htmlFor="crm-other-groupe">Groupe de clients</label>
              <select
                id="crm-other-groupe"
                className="crm-select"
                value={other.groupeClient}
                onChange={(e) => setOther((s) => ({ ...s, groupeClient: e.target.value }))}
              >
                <option value="">Aucun groupe</option>
                {groupeSelectOptions.map((g) => (
                  <option key={g.slug} value={g.slug}>
                    {g.name}
                    {g.status === "Inactif" ? " (inactif)" : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {formError ? (
          <p className="admin-feedback" style={{ color: "#ed3c14", marginTop: 12 }}>
            {formError}
          </p>
        ) : null}

        <div className="crm-form-footer">
          <button
            type="button"
            className="crm-btn-ghost"
            disabled={isFirst}
            onClick={() => setTab((t) => Math.max(0, t - 1))}
          >
            Précédent
          </button>
          <button
            type="button"
            className="crm-btn-next"
            disabled={saving}
            aria-busy={saving}
            onClick={() => {
              if (isLast) {
                void handleSaveClient();
                return;
              }
              setTab((t) => Math.min(TABS.length - 1, t + 1));
            }}
          >
            {isLast
              ? saving
                ? "Enregistrement…"
                : isEdit
                  ? "Enregistrer les modifications"
                  : "Ajouter le client"
              : "Suivant"}
          </button>
        </div>
      </div>
    </div>
  );
}
