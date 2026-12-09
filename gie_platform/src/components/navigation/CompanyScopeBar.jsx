import React, { createContext, useContext, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { API_BASE_URL, USE_MOCK_JSON } from "../../services/dataConfig";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import { HOLDING, SUBSIDIARY } from "../../constants/companyTypes";
import { getGroupOverview, GROUP_CHANGED_EVENT } from "../../services/groupService";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
  setSubsidiaryContext,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";

const ScopeContext = createContext(null);

function useScope() {
  return useContext(ScopeContext);
}

/**
 * Barre de contexte entreprise :
 * - à gauche : nom de l'entreprise (holding)
 * - à droite : pays des filiales GIE (même entités côté Quitus si les deux modules sont achetés)
 */
export function CompanyScopeProvider({ children }) {
  const [user, setUser] = useState(() => authService.getUser());
  useEffect(() => authService.subscribe(() => setUser(authService.getUser())), []);
  const estSiege = user?.companyType === HOLDING && isCompanyAdmin(user);
  const estFiliale = user?.companyType === SUBSIDIARY;
  const [groupe, setGroupe] = useState(
    () => (estFiliale ? user?.parentCompanyName : user?.companyName) || "",
  );
  const [filiales, setFiliales] = useState([]);
  const [chargement, setChargement] = useState(estSiege || !user?.companyName);
  const [contexte, setContexte] = useState(() => getSubsidiaryContext());

  useEffect(() => {
    const lire = () => setContexte(getSubsidiaryContext());
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, lire);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, lire);
  }, []);

  useEffect(() => {
    let annule = false;

    async function charger() {
      if (estSiege) {
        try {
          const overview = await getGroupOverview();
          if (annule) return;
          setGroupe(overview?.holding?.name || user?.companyName || "");
          setFiliales(Array.isArray(overview?.subsidiaries) ? overview.subsidiaries : []);
        } catch {
          if (!annule) setFiliales([]);
        } finally {
          if (!annule) setChargement(false);
        }
        return;
      }

      if (estFiliale) {
        if (!annule) {
          setGroupe(user?.parentCompanyName || user?.companyName || "");
          setFiliales(
            user?.companyName ? [{ id: user.companyId, name: user.companyName }] : [],
          );
          setChargement(false);
        }
        return;
      }

      let nom = user?.companyName || "";
      if (!nom && !USE_MOCK_JSON) {
        try {
          const res = await fetch(`${API_BASE_URL}/settings/entreprise`);
          if (res.ok) {
            const data = await res.json();
            nom = data.companyName || "";
          }
        } catch {
          nom = "";
        }
      }
      if (!annule) {
        setGroupe(nom);
        setFiliales([]);
        setChargement(false);
      }
    }

    charger();
    window.addEventListener(GROUP_CHANGED_EVENT, charger);
    window.addEventListener("focus", charger);
    return () => {
      annule = true;
      window.removeEventListener(GROUP_CHANGED_EVENT, charger);
      window.removeEventListener("focus", charger);
    };
  }, [estSiege, estFiliale, user?.companyId, user?.companyName, user?.parentCompanyName]);

  const filialeChoisie = estSiege
    ? filiales.find((f) => String(f.id) === String(contexte?.companyId)) || null
    : null;

  const choisirFiliale = (id) => {
    if (!id) {
      clearSubsidiaryContext();
      return;
    }
    const filiale = filiales.find((f) => String(f.id) === String(id));
    if (filiale) setSubsidiaryContext(filiale.id, filiale.name);
  };

  return (
    <ScopeContext.Provider
      value={{
        estSiege,
        groupe,
        filiales,
        chargement,
        filialeChoisie,
        choisirFiliale,
      }}
    >
      {children}
    </ScopeContext.Provider>
  );
}

function Puce({ value, tone, className, title }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 max-w-[18rem] shrink-0 items-center overflow-hidden rounded-md border px-2.5 text-sm font-semibold leading-none text-black",
        tone === "groupe" && "border-blue-300 bg-blue-50",
        className,
      )}
      title={title || value || undefined}
    >
      <strong className="min-w-0 truncate font-bold tracking-tight text-black">
        {value || "—"}
      </strong>
    </span>
  );
}

function paysFiliale(filiale) {
  return String(filiale?.country || "").trim() || filiale?.name || "—";
}

export function CompanyGroupSlot() {
  const { groupe, chargement } = useScope();
  const nom = chargement ? "Chargement…" : groupe;
  return <Puce value={nom} tone="groupe" title={nom} />;
}

export function CompanyFilialeSlot() {
  const { estSiege, filiales, chargement, filialeChoisie, choisirFiliale } = useScope();
  const peutChoisir = estSiege && filiales.length > 0;
  const valeur = estSiege
    ? filialeChoisie
      ? String(filialeChoisie.id)
      : ""
    : String(filiales[0]?.id || "");

  return (
    <label
      className={cn(
        "hidden h-9 shrink-0 items-center rounded-md border border-sky-300 bg-sky-50 px-2.5 text-sm font-bold leading-none text-black sm:inline-flex",
        peutChoisir ? "cursor-pointer" : "cursor-not-allowed opacity-60",
      )}
    >
      <select
        className="w-auto max-w-[14rem] truncate border-0 bg-transparent py-0 pr-1 text-sm font-bold text-black outline-none"
        aria-label="Pays de la filiale"
        value={valeur}
        disabled={!peutChoisir}
        onChange={(e) => choisirFiliale(e.target.value)}
      >
        {peutChoisir ? (
          <option value="">Tous les pays</option>
        ) : null}
        {filiales.length === 0 ? (
          <option value="">{chargement ? "Chargement…" : "Aucun pays"}</option>
        ) : (
          filiales.map((f) => (
            <option key={f.id} value={String(f.id)}>
              {paysFiliale(f)}
            </option>
          ))
        )}
      </select>
    </label>
  );
}
