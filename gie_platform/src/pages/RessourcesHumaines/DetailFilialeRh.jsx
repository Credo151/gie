import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Building2, MapPin, Phone, Save, UserRound } from "lucide-react";
import { RH_BASE } from "../../constants/routes";
import authService from "../../services/authService";
import { canShowGroupView } from "../../constants/companyTypes";
import { COUNTRY_CURRENCY_OPTIONS } from "../../constants/countriesCurrencies";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ListPageHeader from "../../components/ui/ListPageHeader";
import StatusPill from "../../components/ui/StatusPill";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SuccessFeedbackModal from "../../components/ui/SuccessFeedbackModal";
import CongeValidationModal from "../../components/features/ressources-humaines/CongeValidationModal";
import SubsidiaryModulesPanel from "../../components/features/ressources-humaines/SubsidiaryModulesPanel";
import SubsidiaryQuitusLinkPanel from "../../components/features/ressources-humaines/SubsidiaryQuitusLinkPanel";
import {
  getGroupOverview,
  getSubsidiaryDetail,
  updateSubsidiaryProfile,
  updateSubsidiaryStatus,
} from "../../services/groupService";
import { getEmployes } from "../../services/employesService";
import { getConges, updateCongeStatut } from "../../services/congesService";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
  setSubsidiaryContext,
} from "../../services/subsidiaryContext";
import { buildEmployesListTableColumns } from "./employesListTableColumns";
import { buildCongesListTableColumns } from "./congesListTableColumns";
import "../../styles/ressources-humaines.css";
import "../../styles/rh-group.css";

const ONGLETS = [
  { id: "employes", label: "Employés" },
  { id: "conges", label: "Congés" },
];

function formFromFiliale(filiale) {
  return {
    name: filiale?.name || "",
    country: filiale?.country || "",
    city: filiale?.city || "",
    address: filiale?.address || "",
    phone: filiale?.phone || "",
    email: filiale?.email || "",
  };
}

