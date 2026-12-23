import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronsUpDown,
  Eye,
  LayoutGrid,
  Mail,
  PauseCircle,
  Plus,
  Power,
  Search,
  Shield,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { ADMIN_BASE } from "../../constants/routes";
import { COMPANY_TYPE_LABELS } from "../../constants/companyTypes";
import AppToast from "../../components/ui/AppToast";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import ManualAccessModal from "../../components/features/super-admin/ManualAccessModal";
import {
  deleteCompany,
  getCompanies,
  resendCompanyCredentials,
  updateCompanyStatus,
} from "../../services/companiesService";
import authService from "../../services/authService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";
import Badge from "./dashboard/Badge";
import MenuActions from "./dashboard/MenuActions";
import Panel from "./dashboard/Panel";
import StatTile from "./dashboard/StatTile";
import { formatNumber } from "./dashboard/formatters";

const FILTRES = [
  { id: "", label: "Toutes", Icone: LayoutGrid },
  { id: "active", label: "Actives", Icone: Power },
  { id: "suspended", label: "Suspendues", Icone: PauseCircle },
  { id: "admin", label: "Admins", Icone: Shield },
  { id: "entreprise", label: "Entreprises", Icone: Building2 },
];

/** Siège = admin du groupe, le reste = entreprise cliente. Les démos portent leur profil. */
function profilDe(entreprise) {
  if (entreprise.profil === "admin" || entreprise.profil === "entreprise") {
    return entreprise.profil;
  }
  return entreprise.companyType === "holding" ? "admin" : "entreprise";
}

const TON_TYPE = { holding: "groupe", subsidiary: "info", standalone: "neutre" };

function nombreModules(entreprise) {
  return (entreprise.modules || []).filter((m) => m.enabled).length;
}

/** Valeur de tri d'une colonne. */
const TRIS = {
  name: (c) => String(c.name || "").toLowerCase(),
  companyType: (c) => String(c.companyType || ""),
  status: (c) => (c.status === "active" ? 0 : 1),
  employesCount: (c) => c.employesCount ?? 0,
  subsidiariesCount: (c) => c.subsidiariesCount ?? 0,
  modules: nombreModules,
};

function EnTete({ cle, children, aide, tri, onTrier, className }) {
  const actif = tri.cle === cle;
  const croissant = tri.sens === 1;
  const Fleche = !actif ? ChevronsUpDown : croissant ? ChevronUp : ChevronDown;
  const ordre = croissant ? "croissant" : "décroissant";
  const detail = actif ? (aide ? `${aide} · ${ordre}` : ordre) : aide || "trier";
  return (
    <th
      aria-sort={actif ? (croissant ? "ascending" : "descending") : "none"}
      className={cn("px-3 py-2 font-semibold first:pl-4 last:pr-4", className)}
    >
      <button
        type="button"
        onClick={() => onTrier(cle)}
        title={
          actif
            ? `Ordre ${ordre}. Cliquer pour inverser.`
            : "Cliquer pour ordonner cette colonne"
        }
        aria-label={
          actif
            ? `${children}, ordre ${ordre}. Cliquer pour inverser`
            : `${children}. Cliquer pour ordonner`
        }
        className={cn(
          "inline-flex cursor-pointer flex-col gap-0.5 !border-0 !bg-transparent !p-0 !shadow-none",
          className?.includes("text-right") && "items-end text-right",
        )}
      >
        <span
          className={cn(
            "inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide",
            actif ? "text-[#3f6377]" : "text-slate-500 hover:text-slate-800",
          )}
        >
          {children}
          <Fleche size={13} aria-hidden className={actif ? "text-[#557C91]" : "text-slate-300"} />
        </span>
        <span
          className={cn(
            "text-[10px] font-medium normal-case tracking-normal",
            actif ? "text-[#557C91]" : "text-slate-400",
          )}
        >
          {detail}
        </span>
      </button>
    </th>
  );
}

function boutonPage(actif) {
  return cn(
    "grid size-8 cursor-pointer place-items-center !rounded-lg !border text-[12px] font-semibold !shadow-none transition-colors",
    actif
      ? "!border-[#3f6377] !bg-[#557C91] !text-white"
      : "!border-slate-200 !bg-white !text-slate-600 hover:!border-[#557C91]/50 hover:!bg-slate-50",
  );
}

