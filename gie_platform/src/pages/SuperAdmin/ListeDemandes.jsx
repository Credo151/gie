import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Inbox,
  LayoutGrid,
  Search,
  X,
  XCircle,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { countryDisplayLabel } from "../../utils/countryFlag";
import { ADMIN_BASE } from "../../constants/routes";
import { COMPANY_TYPE_LABELS } from "../../constants/companyTypes";
import {
  getApplications,
  syncApplicationsFromQuitus,
} from "../../services/applicationsService";
import Badge from "./dashboard/Badge";
import Panel from "./dashboard/Panel";
import StatTile from "./dashboard/StatTile";

const PAR_PAGE = 8;

const STATUTS = {
  pending: { label: "En examen", ton: "attention" },
  approved: { label: "Approuvée", ton: "ok" },
  rejected: { label: "Refusée", ton: "danger" },
};

const FILTRES = [
  { id: "", label: "Toutes", Icone: LayoutGrid },
  { id: "pending", label: "En examen", Icone: Inbox },
  { id: "approved", label: "Approuvées", Icone: CheckCircle2 },
  { id: "rejected", label: "Refusées", Icone: XCircle },
];

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" });
}

export default function ListeDemandes() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [filtreStatut, setFiltreStatut] = useState("pending");
  const [page, setPage] = useState(1);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");

  const reload = useCallback(() => {
    setLoading(true);
    getApplications()
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const handleSyncQuitus = async () => {
    setSyncing(true);
    setSyncMsg("");
    try {
      const result = await syncApplicationsFromQuitus();
      const n = result?.imported?.length || 0;
      setSyncMsg(
        n > 0
          ? `${n} demande(s) importée(s) depuis Quitus.`
          : "Aucune nouvelle demande Quitus à importer.",
      );
      reload();
    } catch (err) {
      setSyncMsg(err.message || "Import Quitus impossible.");
    } finally {
      setSyncing(false);
    }
  };

  const compte = useCallback(
    (statut) => (statut ? items.filter((row) => row.status === statut).length : items.length),
    [items],
  );

  const filtered = useMemo(() => {
    let list = items;
    if (filtreStatut) list = list.filter((row) => row.status === filtreStatut);
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter((row) =>
        [row.companyName, row.contactName, row.contactEmail, row.country, row.city]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }
    return list;
  }, [items, recherche, filtreStatut]);

  useEffect(() => {
    setPage(1);
  }, [recherche, filtreStatut]);

  const nbPages = Math.max(1, Math.ceil(filtered.length / PAR_PAGE) || 1);
  const pageCourante = Math.min(page, nbPages);
  const debut = (pageCourante - 1) * PAR_PAGE;
  const lignes = filtered.slice(debut, debut + PAR_PAGE);

  return (
    <div className="admin-page flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">
            Demandes d&apos;inscription
          </h2>
          <p className="m-0 mt-1 text-[14px] font-medium text-slate-600">
            Inscriptions GIE et demandes transmises depuis Quitus. Validez pour
            créer le compte admin et afficher le mot de passe à communiquer.
          </p>
          {syncMsg ? (
            <p className="m-0 mt-1 text-[13px] font-medium text-slate-500">{syncMsg}</p>
          ) : null}
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={handleSyncQuitus}
          className="admin-btn-import inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-md px-3.5 text-[13px] font-bold disabled:cursor-wait disabled:opacity-60"
        >
          <Download size={15} aria-hidden />
          {syncing ? "Import…" : "Importer depuis Quitus"}
        </button>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          Icone={Inbox}
          ton="orange"
          valeur={compte("pending")}
          label="En examen"
          aide="à traiter"
          actif={filtreStatut === "pending"}
          onOpen={() => setFiltreStatut("pending")}
        />
        <StatTile
          Icone={CheckCircle2}
          ton="vert"
          valeur={compte("approved")}
          label="Approuvées"
          aide="entreprises créées"
          delay={80}
          actif={filtreStatut === "approved"}
          onOpen={() => setFiltreStatut("approved")}
        />
        <StatTile
          Icone={XCircle}
          ton="rouge"
          valeur={compte("rejected")}
          label="Refusées"
          aide="avec un motif"
          delay={160}
          actif={filtreStatut === "rejected"}
          onOpen={() => setFiltreStatut("rejected")}
        />
        <StatTile
          Icone={LayoutGrid}
          ton="marque"
          valeur={compte("")}
          label="Toutes"
          aide="dossiers reçus"
          delay={240}
          actif={filtreStatut === ""}
          onOpen={() => setFiltreStatut("")}
        />
      </div>

      <Panel
        title="Dossiers"
        bodyClassName="px-0 pb-2"
        action={
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {filtered.length}
          </span>
        }
      >
        <div className="flex flex-wrap items-center gap-3 px-4 pb-3">
          <label className="relative block min-w-[220px] flex-1 sm:max-w-sm">
            <span className="sr-only">Rechercher une demande</span>
            <Search
              size={15}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Entreprise, contact ou pays…"
              className="h-10 w-full !rounded-lg !border !border-slate-200 !bg-slate-50/70 pr-8 pl-9 text-[14px] text-slate-800 outline-none focus:!border-[#557C91] focus:!bg-white"
            />
            {recherche ? (
              <button
                type="button"
                aria-label="Effacer la recherche"
                onClick={() => setRecherche("")}
                className="absolute top-1/2 right-2 grid size-5 -translate-y-1/2 cursor-pointer place-items-center !rounded-full !border-0 !bg-slate-200/70 !p-0 !text-slate-500"
              >
                <X size={12} aria-hidden />
              </button>
            ) : null}
          </label>
          <div role="group" aria-label="Filtrer par statut" className="flex flex-wrap items-center gap-1.5">
            {FILTRES.map((filtre) => {
              const actif = filtreStatut === filtre.id;
              const Icone = filtre.Icone;
              return (
                <button
                  key={filtre.id || "toutes"}
                  type="button"
                  aria-pressed={actif}
                  onClick={() => setFiltreStatut(filtre.id)}
                  className={cn(
                    "inline-flex h-8 cursor-pointer items-center gap-1.5 !rounded-lg !px-2.5 text-[12px] font-semibold",
                    actif
                      ? "!border !border-[#3f6377] !bg-[#557C91] !text-white"
                      : "!border !border-slate-200 !bg-white !text-slate-600",
                  )}
                >
                  <Icone size={13} aria-hidden />
                  {filtre.label}
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[10px] font-bold tabular-nums",
                      actif ? "!bg-white/25 !text-white" : "!bg-slate-100 !text-slate-500",
                    )}
                  >
                    {compte(filtre.id)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <p className="m-0 border-t border-slate-100 px-5 py-8 text-[14px] font-medium text-slate-500">
            Chargement…
          </p>
        ) : lignes.length === 0 ? (
          <p className="m-0 border-t border-slate-100 px-5 py-8 text-[14px] font-medium text-slate-500">
            Aucun dossier pour ce filtre.
          </p>
        ) : (
          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full min-w-[760px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="bg-slate-50 text-[12px] font-bold uppercase tracking-wide text-slate-600">
                  <th className="px-5 py-3 font-bold">Entreprise</th>
                  <th className="px-4 py-3 font-bold">Contact</th>
                  <th className="px-4 py-3 font-bold">Lieu</th>
                  <th className="px-4 py-3 font-bold">Reçue</th>
                  <th className="px-5 py-3 font-bold">Statut</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((row) => {
                  const statut = STATUTS[row.status] || STATUTS.pending;
                  return (
                    <tr
                      key={row.id}
                      tabIndex={0}
                      onClick={() => navigate(`${ADMIN_BASE}/demandes/${row.id}`)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") navigate(`${ADMIN_BASE}/demandes/${row.id}`);
                      }}
                      className="cursor-pointer border-t border-slate-100 transition-colors hover:bg-[#f4f7f9]"
                    >
                      <td className="px-5 py-3.5">
                        <strong className="block text-[14px] font-bold text-slate-900">
                          {row.companyName || "—"}
                        </strong>
                        <span className="mt-0.5 block text-[13px] font-medium text-slate-500">
                          {COMPANY_TYPE_LABELS[row.companyType] || "Autonome"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="block font-semibold text-slate-800">{row.contactName || "—"}</span>
                        <span className="mt-0.5 block text-[13px] font-medium text-slate-500">
                          {row.contactEmail || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-700">
                        {[row.city, countryDisplayLabel(row.country) || row.country].filter(Boolean).join(", ") || "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-600">
                        {formatDate(row.createdAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge ton={statut.ton}>{statut.label}</Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > 0 ? (
          <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-3">
            <p className="m-0 text-[13px] font-medium text-slate-600">
              <span className="font-bold tabular-nums text-slate-800">
                {debut + 1}–{Math.min(debut + PAR_PAGE, filtered.length)}
              </span>{" "}
              sur {filtered.length}
            </p>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="Page précédente"
                disabled={pageCourante <= 1}
                onClick={() => setPage(pageCourante - 1)}
                className="grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-slate-200 !bg-white !p-0 !text-slate-600 disabled:opacity-40"
              >
                <ChevronLeft size={16} aria-hidden />
              </button>
              {Array.from({ length: nbPages }, (_, index) => index + 1).map((numero) => (
                <button
                  key={numero}
                  type="button"
                  onClick={() => setPage(numero)}
                  className={
                    numero === pageCourante
                      ? "grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-[#3f6377] !bg-[#557C91] !p-0 text-[13px] font-bold !text-white"
                      : "grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-slate-200 !bg-white !p-0 text-[13px] font-bold !text-slate-600"
                  }
                >
                  {numero}
                </button>
              ))}
              <button
                type="button"
                aria-label="Page suivante"
                disabled={pageCourante >= nbPages}
                onClick={() => setPage(pageCourante + 1)}
                className="grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-slate-200 !bg-white !p-0 !text-slate-600 disabled:opacity-40"
              >
                <ChevronRight size={16} aria-hidden />
              </button>
            </div>
          </div>
        ) : null}
      </Panel>
    </div>
  );
}
