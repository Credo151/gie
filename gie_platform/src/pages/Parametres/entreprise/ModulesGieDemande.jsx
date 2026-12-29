import React, { useEffect, useState } from "react";
import AppToast from "../../../components/ui/AppToast";
import LoadingState from "../../../components/ui/LoadingState";
import authService from "../../../services/authService";
import { isCompanyAdmin } from "../../../utils/authRedirect";
import { isPdg } from "../../../constants/companyTypes";
import {
  demanderModules,
  getEtatDemandesModules,
} from "../../../services/moduleRequestsService";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ALL_MODULE_KEYS, MODULE_LABELS } from "../../../constants/routes";

/**
 * Entreprise GIE seule : demander des modules complémentaires.
 * La règle métier est côté API (moduleRequestsService) ; ici, seulement la saisie.
 */
export default function ModulesGieDemande() {
  const currentUser = authService.getUser();
  const dansUnGroupe = ["holding", "mother", "subsidiary"].includes(currentUser?.companyType);
  const peutDemander = isCompanyAdmin(currentUser) && (!dansUnGroupe || isPdg(currentUser));
  const [etat, setEtat] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [choix, setChoix] = useState([]);
  const [envoi, setEnvoi] = useState(false);
  const [toast, setToast] = useState({
    open: false,
    message: "",
    tone: "success",
  });

  const notifier = (message, tone = "success") =>
    setToast({ open: true, message, tone });

  const charger = () =>
    getEtatDemandesModules()
      .then((donnees) => {
        setEtat(donnees);
        setChoix([]);
      })
      .catch((err) =>
        notifier(err.message || "Modules indisponibles.", "error"),
      )
      .finally(() => setChargement(false));

  useEffect(() => {
    charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (chargement) return <LoadingState label="Chargement des modules…" />;
  if (!etat) return null;

  const enAttente = etat.demandeEnAttente;
  const derniere = etat.derniereDemande;
  const refusee = !enAttente && derniere?.status === "rejected" ? derniere : null;
  const libelle = (cle) => MODULE_LABELS[cle] || cle;

  async function envoyer() {
    setEnvoi(true);
    try {
      const resultat = await demanderModules(choix);
      const etatQuitus = resultat?.transmission?.etat;
      notifier(
        !etat.withQuitus
          ? "Demande envoyée. Elle sera traitée par l’équipe GIE."
          : etatQuitus === "envoyee"
            ? "Demande transmise à Quitus. Les modules s’activeront ici dès leur validation."
            : etatQuitus === "erreur"
              ? "Demande enregistrée, mais Quitus l’a refusée. Contactez le support GIE."
              : "Demande enregistrée. Quitus est injoignable : elle lui sera transmise automatiquement.",
        etatQuitus === "erreur" ? "error" : "success",
      );
      await charger();
    } catch (err) {
      notifier(err.message || "Demande impossible.", "error");
    } finally {
      setEnvoi(false);
    }
  }

  const actifs = etat.modulesActifs || [];
  const enAttenteCles = enAttente?.modules || [];
  const restants = ALL_MODULE_KEYS.filter((cle) => !actifs.includes(cle));
  const demandable = (cle) => !enAttente && peutDemander && etat.disponibles.includes(cle);
  const raison = (cle) => {
    if (enAttenteCles.includes(cle)) return "Demande en attente";
    if (!etat.disponibles.includes(cle)) return "Offre GIE + Quitus requise";
    return "";
  };
  const basculer = (cle) =>
    setChoix((actuel) =>
      actuel.includes(cle) ? actuel.filter((k) => k !== cle) : [...actuel, cle],
    );

  const carte = "flex flex-col rounded-xl border border-slate-200 bg-white";
  const enteteCarte = "flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3";
  const titreCarte = "m-0 text-sm font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]";
  const compteur =
    "rounded-full bg-[var(--brand-select,#DBEAFE)] px-2 py-0.5 text-xs font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]";

  return (
    <section className="flex w-full flex-col gap-4">
      <header className="text-left">
        <h2 className="m-0 text-lg font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
          Modules de votre offre
        </h2>
        <p className="m-0 mt-1 text-sm leading-relaxed text-slate-500">
          À gauche, les modules déjà actifs pour votre entreprise. À droite, ceux
          que vous pouvez ajouter en complément.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={carte}>
          <div className={enteteCarte}>
            <h3 className={titreCarte}>Modules choisis</h3>
            <span className={compteur}>{actifs.length}</span>
          </div>
          {actifs.length === 0 ? (
            <p className="m-0 px-4 py-6 text-center text-sm text-slate-500">
              Aucun module actif.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-4">
              {actifs.map((cle) => (
                <li
                  key={cle}
                  className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5"
                >
                  <span className="inline-flex size-5 shrink-0 items-center justify-center rounded bg-emerald-500 text-white">
                    <Check className="size-3.5" strokeWidth={3} aria-hidden />
                  </span>
                  <span className="text-sm font-semibold text-slate-800">{libelle(cle)}</span>
                  <span className="ml-auto text-xs font-semibold text-emerald-700">Actif</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={carte}>
          <div className={enteteCarte}>
            <h3 className={titreCarte}>Modules à ajouter</h3>
            <span className={compteur}>{restants.length}</span>
          </div>
          <div className="flex flex-1 flex-col gap-3 p-4">
            {etat.withQuitus ? (
              <p className="m-0 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Offre GIE + Quitus : cette liste est la même que dans Quitus (même
                contrat). Une demande faite ici est transmise à Quitus, et les modules
                s’activent dans les deux espaces dès qu’elle est validée.
              </p>
            ) : null}
            {etat.quitusSync && !etat.quitusSync.ok ? (
              <p className="m-0 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
                Quitus est injoignable pour le moment : la liste affichée est celle
                de la dernière synchronisation.
              </p>
            ) : null}
            {enAttente ? (
              <p
                className="m-0 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
                role="status"
              >
                Demande en attente de validation :{" "}
                {enAttenteCles.map(libelle).join(", ")}. Vous pourrez en faire
                une nouvelle après la décision{" "}
                {etat.withQuitus ? "de Quitus" : "de l’équipe GIE"}.
              </p>
            ) : refusee ? (
              <p
                className="m-0 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900"
                role="status"
              >
                Demande refusée ({refusee.modules.map(libelle).join(", ")})
                {refusee.reviewNote ? ` : ${refusee.reviewNote}` : "."} Vous pouvez en déposer une nouvelle.
              </p>
            ) : null}

            {restants.length === 0 ? (
              <p className="m-0 py-6 text-center text-sm text-slate-500">
                Tous les modules sont déjà actifs.
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {restants.map((cle) => {
                  const cochable = demandable(cle);
                  const coche = choix.includes(cle);
                  const motif = raison(cle);
                  return (
                    <li key={cle}>
                      <label
                        className={cn(
                          "flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors",
                          coche
                            ? "border-[var(--brand-primary,#2563EB)] bg-[var(--brand-select,#DBEAFE)]/40"
                            : "border-slate-200 bg-white",
                          cochable ? "cursor-pointer hover:border-slate-300" : "cursor-default opacity-80",
                        )}
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-[var(--brand-primary,#2563EB)]"
                          checked={coche}
                          disabled={!cochable || envoi}
                          onChange={() => basculer(cle)}
                        />
                        <span className="font-semibold text-slate-800">{libelle(cle)}</span>
                        {motif ? (
                          <span className="ml-auto text-xs font-medium text-slate-500">{motif}</span>
                        ) : null}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}

            {!enAttente && etat.disponibles.length > 0 ? (
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                {peutDemander ? (
                  <>
                    <span className="text-xs text-slate-500">
                      {choix.length
                        ? `${choix.length} module${choix.length > 1 ? "s" : ""} sélectionné${choix.length > 1 ? "s" : ""}`
                        : "Cochez les modules à ajouter. Une fois acceptés, ils s’activent sans perte de données."}
                    </span>
                    <button
                      type="button"
                      className="pe-btn pe-btn--primary text-xs"
                      disabled={choix.length === 0 || envoi}
                      onClick={envoyer}
                    >
                      {envoi ? "Envoi…" : "Demander ces modules"}
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-slate-500">
                    Seul un responsable de l’entreprise peut demander des modules.
                  </span>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      <AppToast
        open={toast.open}
        message={toast.message}
        tone={toast.tone}
        onClose={() => setToast((t) => ({ ...t, open: false }))}
      />
    </section>
  );
}
