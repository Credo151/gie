import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  Building2,
  ChevronRight,
  LayoutGrid,
  Mail,
  Network,
  PauseCircle,
  Pencil,
  Power,
  Search,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ADMIN_BASE,
  ALL_MODULE_KEYS,
  MODULE_LABELS,
  QUITUS_DEPENDENT_MODULES,
} from "../../constants/routes";
import AppToast from "../../components/ui/AppToast";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import SurfaceModal from "../../components/ui/SurfaceModal";
import {
  getCompanyById,
  requestCompanyQuitus,
  resendCompanyCredentials,
  updateCompanyModules,
  updateCompanyName,
  updateCompanyQuitusOffer,
  updateCompanyStatus,
} from "../../services/companiesService";
import { getCompanyAccounts } from "../../services/adminPlatformService";
import { decrireDemandeQuitus } from "../../utils/quitusDemande";
import {
  approuverDemandeModules,
  listerDemandesModulesEnAttente,
  refuserDemandeModules,
} from "../../services/moduleRequestsService";
import TvaControlSection from "../../components/features/super-admin/TvaControlSection";
import EmployeeQuotaPanel from "../../components/features/super-admin/EmployeeQuotaPanel";
import {
  COMPANY_TYPE_LABELS,
  HOLDING,
  MOTHER,
} from "../../constants/companyTypes";
import Badge from "./dashboard/Badge";
import { countryDisplayLabel } from "../../utils/countryFlag";
import Panel from "./dashboard/Panel";
import StatTile from "./dashboard/StatTile";
import { formatNumber } from "./dashboard/formatters";

const ROLES = {
  company_admin: "Administrateur",
  admin: "Administrateur",
  company_user: "Utilisateur",
  employee: "Employé",
  rh_manager: "Gestionnaire RH",
};

const FILTRE_ROLES = [
  { value: "", label: "Tous les rôles" },
  { value: "company_admin", label: "Administrateur" },
  { value: "admin", label: "Administrateur (ancien)" },
  { value: "rh_manager", label: "Gestionnaire RH" },
];

const TON_TYPE = {
  holding: "groupe",
  mother: "info",
  subsidiary: "info",
  standalone: "neutre",
};

function libelleCompte(n, singulier, pluriel) {
  const valeur = Number(n) || 0;
  return `${formatNumber(valeur)} ${valeur > 1 ? pluriel : singulier}`;
}

