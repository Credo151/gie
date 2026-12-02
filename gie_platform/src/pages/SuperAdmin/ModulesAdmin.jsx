import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Boxes, Building2, Check, ChevronLeft, ChevronRight, CheckCircle2, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { ALL_MODULE_KEYS, MODULE_LABELS } from "../../constants/routes";
import AppToast from "../../components/ui/AppToast";
import Badge from "./dashboard/Badge";
import Panel from "./dashboard/Panel";
import StatTile from "./dashboard/StatTile";
import {
  getModulesOverview,
  getPlatformSettings,
  updateDefaultModules,
} from "../../services/adminPlatformService";

const PAR_PAGE = 8;

function sontEgaux(a, b) {
  if (a.length !== b.length) return false;
  const ensemble = new Set(a);
  return b.every((key) => ensemble.has(key));
}

export default function ModulesAdmin() {
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [chargementEchec, setChargementEchec] = useState(false);
  const [defaultModules, setDefaultModules] = useState([]);
  const [modulesEnregistres, setModulesEnregistres] = useState([]);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState({ open: false, message: "", tone: "success" });

  const notifier = useCallback((message, tone = "success") => {
    setToast({ open: true, message, tone });
  }, []);

  const fermerToast = useCallback(() => setToast((t) => ({ ...t, open: false })), []);

  useEffect(() => {
    Promise.all([getModulesOverview(), getPlatformSettings()])
      .then(([modulesData, settings]) => {
        const defauts = settings?.defaultModules?.length ? settings.defaultModules : ["rh"];
        setOverview(modulesData);
        setDefaultModules(defauts);
        setModulesEnregistres(defauts);
        setChargementEchec(false);
      })
      .catch(() => {
        setOverview(null);
        setChargementEchec(true);
      })
      .finally(() => setLoading(false));
  }, []);

  const modifie = !sontEgaux(defaultModules, modulesEnregistres);

  const toggleDefault = (key) => {
    setDefaultModules((prev) =>
      prev.includes(key) ? prev.filter((m) => m !== key) : [...prev, key],
    );
  };

  const annuler = () => setDefaultModules(modulesEnregistres);

  const handleSaveDefaults = async () => {
    setSaving(true);
    try {
      const updated = await updateDefaultModules(defaultModules);
      const nouveaux = updated?.defaultModules || defaultModules;
      setDefaultModules(nouveaux);
      setModulesEnregistres(nouveaux);
      notifier("Modules par défaut enregistrés.");
    } catch (err) {
      notifier(err.message || "Enregistrement impossible.", "error");
    } finally {
      setSaving(false);
    }
  };

  const lignes = useMemo(() => {
    const modules = overview?.modules ?? [];
    const total = overview?.companiesCount ?? 0;
    return modules.map((row) => {
      const enabled = Number(row.enabledCount ?? 0);
      const totalModule = Number(row.totalAssignments ?? total);
      return {
        moduleKey: row.moduleKey,
        label: MODULE_LABELS[row.moduleKey] || row.moduleKey,
        enabled,
        totalModule,
        taux: totalModule ? Math.round((enabled / totalModule) * 100) : 0,
        parDefaut: modulesEnregistres.includes(row.moduleKey),
      };
    });
  }, [overview, modulesEnregistres]);

  const nbPages = Math.max(1, Math.ceil(lignes.length / PAR_PAGE) || 1);
  const pageCourante = Math.min(page, nbPages);
  const debut = (pageCourante - 1) * PAR_PAGE;
  const visibles = lignes.slice(debut, debut + PAR_PAGE);

  const totalActivations = lignes.reduce((somme, row) => somme + row.enabled, 0);
  const pret = !loading && !chargementEchec;

  return (
    <div className="admin-page flex flex-col gap-4">
      <AppToast open={toast.open} message={toast.message} tone={toast.tone} onClose={fermerToast} />

      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-[#263746]">
          Modules plateforme
        </h2>
        <p className="m-0 text-[14px] font-medium text-slate-600">
          Suivez l&apos;adoption de chaque module et choisissez ceux activés par défaut.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          Icone={Boxes}
          ton="marque"
          valeur={pret ? lignes.length : undefined}
          label="Modules disponibles"
          aide="sur la plateforme"
        />
        <StatTile
          Icone={Building2}
          ton="bleu"
          valeur={pret ? overview?.companiesCount ?? 0 : undefined}
          label="Entreprises"
          aide="sur la plateforme"
          delay={80}
        />
        <StatTile
          Icone={CheckCircle2}
          ton="vert"
          valeur={pret ? totalActivations : undefined}
          label="Modules activés"
          aide="toutes entreprises confondues"
          delay={160}
        />
        <StatTile
          Icone={Star}
          ton="orange"
          valeur={pret ? modulesEnregistres.length : undefined}
          label="Activés par défaut"
          aide={`sur ${ALL_MODULE_KEYS.length} modules`}
          delay={240}
        />
      </div>

      <Panel
        title="Adoption par module"
        bodyClassName="px-0 pb-2"
        action={
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
            {lignes.length}
          </span>
        }
      >
        {loading ? (
          <p className="m-0 border-t border-slate-100 px-5 py-8 text-[14px] font-medium text-slate-500">
            Chargement…
          </p>
        ) : chargementEchec ? (
          <p className="m-0 border-t border-slate-100 px-5 py-8 text-[14px] font-medium text-rose-700">
            Impossible de charger les modules.
          </p>
        ) : lignes.length === 0 ? (
          <p className="m-0 border-t border-slate-100 px-5 py-8 text-[14px] font-medium text-slate-500">
            Aucune donnée disponible.
          </p>
        ) : (
          <div className="overflow-x-auto border-t border-slate-100">
            <table className="w-full min-w-[640px] border-collapse text-left text-[14px]">
              <thead>
                <tr className="bg-slate-50 text-[12px] font-bold uppercase tracking-wide text-slate-600">
                  <th className="px-5 py-3 font-bold">Module</th>
                  <th className="px-4 py-3 font-bold">Entreprises actives</th>
                  <th className="px-4 py-3 font-bold">Adoption</th>
                  <th className="px-5 py-3 font-bold">Par défaut</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((row) => (
                  <tr key={row.moduleKey} className="border-t border-slate-100 hover:bg-[#f4f7f9]">
                    <td className="px-5 py-3.5">
                      <strong className="block text-[14px] font-bold text-slate-900">{row.label}</strong>
                    </td>
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-slate-800">
                      {row.enabled} <span className="font-medium text-slate-500">/ {row.totalModule}</span>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div
                          className="h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-slate-100"
                          role="progressbar"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={row.taux}
                          aria-label={`Adoption de ${row.label}`}
                        >
                          <div
                            className="h-full rounded-full bg-linear-to-r from-[#6b97ad] to-[#3f6377]"
                            style={{ width: `${row.taux}%` }}
                          />
                        </div>
                        <span className="w-10 text-[13px] font-semibold tabular-nums text-slate-700">
                          {row.taux}%
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <Badge ton={row.parDefaut ? "ok" : "neutre"}>
                        {row.parDefaut ? "Oui" : "Non"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {lignes.length > 0 ? (
          <div className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-3">
            <p className="m-0 text-[13px] font-medium text-slate-600">
              <span className="font-bold tabular-nums text-slate-800">
                {debut + 1}–{Math.min(debut + PAR_PAGE, lignes.length)}
              </span>{" "}
              sur {lignes.length}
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

      {pret ? (
        <Panel
          title="Modules activés par défaut"
          delay={120}
          action={
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
              {defaultModules.length} / {ALL_MODULE_KEYS.length}
            </span>
          }
        >
          <p className="m-0 text-[13px] font-medium text-slate-600">
            Cochez les modules proposés par défaut. Vous pouvez enregistrer ou annuler vos changements.
          </p>

          <div role="group" aria-label="Modules activés par défaut" className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            {ALL_MODULE_KEYS.map((key) => {
              const coche = defaultModules.includes(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={coche}
                  disabled={saving}
                  onClick={() => toggleDefault(key)}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 !rounded-xl !px-3.5 !py-3 text-left transition-colors disabled:opacity-60",
                    coche
                      ? "!border !border-[#557C91]/60 !bg-[#f4f7f9]"
                      : "!border !border-slate-200 !bg-white hover:!bg-slate-50",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded border",
                      coche
                        ? "border-[#3f6377] bg-[#557C91] text-white"
                        : "border-slate-300 bg-white text-transparent",
                    )}
                  >
                    <Check size={12} />
                  </span>
                  <span className="text-[14px] font-semibold text-slate-800">{MODULE_LABELS[key]}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <p className="m-0 text-[13px] font-medium text-slate-600">
              {modifie ? (
                <span className="font-semibold text-amber-700">Modifications non enregistrées.</span>
              ) : (
                "Aucune modification en attente."
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={annuler}
                disabled={!modifie || saving}
                className="inline-flex h-10 cursor-pointer items-center !rounded-lg !border !border-slate-200 !bg-white !px-4 text-[14px] font-bold !text-slate-700 hover:!bg-slate-50 disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleSaveDefaults}
                disabled={!modifie || saving || defaultModules.length === 0}
                className="inline-flex h-10 cursor-pointer items-center !rounded-lg !border !border-[#3f6377] !bg-[#557C91] !px-4 text-[14px] font-bold !text-white hover:!bg-[#3f6377] disabled:opacity-50"
              >
                {saving ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