function Squelette() {
  return (
    <div className="space-y-2 px-4 pb-3" aria-busy="true" aria-label="Chargement">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 py-2">
          <div className="size-9 rounded-xl bg-slate-100" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-1/3 rounded bg-slate-100" />
            <div className="h-2.5 w-1/5 rounded bg-slate-100" />
          </div>
          <div className="h-5 w-20 rounded-full bg-slate-100" />
          <div className="h-5 w-16 rounded-full bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export default function ListeEntreprises() {
  const navigate = useNavigate();
  const canManage = isStrictSuperAdmin(authService.getUser());
  const canResend = ["super_admin", "gie_support"].includes(authService.getUser()?.role);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("");
  const [tri, setTri] = useState({ cle: "name", sens: 1 });
  const [page, setPage] = useState(1);
  const [parPage, setParPage] = useState(5);
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [pendingStatut, setPendingStatut] = useState(null);
  const [pendingRenvoi, setPendingRenvoi] = useState(null);
  const [accesManuel, setAccesManuel] = useState(null);
  const [actionError, setActionError] = useState("");
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const fermerToast = useCallback(() => {
    setToast((actuel) => ({ ...actuel, open: false }));
  }, []);

  const notifier = useCallback((message, tone = "success") => {
    setToast({ open: true, message, tone });
  }, []);

  const ouvrirFiche = useCallback(
    (row) => {
      navigate(`${ADMIN_BASE}/entreprises/${row.id}`, { state: { entreprise: row } });
    },
    [navigate],
  );

  const reload = useCallback(() => {
    setLoading(true);
    getCompanies({ topLevel: true })
      .then((data) => {
        setItems(Array.isArray(data) ? data : []);
      })
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const compteurs = useMemo(() => {
    const actives = items.filter((c) => c.status === "active").length;
    return {
      total: items.length,
      actives,
      suspendues: items.length - actives,
      employes: items.reduce((somme, c) => somme + (c.employesCount ?? 0), 0),
    };
  }, [items]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (c) =>
          c.name?.toLowerCase().includes(q) ||
          c.slug?.toLowerCase().includes(q),
      );
    }
    if (filtreStatut === "active" || filtreStatut === "suspended") {
      list = list.filter((c) => c.status === filtreStatut);
    } else if (filtreStatut === "admin" || filtreStatut === "entreprise") {
      list = list.filter((c) => profilDe(c) === filtreStatut);
    }
    const valeur = TRIS[tri.cle] || TRIS.name;
    return [...list].sort((a, b) => {
      const va = valeur(a);
      const vb = valeur(b);
      if (va < vb) return -1 * tri.sens;
      if (va > vb) return 1 * tri.sens;
      return 0;
    });
  }, [items, recherche, filtreStatut, tri]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut, tri, parPage]);

  const nbPages = Math.max(1, Math.ceil(filtered.length / parPage) || 1);
  const pageCourante = Math.min(page, nbPages);
  const debut = (pageCourante - 1) * parPage;
  const lignes = filtered.slice(debut, debut + parPage);

  const trier = (cle) =>
    setTri((actuel) =>
      actuel.cle === cle ? { cle, sens: -actuel.sens } : { cle, sens: 1 },
    );

  const handleAction = useCallback(
    (key, row) => {
      setActionError("");
      if (key === "detail") {
        ouvrirFiche(row);
        return;
      }
      if (key === "resend") {
        setPendingRenvoi(row);
        return;
      }
      if (key === "activate" || key === "suspend") {
        setPendingStatut({ row, next: key === "activate" ? "active" : "suspended" });
        return;
      }
      if (key === "delete") {
        if (!canManage) {
          const texte = "Suppression réservée au super-administrateur.";
          setActionError(texte);
          notifier(texte, "error");
          return;
        }
        setPendingDelete(row);
      }
    },
    [canManage, notifier, ouvrirFiche],
  );

  const confirmStatut = async () => {
    if (!pendingStatut) return;
    const { row, next } = pendingStatut;
    const message =
      next === "active"
        ? `« ${row.name} » est de nouveau active.`
        : `« ${row.name} » est suspendue.`;
    setPendingStatut(null);
    if (row.demo) {
      setItems((prev) =>
        prev.map((c) => (String(c.id) === String(row.id) ? { ...c, status: next } : c)),
      );
      notifier(message);
      return;
    }
    try {
      const updated = await updateCompanyStatus(row.id, next);
      setItems((prev) =>
        prev.map((c) => (String(c.id) === String(row.id) ? { ...updated, demo: c.demo } : c)),
      );
      notifier(message);
    } catch (err) {
      const texte = err.message || "Impossible de mettre à jour le statut.";
      setActionError(texte);
      notifier(texte, "error");
    }
  };

  const confirmRenvoi = async () => {
    if (!pendingRenvoi) return;
    const row = pendingRenvoi;
    setPendingRenvoi(null);
    if (row.demo) {
      notifier(`E-mail d'accès renvoyé à l'administrateur de « ${row.name} ».`);
      return;
    }
    try {
      const result = await resendCompanyCredentials(row.id);
      if (result.emailSent) {
        notifier(`E-mail d'accès renvoyé à ${result.email}.`);
      } else if (result.temporaryPassword) {
        setAccesManuel(result);
      } else {
        notifier(result.emailError || "L'e-mail n'a pas pu être envoyé.", "error");
      }
    } catch (err) {
      const texte = err.message || "Impossible de renvoyer l'e-mail d'accès.";
      setActionError(texte);
      notifier(texte, "error");
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    const nom = pendingDelete.name;
    if (pendingDelete.demo) {
      setItems((prev) => prev.filter((c) => String(c.id) !== String(pendingDelete.id)));
      setPendingDelete(null);
      notifier(`« ${nom} » a été supprimée.`);
      return;
    }
    try {
      await deleteCompany(pendingDelete.id);
      setItems((prev) =>
        prev.filter((c) => String(c.id) !== String(pendingDelete.id)),
      );
      setPendingDelete(null);
      notifier(`« ${nom} » a été supprimée.`);
    } catch (err) {
      const texte = err.message || "Suppression impossible.";
      setActionError(texte);
      notifier(texte, "error");
      setPendingDelete(null);
    }
  };

  const reinitialiser = () => {
    setRecherche("");
    setFiltreStatut("");
  };

  const compteFiltre = (id) => {
    if (id === "") return compteurs.total;
    if (id === "active") return compteurs.actives;
    if (id === "suspended") return compteurs.suspendues;
    return items.filter((c) => profilDe(c) === id).length;
  };

  return (
    <div className="admin-page admin-liste-entreprises flex flex-col gap-4 text-[13px]">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-extrabold tracking-tight text-[var(--Couleurs-Primaire-950,#263746)]">
            Entreprises
          </h2>
          <p className="m-0 mt-0.5 text-[12px] text-slate-500">
            Toutes les entreprises inscrites sur la plateforme GIE.
          </p>
        </div>
        {canManage ? (
          <Link
            to={`${ADMIN_BASE}/entreprises/nouvelle`}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--Couleurs-bouton-defaut,#557C91)] px-3 text-xs font-semibold !text-white no-underline shadow-sm transition-all hover:-translate-y-px hover:bg-[var(--Couleurs-bouton-hover,#446578)] hover:!text-white hover:shadow-md"
          >
            <Plus size={14} aria-hidden />
            Nouvelle entreprise
          </Link>
        ) : null}
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          Icone={Building2}
          ton="marque"
          valeur={loading ? undefined : compteurs.total}
          label="Entreprises"
          aide="inscrites sur GIE"
          actif={filtreStatut === ""}
          onOpen={() => setFiltreStatut("")}
        />
        <StatTile
          Icone={Power}
          ton="vert"
          valeur={loading ? undefined : compteurs.actives}
          label="Actives"
          aide="en service"
          delay={80}
          actif={filtreStatut === "active"}
          onOpen={() => setFiltreStatut("active")}
        />
        <StatTile
          Icone={PauseCircle}
          ton="orange"
          valeur={loading ? undefined : compteurs.suspendues}
          label="Suspendues"
          aide="accès bloqué"
          delay={160}
          actif={filtreStatut === "suspended"}
          onOpen={() => setFiltreStatut("suspended")}
        />
        <StatTile
          Icone={Users}
          ton="bleu"
          valeur={loading ? undefined : compteurs.employes}
          label="Employés"
          aide="toutes entreprises confondues"
          delay={240}
        />
      </div>

      <Panel
        title="Liste des entreprises"
        delay={300}
        bodyClassName="px-0 pb-2"
        action={
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {filtered.length} résultat{filtered.length > 1 ? "s" : ""}
          </span>
        }
      >
        <div className="flex flex-wrap items-center gap-3 px-4 pb-3">
          <label className="relative block min-w-[220px] flex-1 sm:max-w-sm">
            <span className="sr-only">Rechercher une entreprise</span>
            <Search
              size={15}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher par nom ou identifiant…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/60 pl-9 pr-8 text-[13px] text-slate-800 outline-none transition-all placeholder:text-slate-400 focus:border-[#557C91] focus:bg-white focus:ring-2 focus:ring-[#557C91]/15 [&::-webkit-search-cancel-button]:hidden"
            />
            {recherche ? (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setRecherche("")}
                className="absolute right-2 top-1/2 grid size-5 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-0 bg-slate-200/70 p-0 text-slate-500 transition-colors hover:bg-slate-300 hover:text-slate-700"
              >
                <X size={12} aria-hidden />
              </button>
            ) : null}
          </label>

          <div
            role="group"
            aria-label="Filtrer la liste"
            className="flex flex-wrap items-center gap-1.5"
          >
            {FILTRES.map((f) => {
              const actif = filtreStatut === f.id;
              const Icone = f.Icone;
              return (
                <React.Fragment key={f.id || "toutes"}>
                  {f.id === "admin" ? (
                    <span aria-hidden className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block" />
                  ) : null}
                  <button
                    type="button"
                    aria-pressed={actif}
                    onClick={() => setFiltreStatut(f.id)}
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-semibold shadow-sm transition-all duration-200 hover:-translate-y-px",
                      actif
                        ? "!border-[#3f6377] !bg-[#557C91] !text-white shadow-md"
                        : "!border-slate-200 !bg-white !text-slate-600 hover:!border-[#557C91]/50 hover:!bg-slate-50 hover:!text-slate-900 hover:shadow",
                    )}
                  >
                    <Icone size={13} aria-hidden />
                    {f.label}
                    <span
                      className={cn(
                        "rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                        actif ? "!bg-white/25 !text-white" : "!bg-slate-100 !text-slate-500",
                      )}
                    >
                      {compteFiltre(f.id)}
                    </span>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        {actionError ? (
          <p
            className="mx-4 mb-3 mt-0 rounded-lg bg-rose-50 px-3 py-2 text-[12px] font-medium text-rose-700 ring-1 ring-rose-200"
            role="alert"
          >
            {actionError}
          </p>
        ) : null}

        {loading ? (
          <Squelette />
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <Search size={22} aria-hidden />
            </span>
            <p className="m-0 text-[13px] font-semibold text-slate-700">
              Aucune entreprise ne correspond à votre recherche
            </p>
            <p className="m-0 text-[12px] text-slate-400">
              Vérifiez l'orthographe ou retirez un filtre.
            </p>
            <button
              type="button"
              onClick={reinitialiser}
              className="mt-1 inline-flex h-8 cursor-pointer items-center rounded-md border border-slate-200 bg-white px-3 text-[12px] font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              Réinitialiser les filtres
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left text-[12px]">
              <thead>
                <tr className="bg-slate-50/80">
                  <EnTete cle="name" tri={tri} onTrier={trier}>
                    Entreprise
                  </EnTete>
                  <EnTete cle="companyType" tri={tri} onTrier={trier}>
                    Type
                  </EnTete>
                  <EnTete cle="status" tri={tri} onTrier={trier}>
                    Statut
                  </EnTete>
                  <EnTete cle="employesCount" tri={tri} onTrier={trier}>
                    Employés
                  </EnTete>
                  <EnTete cle="subsidiariesCount" tri={tri} onTrier={trier}>
                    Filiales
                  </EnTete>
                  <EnTete cle="modules" tri={tri} onTrier={trier}>
                    Modules
                  </EnTete>
                  <th className="px-3 py-2 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500 last:pr-4">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((row, i) => {
                  const actif = row.status === "active";
                  const modulesActifs = nombreModules(row);
                  const modulesTotal = (row.modules || []).length;
                  const pourcentage = modulesTotal ? (modulesActifs / modulesTotal) * 100 : 0;
                  return (
                    <tr
                      key={row.id}
                      onClick={() => ouvrirFiche(row)}
                      style={{ "--rise-delay": `${360 + Math.min(i, 8) * 50}ms` }}
                      className="admin-rise cursor-pointer border-t border-slate-100 transition-colors duration-200 hover:bg-slate-50/80"
                    >
                      <td className="px-3 py-3 first:pl-4">
                        <span className="flex items-center gap-3">
                          <span
                            aria-hidden
                            className={cn(
                              "grid size-9 shrink-0 place-items-center rounded-xl text-[14px] font-extrabold text-white shadow-md transition-transform duration-300",
                              actif
                                ? "bg-linear-to-br from-[#6b97ad] to-[#3f6377] shadow-[#557C91]/30"
                                : "bg-linear-to-br from-slate-300 to-slate-400 shadow-slate-400/30",
                            )}
                          >
                            {String(row.name || "?").charAt(0).toUpperCase()}
                          </span>
                          <span className="min-w-0">
                            <strong className="flex items-center gap-1.5 truncate text-[13px] text-slate-800">
                              <span className="truncate">{row.name}</span>
                              {row.demo ? <Badge ton="attention">Démo</Badge> : null}
                            </strong>
                            {row.slug ? (
                              <span className="block truncate text-[11px] text-slate-400">
                                {row.slug}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex flex-col items-start gap-1">
                          <Badge ton={TON_TYPE[row.companyType] || "neutre"}>
                            {COMPANY_TYPE_LABELS[row.companyType] || "Autonome"}
                          </Badge>
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <Badge ton={actif ? "ok" : "danger"}>
                          {actif ? "Active" : "Suspendue"}
                        </Badge>
                      </td>
                      <td className="px-3 py-3 font-semibold tabular-nums text-slate-700">
                        {formatNumber(row.employesCount ?? 0)}
                      </td>
                      <td className="px-3 py-3">
                        {row.companyType === "holding" ? (
                          <span className="flex flex-col gap-0.5 text-[12px] font-semibold text-slate-700">
                            <span>
                              {formatNumber(row.mothersCount ?? 0)} mère
                              {(row.mothersCount ?? 0) > 1 ? "s" : ""}
                            </span>
                            <span className="font-medium text-slate-500">
                              {(row.subsidiariesCount ?? 0) === 0
                                ? "Aucune filiale"
                                : `${formatNumber(row.subsidiariesCount)} filiale${row.subsidiariesCount > 1 ? "s" : ""}`}
                            </span>
                          </span>
                        ) : row.companyType === "subsidiary" ? (
                          <Badge ton="info">Filiale</Badge>
                        ) : (
                          <span className="text-[12px] font-medium text-slate-500">Entreprise</span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex min-w-[96px] flex-col gap-1">
                          <span className="text-[11px] font-semibold text-slate-600">
                            {modulesActifs}
                            {modulesTotal ? ` / ${modulesTotal}` : ""} actifs
                          </span>
                          <span className="h-1 overflow-hidden rounded-full bg-slate-100">
                            <span
                              className="block h-full rounded-full bg-linear-to-r from-[#6b97ad] to-[#3f6377] transition-[width] duration-700 ease-out"
                              style={{ width: `${pourcentage}%` }}
                            />
                          </span>
                        </span>
                      </td>
                      <td
                        className="px-3 py-3 text-right last:pr-4"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <MenuActions
                          open={menuOpenId === row.id}
                          onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
                          label={`Actions pour ${row.name}`}
                          items={[
                            {
                              key: "detail",
                              label: "Détails",
                              aide: "Ouvrir la fiche",
                              Icone: Eye,
                            },
                            ...(canResend
                              ? [
                                  {
                                    key: "resend",
                                    label: "Renvoyer les identifiants",
                                    aide: "Nouveau lien par e-mail à l'admin",
                                    Icone: Mail,
                                  },
                                ]
                              : []),
                            actif
                              ? {
                                  key: "suspend",
                                  label: "Suspendre",
                                  aide: "Bloquer les accès",
                                  Icone: PauseCircle,
                                }
                              : {
                                  key: "activate",
                                  label: "Activer",
                                  aide: "Rétablir les accès",
                                  Icone: Power,
                                },
                            ...(canManage
                              ? [
                                  {
                                    key: "delete",
                                    label: "Supprimer",
                                    aide: "Retirer de la plateforme",
                                    Icone: Trash2,
                                    danger: true,
                                  },
                                ]
                              : []),
                          ]}
                          onAction={(key) => {
                            setMenuOpenId(null);
                            handleAction(key, row);
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && filtered.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
            <p className="m-0 text-[12px] text-slate-500">
              <span className="font-semibold tabular-nums text-slate-700">
                {debut + 1}–{Math.min(debut + parPage, filtered.length)}
              </span>{" "}
              sur {filtered.length}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-[12px] font-medium text-slate-500">
                Par page
                <select
                  value={parPage}
                  onChange={(e) => setParPage(Number(e.target.value))}
                  className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-2 text-[12px] font-semibold text-slate-700 outline-none focus:border-[#557C91]"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                </select>
              </label>
              <div className="flex items-center gap-1" role="navigation" aria-label="Pagination">
                <button
                  type="button"
                  aria-label="Page précédente"
                  disabled={pageCourante <= 1}
                  onClick={() => setPage(pageCourante - 1)}
                  className={cn(boutonPage(false), "disabled:!cursor-not-allowed disabled:opacity-40")}
                >
                  <ChevronLeft size={16} aria-hidden />
                </button>
                {Array.from({ length: nbPages }, (_, index) => index + 1).map((numero) => (
                  <button
                    key={numero}
                    type="button"
                    aria-label={`Page ${numero}`}
                    aria-current={numero === pageCourante ? "page" : undefined}
                    onClick={() => setPage(numero)}
                    className={boutonPage(numero === pageCourante)}
                  >
                    {numero}
                  </button>
                ))}
                <button
                  type="button"
                  aria-label="Page suivante"
                  disabled={pageCourante >= nbPages}
                  onClick={() => setPage(pageCourante + 1)}
                  className={cn(boutonPage(false), "disabled:!cursor-not-allowed disabled:opacity-40")}
                >
                  <ChevronRight size={16} aria-hidden />
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </Panel>

      <ConfirmDangerModal
        open={Boolean(pendingStatut)}
        onCancel={() => setPendingStatut(null)}
        onConfirm={confirmStatut}
        showIcon={false}
        confirmDanger={pendingStatut?.next !== "active"}
        title={
          pendingStatut?.next === "active"
            ? "Réactiver cette entreprise ?"
            : "Suspendre cette entreprise ?"
        }
        message={
          pendingStatut
            ? pendingStatut.next === "active"
              ? `Les accès de « ${pendingStatut.row.name} » seront de nouveau ouverts.`
              : `Les accès de « ${pendingStatut.row.name} » seront bloqués.`
            : ""
        }
        confirmLabel={pendingStatut?.next === "active" ? "Réactiver" : "Suspendre"}
      />

      <ConfirmDangerModal
        open={Boolean(pendingRenvoi)}
        onCancel={() => setPendingRenvoi(null)}
        onConfirm={confirmRenvoi}
        showIcon={false}
        confirmDanger={false}
        title="Renvoyer l'e-mail d'accès ?"
        message={
          pendingRenvoi
            ? `Un nouveau lien « Définir mon mot de passe » sera envoyé à l'administrateur de « ${pendingRenvoi.name} ». Les liens envoyés précédemment ne fonctionneront plus.`
            : ""
        }
        confirmLabel="Renvoyer"
      />

      <ManualAccessModal access={accesManuel} onClose={() => setAccesManuel(null)} />

      <ConfirmDangerModal
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title="Supprimer cette entreprise ?"
        message={
          pendingDelete
            ? `L’entreprise « ${pendingDelete.name} » sera retirée de la plateforme. Les accès associés seront bloqués.`
            : ""
        }
        confirmLabel="Supprimer"
      />

      <AppToast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={fermerToast}
      />
    </div>
  );
}
