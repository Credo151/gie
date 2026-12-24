import React, { useEffect, useState } from "react";
import AppToast from "../../../components/ui/AppToast";
import LoadingState from "../../../components/ui/LoadingState";
import authService from "../../../services/authService";
import { isCompanyAdmin } from "../../../utils/authRedirect";
import {
  demanderModules,
  getEtatDemandesModules,
} from "../../../services/moduleRequestsService";
import { MODULE_LABELS } from "../../../constants/routes";

/**
 * Entreprise GIE seule : demander des modules complémentaires.
 * La règle métier est côté API (moduleRequestsService) ; ici, seulement la saisie.
 */
export default function ModulesGieDemande() {
  const peutDemander = isCompanyAdmin(authService.getUser());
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
      await demanderModules(choix);
      notifier("Demande envoyée. Elle sera traitée par l’équipe GIE.");
      await charger();
    } catch (err) {
      notifier(err.message || "Demande impossible.", "error");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <header className="text-left">
        <h2 className="m-0 text-lg font-bold text-[var(--Couleurs-Primaire-950,#1E3A8A)]">
          Modules de votre offre
        </h2>
        <p className="m-0 mt-1 text-sm leading-relaxed text-slate-500">
          Vous avez choisi certains modules à l’inscription. Vous pouvez en
          ajouter d’autres à tout moment.
        </p>
      </header>
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3.5">
        <p className="m-0 text-sm font-semibold text-slate-800">
          Modules actifs
        </p>
        <p className="m-0 mt-1 text-xs leading-relaxed text-slate-600">
          {etat.modulesActifs.map(libelle).join(", ") || "Aucun module actif."}
        </p>

        {etat.withQuitus ? (
          <p className="m-0 mt-3 text-xs text-slate-600">
            Votre entreprise a l’offre GIE + Quitus : les modules
            complémentaires se demandent depuis votre espace Quitus.
          </p>
        ) : enAttente ? (
          <p
            className="m-0 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900"
            role="status"
          >
            Demande en attente de validation :{" "}
            {enAttente.modules.map(libelle).join(", ")}. Vous pourrez en faire
            une nouvelle après la décision de l’équipe GIE.
          </p>
        ) : etat.disponibles.length === 0 ? (
          <p className="m-0 mt-3 text-xs text-slate-600">
            Tous les modules GIE sont déjà actifs.
          </p>
        ) : (
          <>
            {refusee ? (
              <p
                className="m-0 mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-900"
                role="status"
              >
                Demande refusée ({refusee.modules.map(libelle).join(", ")})
                {refusee.reviewNote ? ` : ${refusee.reviewNote}` : "."} Vous pouvez en déposer une nouvelle.
              </p>
            ) : null}
            <p className="m-0 mt-3 text-xs text-slate-600">
              Cochez les modules à ajouter. Une fois acceptés par l’équipe GIE,
              ils s’activent sans perdre vos données.
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {etat.disponibles.map((cle) => (
                <label
                  key={cle}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={choix.includes(cle)}
                    disabled={!peutDemander || envoi}
                    onChange={() =>
                      setChoix((actuel) =>
                        actuel.includes(cle)
                          ? actuel.filter((k) => k !== cle)
                          : [...actuel, cle],
                      )
                    }
                  />
                  {libelle(cle)}
                </label>
              ))}
            </div>
            {peutDemander ? (
              <div className="mt-3">
                <button
                  type="button"
                  className="pe-btn pe-btn--primary text-xs"
                  disabled={choix.length === 0 || envoi}
                  onClick={envoyer}
                >
                  {envoi ? "Envoi…" : "Demander ces modules"}
                </button>
              </div>
            ) : (
              <p className="m-0 mt-3 text-xs text-slate-500">
                Seul un responsable de l’entreprise peut demander des modules.
              </p>
            )}
          </>
        )}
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
