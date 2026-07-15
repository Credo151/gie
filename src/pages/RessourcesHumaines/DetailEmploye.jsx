import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ImagePreviewStub from "../../components/ui/ImagePreviewStub";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import { IconBackArrow } from "../../components/features/projects/icons/ProjectUiIcons";
import {
  IconRhStatContrat,
  IconRhStatDept,
  IconRhStatEmbauche,
  IconRhStatSalaire,
} from "../../components/icons/RhEmployeDetailStatIcons";
import {
  deleteEmploye,
  getEmployeById,
} from "../../services/employesService";

const DETAIL_TABS = [
  { id: "personnel", label: "Informations personnelles" },
  { id: "professionnel", label: "Informations professionnelles" },
  { id: "financier", label: "Informations financières" },
  { id: "documents", label: "Documents" },
];

function Kv({ label, value }) {
  const v = value != null && String(value).trim() !== "" ? String(value) : "—";
  return (
    <div className="crm-detail-kv">
      <span className="crm-detail-kv-label">{label}</span>
      <span className="crm-detail-kv-value">{v}</span>
    </div>
  );
}

function formatPhone(cc, num) {
  const n = String(num || "").trim();
  if (!n) return "—";
  return `${cc || ""} ${n}`.trim();
}

function formatDateFr(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

/** Ex. DUBOIS Jeanne */
function formatDisplayName(fullName, personnel) {
  const nom = String(personnel?.nom || "").trim().toUpperCase();
  const prenoms = String(personnel?.prenoms || "").trim();
  if (nom && prenoms) return `${nom} ${prenoms}`;
  const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[parts.length - 1].toUpperCase()} ${parts.slice(0, -1).join(" ")}`;
  }
  return String(fullName || "—").toUpperCase();
}

function getContractEndDate(pro) {
  if (pro?.dateFinContrat) return pro.dateFinContrat;
  if (pro?.typeContrat === "CDD" && pro?.dateEmbauche) {
    const d = new Date(pro.dateEmbauche);
    if (!Number.isNaN(d.getTime())) {
      d.setFullYear(d.getFullYear() + 1);
      return d.toISOString().slice(0, 10);
    }
  }
  return "";
}

/** Ex. CDD - Du 05 janvier 2023 au Du 05 janvier 2024 */
function formatContractLine(pro, employe) {
  const type = pro?.typeContrat || employe?.contrat || "CDI";
  const start = pro?.dateEmbauche;
  const end = getContractEndDate(pro);
  if (start && end) {
    return `${type} - Du ${formatDateFr(start)} au Du ${formatDateFr(end)}`;
  }
  if (start) {
    return `${type} - Du ${formatDateFr(start)}`;
  }
  return type;
}

function contractBadgeLabel(statut) {
  if (statut === "Actif") return "Contrat actif";
  if (statut === "Inactif") return "Contrat inactif";
  if (statut === "En congé") return "En congé";
  return statut || "Contrat";
}

function formatContactId(employe) {
  const raw = String(employe.matricule || "").replace(/^EMP-/i, "");
  if (raw) return `ID #${raw}`;
  return `ID #${employe.id}`;
}

function fileLabel(file) {
  if (!file) return "—";
  if (typeof file === "string") return file;
  return file.name || "Fichier joint";
}