export default function DetailFilialeRh() {
  const { companyId } = useParams();
  const navigate = useNavigate();
  const [holdingName, setHoldingName] = useState(
    () => authService.getUser()?.companyName || "Siège",
  );
  const [holdingWithQuitus, setHoldingWithQuitus] = useState(
    () => Boolean(authService.getUser()?.withQuitus),
  );
  const [holdingModules, setHoldingModules] = useState([]);
  const [filiale, setFiliale] = useState(null);
  const [form, setForm] = useState(formFromFiliale(null));
  const [loading, setLoading] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);
  const [error, setError] = useState("");
  const [infoError, setInfoError] = useState("");
  const [onglet, setOnglet] = useState("employes");
  const [employes, setEmployes] = useState([]);
  const [conges, setConges] = useState([]);
  const [listesLoading, setListesLoading] = useState(false);
  const [listesError, setListesError] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [validationTarget, setValidationTarget] = useState(null);

  const reloadFiliale = useCallback(() => {
    setLoading(true);
    setError("");
    const user = authService.getUser();
    if (!canShowGroupView(user)) {
      navigate(`${RH_BASE}/tableau-de-bord`, { replace: true });
      return;
    }
    Promise.all([getSubsidiaryDetail(companyId), getGroupOverview().catch(() => null)])
      .then(([found, overview]) => {
        setFiliale(found);
        setForm(formFromFiliale(found));
        if (overview?.holding) {
          setHoldingName(overview.holding.name || user?.companyName || "Siège");
          setHoldingWithQuitus(Boolean(overview.holding.withQuitus));
          setHoldingModules(overview.holding.modules || []);
        } else {
          setHoldingName(user?.companyName || "Siège");
          setHoldingWithQuitus(Boolean(user?.withQuitus));
        }
      })
      .catch((err) => {
        setFiliale(null);
        setError(err.message || "Impossible de charger la filiale");
      })
      .finally(() => setLoading(false));
  }, [companyId, navigate]);

  const reloadListes = useCallback(() => {
    if (!companyId) return;
    setListesLoading(true);
    setListesError("");
    Promise.all([getEmployes({ companyId }), getConges({ companyId })])
      .then(([emps, cgs]) => {
        setEmployes(Array.isArray(emps) ? emps : []);
        setConges(Array.isArray(cgs) ? cgs : []);
      })
      .catch((err) => {
        setEmployes([]);
        setConges([]);
        setListesError(
          err.message || "Impossible de charger les listes de la filiale",
        );
      })
      .finally(() => setListesLoading(false));
  }, [companyId]);

  useEffect(() => {
    reloadFiliale();
  }, [reloadFiliale]);

  useEffect(() => {
    if (filiale) reloadListes();
  }, [filiale, reloadListes]);

  const isActive = filiale?.status === "active";

  const dirty = useMemo(() => {
    if (!filiale) return false;
    const initial = formFromFiliale(filiale);
    return Object.keys(initial).some(
      (key) => String(form[key] || "") !== String(initial[key] || ""),
    );
  }, [filiale, form]);

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setInfoError("");
  };

  const naviguerDansFiliale = useCallback(
    (path) => {
      if (!filiale) return;
      setSubsidiaryContext(filiale.id, filiale.name, {
        country: filiale.country || "",
        quitusSocieteId: filiale.quitusSocieteId || "",
      });
      navigate(path);
    },
    [filiale, navigate],
  );

  const saveInfos = async (e) => {
    e.preventDefault();
    if (!filiale || savingInfo) return;
    if (!form.name.trim()) {
      setInfoError("Le nom de la filiale est requis.");
      return;
    }
    setSavingInfo(true);
    setInfoError("");
    try {
      const updated = await updateSubsidiaryProfile(filiale.id, {
        name: form.name.trim(),
        country: form.country.trim(),
        city: form.city.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
      });
      setFiliale(updated);
      setForm(formFromFiliale(updated));
      setSuccessMessage("Informations de la filiale enregistrées.");
      setSuccessOpen(true);
    } catch (err) {
      setInfoError(err.message || "Impossible d’enregistrer les informations.");
    } finally {
      setSavingInfo(false);
    }
  };

  const applyStatusChange = async () => {
    if (!filiale || statusUpdating) return;
    const nextStatus = isActive ? "suspended" : "active";
    setStatusUpdating(true);
    try {
      const updated = await updateSubsidiaryStatus(filiale.id, nextStatus);
      const ctx = getSubsidiaryContext();
      if (ctx?.companyId === filiale.id && nextStatus === "suspended") {
        clearSubsidiaryContext();
      }
      setFiliale((current) => ({ ...current, ...updated, status: nextStatus }));
      setStatusModalOpen(false);
      setSuccessMessage(
        nextStatus === "suspended"
          ? `${filiale.name} a été suspendue.`
          : `${filiale.name} a été réactivée.`,
      );
      setSuccessOpen(true);
      reloadFiliale();
      reloadListes();
    } catch (err) {
      window.alert(err.message || "Impossible de modifier le statut");
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleValidation = async (payload) => {
    if (!validationTarget || !filiale) return;
    try {
      setSubsidiaryContext(filiale.id, filiale.name, {
        country: filiale.country || "",
        quitusSocieteId: filiale.quitusSocieteId || "",
      });
      const updated = await updateCongeStatut(validationTarget.id, payload);
      if (!updated) {
        window.alert("Impossible de mettre à jour cette demande.");
        return;
      }
      setConges((prev) =>
        prev.map((c) => (c.id === validationTarget.id ? updated : c)),
      );
      setSuccessMessage(
        payload.statut === "Validé"
          ? "Demande validée avec succès"
          : "Demande refusée",
      );
      setSuccessOpen(true);
      setValidationTarget(null);
    } catch (err) {
      window.alert(err.message || "Impossible de traiter la demande.");
    }
  };

  const employesColumns = useMemo(
    () =>
      buildEmployesListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate: (path) => naviguerDansFiliale(path),
        onDeleteRow: undefined,
        onToggleStatus: undefined,
      }),
    [menuOpenId, naviguerDansFiliale],
  );

  const congesColumns = useMemo(
    () =>
      buildCongesListTableColumns({
        menuOpenId,
        setMenuOpenId,
        navigate: (path) => naviguerDansFiliale(path),
        onValidate: (row) => setValidationTarget(row),
      }),
    [menuOpenId, naviguerDansFiliale],
  );

  if (loading) {
    return (
      <div className="rh-group-page">
        <p className="rh-group-loading">Chargement de la filiale…</p>
      </div>
    );
  }

  if (error || !filiale) {
    return (
      <div className="rh-group-page">
        <p className="rh-group-error">{error || "Filiale introuvable"}</p>
        <div className="rh-group-detail__actions-row">
          <button type="button" className="btn-outline" onClick={reloadFiliale}>
            Réessayer
          </button>
          <Link to={`${RH_BASE}/vue-groupe`} className="btn-outline">
            Retour à la vue groupe
          </Link>
        </div>
      </div>
    );
  }

  const statusLabel = isActive ? "Active" : "Suspendue";
  const statusModalMessage = isActive
    ? `Suspendre ${filiale.name} ? Les utilisateurs de cette filiale ne pourront plus se connecter et les données RH ne seront plus accessibles via le contexte filiale.`
    : `Réactiver ${filiale.name} ? L'accès sera rétabli pour les utilisateurs de la filiale.`;

  const congesEnAttente = conges.filter((c) => c.statut === "En attente").length;
  const offreLabel =
    holdingWithQuitus || filiale.withQuitus ? "GIE + Quitus" : "GIE uniquement";

  return (
    <div className="rh-group-page">
      <ConfirmDangerModal
        open={statusModalOpen}
        onCancel={() => {
          if (statusUpdating) return;
          setStatusModalOpen(false);
        }}
        onConfirm={applyStatusChange}
        ariaLabel={isActive ? "Suspendre la filiale" : "Réactiver la filiale"}
        subjectType="filiale"
        confirmLabel={isActive ? "Suspendre" : "Réactiver"}
        message={statusModalMessage}
      />
      <SuccessFeedbackModal
        open={successOpen}
        onClose={() => setSuccessOpen(false)}
        ariaLabel="Opération réussie"
        title={successMessage || "Opération réussie"}
      />
      <CongeValidationModal
        open={Boolean(validationTarget)}
        conge={validationTarget}
        onClose={() => setValidationTarget(null)}
        onConfirm={handleValidation}
      />

      <ListPageHeader
        breadcrumb={
          <BreadcrumbTrail
            items={[
              {
                label: "Ressources Humaines",
                to: `${RH_BASE}/tableau-de-bord`,
              },
              { label: "Vue groupe", to: `${RH_BASE}/vue-groupe` },
              { label: "Voir détails", current: true },
            ]}
          />
        }
        title={filiale.name}
        actions={
          <div className="rh-group-detail__header-actions">
            <StatusPill
              status={statusLabel}
              tone={isActive ? "active" : "inactive"}
            />
            <button
              type="button"
              className={
                isActive ? "btn-outline btn-outline--danger" : "btn-primary"
              }
              onClick={() => setStatusModalOpen(true)}
            >
              {isActive ? "Suspendre" : "Réactiver"}
            </button>
            <Link to={`${RH_BASE}/vue-groupe`} className="btn-outline">
              Retour
            </Link>
          </div>
        }
      />

      <header className="rh-group-detail-hero">
        <div className="rh-group-detail-hero__main">
          <span className="rh-group-detail-hero__avatar" aria-hidden>
            {String(filiale.name || "?").charAt(0).toUpperCase()}
          </span>
          <div className="rh-group-detail-hero__body">
            <div className="rh-group-detail-hero__title-row">
              <p className="rh-group-detail-hero__eyebrow">Voir détails</p>
              {filiale.slug ? (
                <code className="rh-group-detail-hero__slug">{filiale.slug}</code>
              ) : null}
            </div>
            <ul className="rh-group-detail-hero__chips">
              <li>Filiale de {holdingName}</li>
              {filiale.country ? <li>{filiale.country}</li> : null}
              <li>{offreLabel}</li>
            </ul>
          </div>
        </div>
        <dl className="rh-group-detail-hero__stats">
          <div>
            <dt>Employés</dt>
            <dd>{employes.length}</dd>
          </div>
          <div>
            <dt>Congés en attente</dt>
            <dd>{congesEnAttente}</dd>
          </div>
          <div>
            <dt>Comptes</dt>
            <dd>{filiale.usersCount ?? 0}</dd>
          </div>
        </dl>
      </header>

      <form
        className="rh-group-detail-card rh-group-detail-card--form"
        onSubmit={saveInfos}
        aria-labelledby="filiale-infos"
      >
        <div className="rh-group-detail-card__head">
          <div>
            <h2 id="filiale-infos" className="rh-group-detail-card__title">
              Informations
            </h2>
            <p className="rh-group-detail-card__hint">
              Modifiez l’identité et les coordonnées de cette filiale.
            </p>
          </div>
          <button
            type="submit"
            className="btn-primary rh-group-detail__save"
            disabled={savingInfo || !dirty}
          >
            <Save size={15} aria-hidden />
            {savingInfo ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>

        {infoError ? <p className="rh-group-error">{infoError}</p> : null}

        <div className="rh-group-form__grid rh-group-detail-form-grid">
          <label className="rh-group-form__field">
            <span>
              <Building2 size={14} aria-hidden /> Nom de la filiale
            </span>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setField("name", e.target.value)}
              required
              disabled={!isActive && false}
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <MapPin size={14} aria-hidden /> Pays
            </span>
            <select
              value={form.country}
              onChange={(e) => setField("country", e.target.value)}
            >
              <option value="">— Choisir —</option>
              {form.country &&
              !COUNTRY_CURRENCY_OPTIONS.some((o) => o.pays === form.country) ? (
                <option value={form.country}>{form.country}</option>
              ) : null}
              {COUNTRY_CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.pays} value={opt.pays}>
                  {opt.pays}
                </option>
              ))}
            </select>
          </label>
          <label className="rh-group-form__field">
            <span>
              <MapPin size={14} aria-hidden /> Ville
            </span>
            <input
              type="text"
              value={form.city}
              onChange={(e) => setField("city", e.target.value)}
              placeholder="Abidjan, Cotonou…"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <Phone size={14} aria-hidden /> Téléphone
            </span>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setField("phone", e.target.value)}
              placeholder="+229 …"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <MapPin size={14} aria-hidden /> Adresse
            </span>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setField("address", e.target.value)}
              placeholder="Adresse postale"
            />
          </label>
          <label className="rh-group-form__field">
            <span>
              <UserRound size={14} aria-hidden /> E-mail
            </span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setField("email", e.target.value)}
              placeholder="contact@filiale.com"
            />
          </label>
        </div>

        <dl className="rh-group-detail-meta-row">
          <div>
            <dt>Identifiant</dt>
            <dd>{filiale.slug || "—"}</dd>
          </div>
          <div>
            <dt>Statut</dt>
            <dd>
              <StatusPill
                status={statusLabel}
                tone={isActive ? "active" : "inactive"}
              />
            </dd>
          </div>
          <div>
            <dt>Comptes</dt>
            <dd>{filiale.usersCount ?? 0}</dd>
          </div>
        </dl>
      </form>

      <div className="rh-group-detail-split">
        <SubsidiaryModulesPanel
          filiale={filiale}
          holdingModules={holdingModules}
          holdingWithQuitus={holdingWithQuitus}
          onSaved={(updated) => {
            if (updated) {
              setFiliale((current) => ({ ...current, ...updated }));
            }
            reloadFiliale();
          }}
        />

        <SubsidiaryQuitusLinkPanel
          filiale={filiale}
          holdingWithQuitus={holdingWithQuitus}
          onSaved={(nextLien) => {
            setFiliale((current) =>
              current
                ? {
                    ...current,
                    quitusSocieteId: nextLien?.societeId || "",
                  }
                : current,
            );
            reloadFiliale();
          }}
        />
      </div>

      <section className="rh-group-detail-card" aria-label="Listes de la filiale">
        <div
          role="tablist"
          aria-label="Listes RH de la filiale"
          className="rh-group-detail__tabs"
        >
          {ONGLETS.map((item) => {
            const actif = onglet === item.id;
            const count =
              item.id === "employes" ? employes.length : conges.length;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={actif}
                className={`rh-group-detail__tab${actif ? " is-active" : ""}`}
                style={
                  actif
                    ? {
                        backgroundColor: "#557C91",
                        color: "#fff",
                        borderColor: "#557C91",
                      }
                    : undefined
                }
                onClick={() => {
                  setOnglet(item.id);
                  setMenuOpenId(null);
                }}
              >
                {item.label}
                <span className="rh-group-detail__tab-count">{count}</span>
              </button>
            );
          })}
        </div>

        {!isActive ? (
          <p className="rh-group-detail__hint">
            Filiale suspendue — les listes restent en lecture. Réactivez-la pour
            piloter les données.
          </p>
        ) : null}

        {listesError ? <p className="rh-group-error">{listesError}</p> : null}

        {listesLoading ? (
          <p className="rh-group-loading">Chargement des listes…</p>
        ) : onglet === "employes" ? (
          <ZebraDataTable
            columns={employesColumns}
            rows={employes}
            getRowKey={(row) => row.id}
            emptyMessage="Aucun employé pour cette filiale"
            onRowClick={(row) =>
              naviguerDansFiliale(`${RH_BASE}/employes/${row.id}`)
            }
          />
        ) : (
          <ZebraDataTable
            columns={congesColumns}
            rows={conges}
            getRowKey={(row) => row.id}
            emptyMessage="Aucune demande de congé pour cette filiale"
            onRowClick={(row) =>
              naviguerDansFiliale(`${RH_BASE}/conges/${row.id}`)
            }
          />
        )}
      </section>
    </div>
  );
}