function LigneFiliale({ filiale }) {
  return (
    <Link
      to={`${ADMIN_BASE}/entreprises/${filiale.id}`}
      className="flex items-center justify-between gap-3 border-t border-slate-100 bg-white px-3 py-2.5 no-underline transition-colors hover:bg-slate-50"
    >
      <span className="min-w-0">
        <strong className="block truncate text-[13px] text-slate-800">
          {filiale.name}
        </strong>
        <span className="text-[11px] text-slate-400">
          {countryDisplayLabel(filiale.country) || "Filiale"}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <span className="text-[12px] font-semibold text-slate-600">
          {formatNumber(filiale.employesCount ?? 0)} employés
        </span>
        <Badge ton={filiale.status === "active" ? "ok" : "danger"}>
          {filiale.status === "active" ? "Active" : "Suspendue"}
        </Badge>
      </span>
    </Link>
  );
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function DetailEntreprise() {
  const { companyId } = useParams();
  const [company, setCompany] = useState(null);
  const [modules, setModules] = useState([]);
  const [withQuitus, setWithQuitus] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [demandesModules, setDemandesModules] = useState([]);
  const [refusId, setRefusId] = useState(null);
  const [motifRefus, setMotifRefus] = useState("");
  const [traitement, setTraitement] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingOffer, setSavingOffer] = useState(false);
  const [rechercheCompte, setRechercheCompte] = useState("");
  const [filtreRole, setFiltreRole] = useState("");
  const [toast, setToast] = useState({
    open: false,
    message: "",
    tone: "success",
  });
  const [confirmStatut, setConfirmStatut] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [renvoiCible, setRenvoiCible] = useState(null);
  const [renvoiEnCours, setRenvoiEnCours] = useState(null);
  const [confirmQuitus, setConfirmQuitus] = useState(false);
  const [envoiQuitus, setEnvoiQuitus] = useState(false);
  const [comptesNode, setComptesNode] = useState(null);
  const [comptesHeight, setComptesHeight] = useState(0);
  const [meresOuvertes, setMeresOuvertes] = useState(() => new Set());

  const basculerMere = (id) => {
    setMeresOuvertes((actuel) => {
      const suivant = new Set(actuel);
      const cle = String(id);
      if (suivant.has(cle)) suivant.delete(cle);
      else suivant.add(cle);
      return suivant;
    });
  };

  // Mères repliées : Filiales a la hauteur de Comptes. Dépliées : elle s'allonge (plafonnée) et défile.
  useEffect(() => {
    if (!comptesNode) return undefined;
    const mesurer = () =>
      setComptesHeight(Math.round(comptesNode.getBoundingClientRect().height));
    mesurer();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(mesurer);
    observer.observe(comptesNode);
    return () => observer.disconnect();
  }, [comptesNode]);

  const fermerToast = useCallback(() => {
    setToast((actuel) => ({ ...actuel, open: false }));
  }, []);

  const notifier = useCallback((texte, tone = "success") => {
    setToast({ open: true, message: texte, tone });
  }, []);

  const chargerDemandesModules = useCallback(() => {
    listerDemandesModulesEnAttente(companyId)
      .then((liste) => setDemandesModules(Array.isArray(liste) ? liste : []))
      .catch(() => setDemandesModules([]));
  }, [companyId]);

  useEffect(() => {
    chargerDemandesModules();
  }, [chargerDemandesModules]);

  const handleApprouverDemande = async (id) => {
    setTraitement(true);
    try {
      await approuverDemandeModules(id);
      notifier("Demande acceptée : modules activés.");
      chargerDemandesModules();
      reload();
    } catch (err) {
      notifier(err.message || "Action impossible.", "error");
    } finally {
      setTraitement(false);
    }
  };

  const handleRefuserDemande = async (id) => {
    setTraitement(true);
    try {
      await refuserDemandeModules(id, motifRefus.trim());
      notifier("Demande refusée.");
      setRefusId(null);
      setMotifRefus("");
      chargerDemandesModules();
    } catch (err) {
      notifier(err.message || "Action impossible.", "error");
    } finally {
      setTraitement(false);
    }
  };

  const reload = useCallback(() => {
    setLoading(true);
    Promise.all([
      getCompanyById(companyId),
      getCompanyAccounts().catch(() => []),
    ])
      .then(([data, list]) => {
        setCompany(data);
        const enabled = (data.modules || [])
          .filter((m) => m.enabled)
          .map((m) => m.moduleKey);
        setModules(enabled.length ? enabled : ["rh"]);
        setWithQuitus(Boolean(data.withQuitus));
        const rows = Array.isArray(list) ? list : [];
        setAccounts(
          rows.filter(
            (account) => String(account.companyId) === String(data.id),
          ),
        );
      })
      .catch(() => {
        setCompany(null);
        setAccounts([]);
      })
      .finally(() => setLoading(false));
  }, [companyId]);

  useEffect(() => {
    reload();
  }, [reload]);

  const toggleModule = (key) => {
    if (!withQuitus && QUITUS_DEPENDENT_MODULES.includes(key)) return;
    setModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key],
    );
  };

  const handleToggleQuitusOffer = async () => {
    const next = !withQuitus;
    setSavingOffer(true);
    if (company?.demo) {
      setWithQuitus(next);
      if (!next) {
        setModules((prev) =>
          prev.filter((k) => !QUITUS_DEPENDENT_MODULES.includes(k)),
        );
      }
      setCompany((actuel) => ({ ...actuel, withQuitus: next }));
      notifier(next ? "Offre GIE + Quitus activée." : "Offre Quitus retirée.");
      setSavingOffer(false);
      return;
    }
    try {
      const updated = await updateCompanyQuitusOffer(companyId, next);
      setCompany(updated);
      setWithQuitus(Boolean(updated.withQuitus));
      const enabled = (updated.modules || [])
        .filter((m) => m.enabled)
        .map((m) => m.moduleKey);
      setModules(enabled.length ? enabled : ["rh"]);
      if (next) {
        const demande = decrireDemandeQuitus(updated.quitusDemande);
        notifier(
          `Offre GIE + Quitus activée. ${demande.message}`,
          demande.ton === "danger" ? "error" : "success",
        );
      } else {
        notifier("Offre Quitus retirée.");
      }
    } catch (err) {
      notifier(
        err.message || "Impossible de modifier l'offre Quitus.",
        "error",
      );
    } finally {
      setSavingOffer(false);
    }
  };

  const handleEnvoiQuitus = async () => {
    setConfirmQuitus(false);
    if (company?.demo) {
      setCompany((actuel) => ({ ...actuel, quitusDemande: { etat: "creee" } }));
      notifier(decrireDemandeQuitus({ etat: "creee" }).message);
      return;
    }
    setEnvoiQuitus(true);
    try {
      const updated = await requestCompanyQuitus(companyId);
      setCompany(updated);
      const demande = decrireDemandeQuitus(updated.quitusDemande);
      notifier(demande.message, demande.ton === "danger" ? "error" : "success");
    } catch (err) {
      notifier(err.message || "Impossible d'envoyer la demande à Quitus.", "error");
    } finally {
      setEnvoiQuitus(false);
    }
  };

  const handleSaveModules = async () => {
    setSaving(true);
    if (company?.demo) {
      setCompany((actuel) => ({
        ...actuel,
        modules: ALL_MODULE_KEYS.map((moduleKey) => ({
          moduleKey,
          enabled: modules.includes(moduleKey),
        })),
      }));
      notifier("Modules mis à jour.");
      setSaving(false);
      return;
    }
    try {
      const updated = await updateCompanyModules(companyId, modules);
      setCompany(updated);
      notifier("Modules mis à jour.");
    } catch (err) {
      notifier(err.message || "Impossible d'enregistrer les modules.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    const next = company.status === "active" ? "suspended" : "active";
    const texte =
      next === "active" ? "Entreprise réactivée." : "Entreprise suspendue.";
    if (company.demo) {
      setCompany((actuel) => ({ ...actuel, status: next }));
      notifier(texte);
      return;
    }
    try {
      const updated = await updateCompanyStatus(companyId, next);
      setCompany(updated);
      notifier(texte);
    } catch (err) {
      notifier(err.message || "Impossible de changer le statut.", "error");
    }
  };

  const handleRenvoiAcces = async (cible) => {
    if (company?.demo) {
      notifier(`E-mail d'accès renvoyé à ${cible.email}.`);
      return;
    }
    setRenvoiEnCours(cible.id || "admin");
    try {
      const result = await resendCompanyCredentials(companyId, cible.id);
      if (result.emailSent) {
        notifier(`E-mail d'accès renvoyé à ${result.email}.`);
      } else {
        notifier(
          `L'e-mail n'a pas pu partir vers ${result.email}. Réessayez plus tard.`,
          "error",
        );
      }
    } catch (err) {
      notifier(
        err.message || "Impossible de renvoyer l'e-mail d'accès.",
        "error",
      );
    } finally {
      setRenvoiEnCours(null);
    }
  };

  const openRename = () => {
    setRenameDraft(company?.name || "");
    setRenameOpen(true);
  };

  const handleRename = async (e) => {
    e.preventDefault();
    const next = renameDraft.trim();
    if (!next) {
      notifier("Le nom de l'entreprise est requis.", "error");
      return;
    }
    if (company?.demo) {
      setCompany((actuel) => ({ ...actuel, name: next }));
      setRenameOpen(false);
      notifier("Nom mis à jour.");
      return;
    }
    setRenaming(true);
    try {
      const updated = await updateCompanyName(companyId, next);
      setCompany(updated);
      setRenameOpen(false);
      notifier("Nom mis à jour.");
    } catch (err) {
      notifier(err.message || "Impossible de renommer l'entreprise.", "error");
    } finally {
      setRenaming(false);
    }
  };

  const filteredAccounts = useMemo(() => {
    let list = accounts;
    const q = rechercheCompte.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (account) =>
          account.fullName?.toLowerCase().includes(q) ||
          account.username?.toLowerCase().includes(q) ||
          account.email?.toLowerCase().includes(q),
      );
    }
    if (filtreRole)
      list = list.filter((account) => account.role === filtreRole);
    return list;
  }, [accounts, rechercheCompte, filtreRole]);

  if (loading) {
    return (
      <div className="admin-page flex flex-col gap-4" aria-busy="true">
        <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-100" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-[76px] animate-pulse rounded-xl bg-white ring-1 ring-slate-100"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="admin-page flex flex-col items-start gap-3">
        <p className="m-0 text-[13px] font-semibold text-slate-700">
          Entreprise introuvable.
        </p>
        <Link
          to={`${ADMIN_BASE}/entreprises`}
          className="text-[12px] font-semibold text-[#3f6377] no-underline hover:underline"
        >
          Retour à la liste
        </Link>
      </div>
    );
  }

  const actif = company.status === "active";
  const estSiege = company.companyType === HOLDING;
  const estMere = company.companyType === MOTHER;
  const estGroupe = estSiege || estMere;
  const meres = Array.isArray(company.mothers) ? company.mothers : [];
  const filiales = Array.isArray(company.subsidiaries)
    ? company.subsidiaries
    : [];
  const nombreMeres = company.mothersCount ?? meres.length;
  const nombreFiliales = company.subsidiariesCount ?? filiales.length;
  const filialesDirectes = filiales.filter((filiale) => !filiale.motherId);

  const etatQuitus = decrireDemandeQuitus(
    company.quitusSocieteId ? { etat: "deja_relie" } : company.quitusDemande,
  );

  return (
    <div className="admin-page admin-detail-entreprise flex flex-col gap-4 text-[13px]">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            to={`${ADMIN_BASE}/entreprises`}
            className="mb-1 inline-flex items-center gap-1 text-[12px] font-semibold text-slate-500 no-underline hover:text-[#3f6377]"
          >
            <ArrowLeft size={14} aria-hidden />
            Entreprises
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-lg font-extrabold tracking-tight text-[var(--Couleurs-Primaire-950,#263746)]">
              {company.name}
            </h2>
            <button
              type="button"
              onClick={openRename}
              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 shadow-sm transition-colors hover:border-[#557C91]/40 hover:text-[#3f6377]"
              aria-label="Modifier le nom de l'entreprise"
            >
              <Pencil size={12} aria-hidden />
              Modifier le nom
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge ton={actif ? "ok" : "danger"}>
              {actif ? "Active" : "Suspendue"}
            </Badge>
            <Badge ton={TON_TYPE[company.companyType] || "neutre"}>
              {COMPANY_TYPE_LABELS[company.companyType] || "Autonome"}
            </Badge>
            {company.demo ? <Badge ton="attention">Démo</Badge> : null}
            {company.slug ? (
              <span className="text-[12px] text-slate-400">{company.slug}</span>
            ) : null}
            {company.country ? (
              <span className="text-[12px] text-slate-400">
                {countryDisplayLabel(company.country)}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {company.adminAccount?.mustChangePassword ? (
            <button
              type="button"
              disabled={Boolean(renvoiEnCours)}
              onClick={() => setRenvoiCible(company.adminAccount)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border !border-[#557C91]/40 !bg-white px-3 text-xs font-semibold !text-[#3f6377] shadow-sm transition-colors hover:!bg-[#eef3f6] disabled:cursor-wait disabled:opacity-60"
            >
              <Mail size={14} aria-hidden />
              {renvoiEnCours ? "Envoi…" : "Renvoyer les identifiants"}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setConfirmStatut(true)}
            className={cn(
              "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold shadow-sm transition-colors",
              actif
                ? "!border-rose-200 !bg-white !text-rose-600 hover:!bg-rose-50"
                : "!border-emerald-200 !bg-white !text-emerald-700 hover:!bg-emerald-50",
            )}
          >
            {actif ? (
              <PauseCircle size={14} aria-hidden />
            ) : (
              <Power size={14} aria-hidden />
            )}
            {actif ? "Suspendre l'entreprise" : "Réactiver l'entreprise"}
          </button>
        </div>
      </header>

      {company.parent ? (
        <p className="m-0 text-[12px] text-slate-500">
          {estMere
            ? "Cette entreprise mère est rattachée à "
            : "Cette filiale est rattachée à "}
          <Link
            to={`${ADMIN_BASE}/entreprises/${company.parent.id}`}
            className="font-semibold text-[#3f6377] no-underline hover:underline"
          >
            {company.parent.name}
          </Link>
          .
        </p>
      ) : null}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          Icone={Users}
          ton="bleu"
          valeur={company.employesCount ?? 0}
          label="Employés"
          aide="personnes rattachées"
        />
        <StatTile
          Icone={Building2}
          ton="marque"
          valeur={accounts.length || company.usersCount || 0}
          label="Comptes"
          aide="identifiants de connexion"
          delay={80}
        />
        <StatTile
          Icone={Network}
          ton="orange"
          valeur={estGroupe ? nombreFiliales : 0}
          label="Filiales"
          aide={
            estSiege
              ? `${libelleCompte(nombreMeres, "mère", "mères")} · rattachées au groupe`
              : estMere
                ? "rattachées à cette mère"
                : "réservé au siège"
          }
          delay={160}
        />
        <StatTile
          Icone={LayoutGrid}
          ton="vert"
          valeur={modules.length}
          label="Modules"
          aide={`sur ${ALL_MODULE_KEYS.length} disponibles`}
          delay={240}
        />
      </div>

      <EmployeeQuotaPanel
        companyId={company.id}
        demo={Boolean(company.demo)}
        onNotify={notifier}
        delay={250}
      />

      <Panel
        title="Offre Quitus"
        delay={260}
        action={
          <button
            type="button"
            disabled={savingOffer}
            onClick={handleToggleQuitusOffer}
            className="inline-flex h-8 cursor-pointer items-center rounded-lg !border-0 !bg-[#557C91] px-3 text-xs font-semibold !text-white shadow-sm hover:!bg-[#446578] disabled:cursor-wait disabled:opacity-60"
          >
            {savingOffer
              ? "…"
              : withQuitus
                ? "Retirer Quitus"
                : "Activer GIE + Quitus"}
          </button>
        }
      >
        <p className="m-0 text-[13px] leading-relaxed text-slate-600">
          {withQuitus
            ? "Offre GIE + Quitus active : Factures, Produits et Finance peuvent être activés."
            : "GIE seul : Factures, Produits et Finance restent indisponibles."}
        </p>
        {withQuitus ? (
          <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-100 pt-3">
            <Badge ton={etatQuitus.ton}>{etatQuitus.label}</Badge>
            <p className="m-0 min-w-0 flex-1 basis-60 text-[13px] leading-relaxed text-slate-600">
              {etatQuitus.message}
              {!company.quitusSocieteId && company.quitusDemande?.date
                ? ` (${formatDate(company.quitusDemande.date)})`
                : ""}
            </p>
            {!company.quitusSocieteId ? (
              <button
                type="button"
                disabled={envoiQuitus || savingOffer}
                onClick={() => setConfirmQuitus(true)}
                className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#557C91] bg-white px-3 text-xs font-semibold text-[#446578] hover:bg-[#eef3f6] disabled:cursor-wait disabled:opacity-60"
              >
                {envoiQuitus
                  ? "Envoi…"
                  : company.quitusDemande
                    ? "Renvoyer la demande à Quitus"
                    : "Envoyer la demande à Quitus"}
              </button>
            ) : null}
          </div>
        ) : null}
      </Panel>

      {demandesModules.length > 0 ? (
        <Panel title="Demande de modules" delay={275}>
          <div className="flex flex-col gap-3">
            {demandesModules.map((demande) => (
              <div key={demande.id} className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
                <p className="m-0 text-[13px] text-slate-700">
                  <strong>{demande.modules.map((key) => MODULE_LABELS[key] || key).join(", ")}</strong>
                  {" · demandé"}
                  {demande.requestedByName ? ` par ${demande.requestedByName}` : ""}
                  {" le "}
                  {formatDate(demande.createdAt)}
                </p>
                {refusId === demande.id ? (
                  <div className="mt-2 flex flex-col gap-2">
                    <textarea
                      value={motifRefus}
                      onChange={(e) => setMotifRefus(e.target.value)}
                      placeholder="Motif du refus (obligatoire)"
                      className="min-h-[60px] rounded-lg border border-slate-200 p-2 text-[13px]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={traitement || !motifRefus.trim()}
                        onClick={() => handleRefuserDemande(demande.id)}
                        className="cursor-pointer rounded-lg !border-0 !bg-red-600 px-3 py-1.5 text-xs font-semibold !text-white disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Confirmer le refus
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRefusId(null);
                          setMotifRefus("");
                        }}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      disabled={traitement}
                      onClick={() => handleApprouverDemande(demande.id)}
                      className="cursor-pointer rounded-lg !border-0 !bg-[#557C91] px-3 py-1.5 text-xs font-semibold !text-white disabled:opacity-50"
                    >
                      Accepter et activer
                    </button>
                    <button
                      type="button"
                      disabled={traitement}
                      onClick={() => setRefusId(demande.id)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600"
                    >
                      Refuser
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <Panel
        title="Modules activés"
        delay={280}
        action={
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveModules}
            className="inline-flex h-8 cursor-pointer items-center rounded-lg !border-0 !bg-[#557C91] px-3 text-xs font-semibold !text-white shadow-sm hover:!bg-[#446578] disabled:cursor-wait disabled:opacity-60"
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        }
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {ALL_MODULE_KEYS.map((key) => {
            const coche = modules.includes(key);
            const quitusOnly = QUITUS_DEPENDENT_MODULES.includes(key);
            const locked = quitusOnly && !withQuitus;
            const origine = coche
              ? (company?.modules || []).find(
                  (m) => m.moduleKey === key && m.enabled && m.source,
                )
              : null;
            return (
              <button
                key={key}
                type="button"
                aria-pressed={coche}
                disabled={locked}
                onClick={() => toggleModule(key)}
                className={cn(
                  "flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[12px] font-semibold shadow-sm transition-all",
                  locked && "cursor-not-allowed opacity-50",
                  coche
                    ? "!border-[#557C91]/50 !bg-[#eef3f6] !text-[#263746]"
                    : "!border-slate-200 !bg-white !text-slate-500 hover:!border-slate-300",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "grid size-4 shrink-0 place-items-center rounded border text-[10px]",
                    coche
                      ? "border-[#3f6377] bg-[#557C91] text-white"
                      : "border-slate-300 bg-white text-transparent",
                  )}
                >
                  ✓
                </span>
                {MODULE_LABELS[key]}
                {origine ? (
                  <span
                    title={`${origine.source === "quitus" ? "Ajouté depuis Quitus" : "Accepté suite à une demande"} le ${formatDate(origine.grantedAt)}`}
                    className="ml-auto shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700"
                  >
                    {origine.source === "quitus" ? "Via Quitus" : "Via demande"}
                  </span>
                ) : quitusOnly ? (
                  <span className="ml-auto text-[10px] font-bold text-slate-400">
                    Quitus
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {(company?.modules || []).some((m) => m.enabled && m.source) ? (
          <p className="m-0 mt-3 text-[12px] text-slate-500">
            <span className="mr-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
              Via Quitus / Via demande
            </span>
            module ajouté après coup : approuvé sur Quitus, ou demandé puis accepté sur GIE (survolez pour la date).
          </p>
        ) : null}
      </Panel>

      <div
        className={cn(
          "grid gap-4",
          estGroupe ? "lg:grid-cols-2 lg:items-start" : "grid-cols-1",
        )}
      >
        <div ref={setComptesNode} className="min-w-0">
          <Panel
            title="Comptes"
            delay={340}
            className="min-w-0"
            bodyClassName="px-0 pb-2"
            action={
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                {accounts.length}
              </span>
            }
          >
            {accounts.length > 0 ? (
              <div className="flex flex-wrap items-center gap-3 px-4 pb-3">
                <label className="relative block min-w-[160px] flex-1">
                  <span className="sr-only">Rechercher un compte</span>
                  <Search
                    size={15}
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="search"
                    value={rechercheCompte}
                    onChange={(e) => setRechercheCompte(e.target.value)}
                    placeholder="Nom, identifiant ou e-mail…"
                    className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-3 text-[13px] text-slate-800 outline-none focus:border-[#557C91] focus:bg-white focus:ring-2 focus:ring-[#557C91]/15"
                  />
                </label>
                <select
                  value={filtreRole}
                  onChange={(e) => setFiltreRole(e.target.value)}
                  aria-label="Filtrer par rôle"
                  className="h-9 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-[12px] font-semibold text-slate-700 outline-none focus:border-[#557C91]"
                >
                  {FILTRE_ROLES.map((opt) => (
                    <option key={opt.value || "tous"} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {filteredAccounts.length === 0 ? (
              <p className="mx-4 mb-3 mt-0 text-[12px] text-slate-400">
                {accounts.length === 0
                  ? "Aucun compte n'est encore rattaché à cette entreprise."
                  : "Aucun compte ne correspond à votre recherche."}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] border-collapse text-left text-[14px]">
                  <thead>
                    <tr className="bg-slate-50 text-[12px] font-bold uppercase tracking-wide text-slate-600">
                      <th className="px-4 py-2.5">Utilisateur</th>
                      <th className="px-3 py-2.5">Rôle</th>
                      <th className="px-3 py-2.5">Créé le</th>
                      <th className="px-3 py-2.5 text-right">Accès</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAccounts.map((compte) => (
                      <tr key={compte.id} className="border-t border-slate-100">
                        <td className="px-4 py-3">
                          <strong className="block text-[15px] font-bold text-slate-900">
                            {compte.fullName || compte.username}
                          </strong>
                          <span className="text-[13px] text-slate-600">
                            {compte.email || compte.username}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <Badge
                            ton={
                              compte.role === "rh_manager" ? "info" : "groupe"
                            }
                            className="text-[13px]"
                          >
                            {ROLES[compte.role] || compte.role}
                          </Badge>
                        </td>
                        <td className="px-3 py-3 text-[14px] text-slate-700">
                          {formatDate(compte.createdAt)}
                        </td>
                        <td className="px-3 py-3 text-right">
                          {compte.status === "disabled" ? (
                            <span className="text-[12px] text-slate-400">
                              Désactivé
                            </span>
                          ) : compte.mustChangePassword ? (
                            <button
                              type="button"
                              disabled={Boolean(renvoiEnCours)}
                              onClick={() => setRenvoiCible(compte)}
                              title="Renvoyer l'e-mail d'accès"
                              className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md border !border-[#557C91]/40 !bg-white px-2 text-[11px] font-semibold !text-[#3f6377] hover:!bg-[#eef3f6] disabled:cursor-wait disabled:opacity-60"
                            >
                              <Mail size={12} aria-hidden />
                              {renvoiEnCours === compte.id
                                ? "Envoi…"
                                : "Renvoyer"}
                            </button>
                          ) : (
                            <span className="text-[12px] font-semibold text-emerald-600">
                              Activé
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>

        {estGroupe ? (
          <div
            className="flex min-w-0 flex-col"
            style={
              !comptesHeight
                ? undefined
                : meresOuvertes.size === 0
                  ? { height: comptesHeight }
                  : { minHeight: comptesHeight, maxHeight: Math.max(comptesHeight * 2, 480) }
            }
          >
            <Panel
              title="Filiales"
              delay={400}
              className="min-h-0 min-w-0 flex-1"
              bodyClassName="overflow-y-auto"
              action={
                <span className="flex flex-wrap items-center justify-end gap-1.5">
                  {estSiege ? (
                    <span className="rounded-full bg-[#eef3f6] px-2 py-0.5 text-[11px] font-semibold text-[#3f6377]">
                      {libelleCompte(nombreMeres, "mère", "mères")}
                    </span>
                  ) : null}
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                    {libelleCompte(nombreFiliales, "filiale", "filiales")}
                  </span>
                </span>
              }
            >
              {meres.length === 0 && filiales.length === 0 ? (
                <p className="m-0 text-[12px] text-slate-400">
                  {estSiege
                    ? "Ce siège peut créer des entreprises mères et des filiales. Aucune n'est encore rattachée."
                    : "Cette mère peut créer des filiales. Aucune n'est encore rattachée."}
                </p>
              ) : (
                <div className="flex flex-col gap-3">
                  {meres.map((mere) => {
                    const enfants = Array.isArray(mere.subsidiaries)
                      ? mere.subsidiaries
                      : filiales.filter(
                          (filiale) =>
                            String(filiale.motherId) === String(mere.id),
                        );
                    const ouverte = meresOuvertes.has(String(mere.id));
                    const listeId = `filiales-mere-${mere.id}`;
                    return (
                      <div
                        key={mere.id}
                        className="overflow-hidden rounded-xl border border-slate-200"
                      >
                        <div className="flex items-center gap-2 bg-slate-50 pr-3 transition-colors hover:bg-[#eef3f6]">
                          <button
                            type="button"
                            onClick={() => basculerMere(mere.id)}
                            aria-expanded={ouverte}
                            aria-controls={listeId}
                            title={ouverte ? "Replier les filiales" : "Déplier les filiales"}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 !border-0 !bg-transparent py-2.5 pl-3 text-left !shadow-none"
                          >
                            <ChevronRight
                              size={16}
                              aria-hidden
                              className={cn(
                                "shrink-0 text-slate-400 transition-transform duration-200",
                                ouverte && "rotate-90 text-[#3f6377]",
                              )}
                            />
                            <span className="min-w-0">
                              <strong className="block truncate text-[13px] text-slate-800">
                                {mere.name}
                              </strong>
                              <span className="text-[11px] text-slate-400">
                                Entreprise mère
                              </span>
                            </span>
                          </button>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="text-[12px] font-semibold text-slate-600">
                              {libelleCompte(
                                enfants.length,
                                "filiale",
                                "filiales",
                              )}
                            </span>
                            <Badge
                              ton={mere.status === "active" ? "ok" : "danger"}
                            >
                              {mere.status === "active"
                                ? "Active"
                                : "Suspendue"}
                            </Badge>
                            <Link
                              to={`${ADMIN_BASE}/entreprises/${mere.id}`}
                              title="Ouvrir la fiche de l'entreprise mère"
                              aria-label={`Ouvrir la fiche de ${mere.name}`}
                              className="grid size-7 place-items-center rounded-md text-slate-500 no-underline transition-colors hover:bg-white hover:text-[#3f6377]"
                            >
                              <ArrowUpRight size={15} aria-hidden />
                            </Link>
                          </span>
                        </div>
                        {!ouverte ? null : enfants.length === 0 ? (
                          <p
                            id={listeId}
                            className="m-0 border-t border-slate-100 px-3 py-2 text-[12px] text-slate-400"
                          >
                            Aucune filiale rattachée à cette mère.
                          </p>
                        ) : (
                          <div id={listeId} className="flex flex-col">
                            {enfants.map((filiale) => (
                              <LigneFiliale
                                key={filiale.id}
                                filiale={filiale}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {filialesDirectes.length > 0 ? (
                    <div className="overflow-hidden rounded-xl border border-slate-200">
                      {estSiege ? (
                        <p className="m-0 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Rattachées directement au siège
                        </p>
                      ) : null}
                      <div className="flex flex-col">
                        {filialesDirectes.map((filiale) => (
                          <LigneFiliale key={filiale.id} filiale={filiale} />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </Panel>
          </div>
        ) : null}
      </div>

      {company.demo ? null : <TvaControlSection companyId={company.id} />}

      <ConfirmDangerModal
        open={confirmStatut}
        onCancel={() => setConfirmStatut(false)}
        onConfirm={() => {
          setConfirmStatut(false);
          handleToggleStatus();
        }}
        showIcon={false}
        confirmDanger={company.status === "active"}
        title={
          company.status === "active"
            ? "Suspendre cette entreprise ?"
            : "Réactiver cette entreprise ?"
        }
        message={
          company.status === "active"
            ? `Les accès de « ${company.name} » seront bloqués.`
            : `Les accès de « ${company.name} » seront de nouveau ouverts.`
        }
        confirmLabel={company.status === "active" ? "Suspendre" : "Réactiver"}
      />

      <ConfirmDangerModal
        open={Boolean(renvoiCible)}
        onCancel={() => setRenvoiCible(null)}
        onConfirm={() => {
          const cible = renvoiCible;
          setRenvoiCible(null);
          handleRenvoiAcces(cible);
        }}
        showIcon={false}
        confirmDanger={false}
        title="Renvoyer l'e-mail d'accès ?"
        message={`Un nouveau lien « Définir mon mot de passe » sera envoyé à ${
          renvoiCible?.email || "ce compte"
        }. Les liens envoyés précédemment ne fonctionneront plus.`}
        confirmLabel="Renvoyer"
      />

      <ConfirmDangerModal
        open={confirmQuitus}
        onCancel={() => setConfirmQuitus(false)}
        onConfirm={handleEnvoiQuitus}
        showIcon={false}
        confirmDanger={false}
        title="Envoyer la demande à Quitus ?"
        message={`Quitus recevra la demande de création de « ${company.name} ». Les accès Quitus seront associés à ${
          company.adminAccount?.email || "l'administrateur de l'entreprise"
        } : vérifiez que cette adresse est correcte.`}
        confirmLabel="Envoyer"
      />

      <SurfaceModal
        open={renameOpen}
        onClose={() => !renaming && setRenameOpen(false)}
        className="!w-[min(440px,calc(100vw-1.5rem))] !max-w-[440px] !p-0 !text-left"
        ariaLabel="Modifier le nom de l'entreprise"
      >
        <form onSubmit={handleRename}>
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
            <h3 className="m-0 text-base font-bold text-[var(--Couleurs-Primaire-950,#263746)]">
              Modifier le nom
            </h3>
            <button
              type="button"
              className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md text-slate-500 hover:bg-slate-100"
              onClick={() => setRenameOpen(false)}
              disabled={renaming}
              aria-label="Fermer"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
          <div className="space-y-2 px-4 py-3">
            <label className="block text-left">
              <span className="mb-1 block text-xs font-semibold text-slate-700">
                Nom de l&apos;entreprise
              </span>
              <input
                className="box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#557C91] focus:ring-2 focus:ring-[#557C91]/20"
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                required
                autoFocus
                maxLength={160}
                disabled={renaming}
              />
            </label>
            <p className="m-0 text-[11px] text-slate-500">
              Ce nom apparaît dans le portail RH, les bulletins et la plateforme
              GIE.
            </p>
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3">
            <button
              type="button"
              className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600"
              onClick={() => setRenameOpen(false)}
              disabled={renaming}
            >
              Annuler
            </button>
            <button
              type="submit"
              className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-[#3f6377] bg-[#3f6377] px-3 text-xs font-semibold text-white disabled:opacity-60"
              disabled={renaming}
            >
              {renaming ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </SurfaceModal>

      <AppToast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={fermerToast}
      />
    </div>
  );
}