export default function DetailEmploye() {
  const { employeId } = useParams();
  const navigate = useNavigate();
  const [employe, setEmploye] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState("personnel");
  const [deleteOpen, setDeleteOpen] = useState(false);

  const reload = useCallback(() => {
    if (!employeId) {
      setLoadError("missing");
      return;
    }
    setLoadError(null);
    getEmployeById(employeId)
      .then((e) => {
        if (!e) {
          setEmploye(null);
          setLoadError("notfound");
          return;
        }
        setEmploye(e);
        setLoadError(null);
      })
      .catch(() => {
        setEmploye(null);
        setLoadError("notfound");
      });
  }, [employeId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const form = employe?.formData;
  const p = form?.personnel || {};
  const pro = form?.professionnel || {};
  const fin = form?.financier || {};
  const doc = form?.documents || {};

  const stats = useMemo(() => {
    if (!employe) return null;
    return {
      salaire: fin.salaireBase ? `${fin.salaireBase} ${fin.devise || "FCFA"}`.trim() : "—",
      embauche: formatDateFr(pro.dateEmbauche),
      departement: employe.departement || pro.departement || "—",
      contrat: employe.contrat || pro.typeContrat || "—",
    };
  }, [employe, fin, pro]);

  if (loadError) {
    return (
      <div className="crm-detail-client rh-detail-employe">
        <BreadcrumbTrail
          items={[
            { label: "Ressource humaine", to: "/ressources-humaines/tableau-de-bord" },
            { label: "Liste des employés", to: "/ressources-humaines/employes" },
            { label: "Détails", current: true },
          ]}
        />
        <p className="crm-detail-notfound">Employé introuvable.</p>
        <button type="button" className="crm-btn-ghost" onClick={() => navigate("/ressources-humaines/employes")}>
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!employe) {
    return <div className="crm-detail-client rh-detail-employe crm-detail-loading">Chargement…</div>;
  }

  return (
    <div className="crm-detail-client rh-detail-employe">
      <ConfirmDangerModal
        open={deleteOpen}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          deleteEmploye(employe.id);
          setDeleteOpen(false);
          navigate("/ressources-humaines/employes", { replace: true });
        }}
        ariaLabel="Supprimer l'employé"
        subjectType="employe"
        message={`Supprimer ${employe.fullName} ? Cette action est irréversible.`}
      />

      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/ressources-humaines/tableau-de-bord" },
          { label: "Liste des employés", to: "/ressources-humaines/employes" },
          { label: "Détails", current: true },
        ]}
      />

      <div className="crm-detail-title-row">
        <button
          type="button"
          className="rh-detail-employe__back"
          onClick={() => navigate("/ressources-humaines/employes")}
          aria-label="Retour"
        >
          <IconBackArrow />
        </button>
        <h1 className="crm-detail-page-title">Détail employé</h1>
      </div>

      <section className="rh-employe-profile-header" aria-label="Identité employé">
        <div className="rh-employe-profile-header__left">
          <div className="rh-employe-profile-header__avatar">
            <ImagePreviewStub
              name={employe.fullName}
              src={employe.avatarUrl}
              className="rh-employe-profile-avatar"
            />
          </div>
          <div className="rh-employe-profile-header__identity">
            <span
              className={`rh-employe-contrat-badge${employe.statut === "Actif" ? " rh-employe-contrat-badge--actif" : ""}`}
            >
              {contractBadgeLabel(employe.statut)}
            </span>
            <h2 className="rh-employe-profile-name">{formatDisplayName(employe.fullName, p)}</h2>
            <p className="rh-employe-profile-poste">{employe.poste || pro.poste || "—"}</p>
            <p className="rh-employe-profile-contrat">{formatContractLine(pro, employe)}</p>
          </div>
        </div>

        <div className="rh-employe-profile-header__right">
          <p className="rh-employe-profile-contact">
            <span>{formatContactId(employe)}</span>
            <span className="rh-employe-profile-contact__sep" aria-hidden>
              |
            </span>
            <span>{formatPhone(p.phoneCountry, p.phone)}</span>
            <span className="rh-employe-profile-contact__sep" aria-hidden>
              |
            </span>
            <span>{p.email || "—"}</span>
          </p>
          <div className="rh-employe-profile-actions">
            <button type="button" className="rh-employe-btn rh-employe-btn--primary">
              Ajouter une prime
            </button>
            <button
              type="button"
              className="rh-employe-btn rh-employe-btn--outline"
              onClick={() => setTab("professionnel")}
            >
              Ficher d&apos;embauche
            </button>
            <button
              type="button"
              className="rh-employe-btn rh-employe-btn--outline"
              onClick={() => setTab("financier")}
            >
              Liste des bulletin
            </button>
          </div>
        </div>
      </section>

      <section className="crm-detail-stats" aria-label="Synthèse employé">
        <div className="crm-detail-stat-card crm-detail-stat-card--featured">
          <IconRhStatSalaire />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Salaire de base</div>
            <div className="crm-detail-stat-value">{stats?.salaire}</div>
          </div>
        </div>
        <div className="crm-detail-stat-card">
          <IconRhStatEmbauche />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Date d&apos;embauche</div>
            <div className="crm-detail-stat-value">{stats?.embauche}</div>
          </div>
        </div>
        <div className="crm-detail-stat-card">
          <IconRhStatDept />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Département</div>
            <div className="crm-detail-stat-value">{stats?.departement}</div>
          </div>
        </div>
        <div className="crm-detail-stat-card">
          <IconRhStatContrat />
          <div className="crm-detail-stat-text">
            <div className="crm-detail-stat-label">Type de contrat</div>
            <div className="crm-detail-stat-value">{stats?.contrat}</div>
          </div>
        </div>
      </section>

      <section className="crm-detail-tabs-card">
        <div className="crm-detail-tabs" role="tablist" aria-label="Sections fiche employé">
          {DETAIL_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`crm-detail-tab${tab === t.id ? " crm-detail-tab--active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="crm-detail-tab-panel" role="tabpanel">
          {tab === "personnel" && (
            <div className="crm-detail-kv-grid">
              <Kv label="Nom" value={p.nom} />
              <Kv label="Prénoms" value={p.prenoms} />
              <Kv label="Situation matrimoniale" value={p.situationMatrimoniale} />
              <Kv label="Sexe" value={p.sexe} />
              <Kv label="Nombre d'enfants" value={p.nombreEnfants} />
              <Kv label="Date de naissance" value={formatDateFr(p.dateNaissance)} />
              <Kv label="Numéro de téléphone" value={formatPhone(p.phoneCountry, p.phone)} />
              <Kv label="Adresse mail" value={p.email} />
              <div className="rh-detail-kv-section-title">Personne à contacter (en cas d&apos;urgence)</div>
              <Kv label="Nom" value={p.urgenceNom} />
              <Kv label="Prénoms" value={p.urgencePrenoms} />
              <Kv label="Téléphone" value={formatPhone(p.urgencePhoneCountry, p.urgencePhone)} />
              <Kv label="Lien de parenté" value={p.urgenceLien} />
            </div>
          )}

          {tab === "professionnel" && (
            <div className="crm-detail-kv-grid">
              <Kv label="Matricule" value={pro.matricule || employe.matricule} />
              <Kv label="Département" value={pro.departement || employe.departement} />
              <Kv label="Poste occupé" value={pro.poste || employe.poste} />
              <Kv label="Type de contrat" value={pro.typeContrat || employe.contrat} />
              <Kv label="Date d'embauche" value={formatDateFr(pro.dateEmbauche)} />
              <Kv label="Supérieur hiérarchique" value={pro.superieur} />
              <Kv label="Statut" value={pro.statutInitial || employe.statut} />
            </div>
          )}

          {tab === "financier" && (
            <div className="crm-detail-kv-grid">
              <Kv label="Salaire de base" value={fin.salaireBase ? `${fin.salaireBase} ${fin.devise || ""}`.trim() : ""} />
              <Kv label="Primes / Indemnités" value={fin.primes} />
              <Kv label="Retenues" value={fin.retenues} />
              <Kv label="Mode de paiement" value={fin.modePaiement} />
              <Kv label="Banque" value={fin.banque} />
              <Kv label="Numéro de compte / RIB / IBAN" value={fin.numeroCompte} />
              <Kv label="Devise principale" value={fin.devise} />
            </div>
          )}

          {tab === "documents" && (
            <div className="crm-detail-kv-grid">
              <Kv label="Contrat de travail" value={fileLabel(doc.contrat)} />
              <Kv label="Carte d'identité / passeport" value={fileLabel(doc.identite)} />
              <Kv label="Diplômes / Certificats" value={fileLabel(doc.diplomes)} />
              <Kv label="Certificat médical" value={fileLabel(doc.certificatMedical)} />
              <Kv label="Commentaire RH" value={doc.commentaireRh} />
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
