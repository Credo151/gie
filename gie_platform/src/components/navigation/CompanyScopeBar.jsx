import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { API_BASE_URL, USE_MOCK_JSON } from "../../services/dataConfig";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import { HOLDING, SUBSIDIARY } from "../../constants/companyTypes";
import { getGroupOverview, GROUP_CHANGED_EVENT } from "../../services/groupService";
import {
  clearSubsidiaryContext,
  getSubsidiaryContext,
  setGroupScope,
  setScopeContext,
  setSubsidiaryContext,
  SCOPE_LEVEL_GROUP,
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";
import { GROUPES_QUITUS } from "../../services/quitusCatalogueMock";
import { countryToIso2 } from "../../utils/countryFlag";

const ScopeContext = createContext(null);

/** Valeur select gauche = vue groupe agrégée. */
const LEFT_GROUP = SCOPE_LEVEL_GROUP;

function useScope() {
  return useContext(ScopeContext);
}

/** Entreprises mères Quitus (K-POLYGONE SAS, KP PROPERTIES). */
const MERES_QUITUS = GROUPES_QUITUS.map((g) => ({
  id: g.id,
  name: g.libelle,
  filiales: g.filiales.map((f) => ({
    code: f.code,
    name: f.nom,
  })),
}));

function matchGieFiliale(filialesGie, filialeCode, filialeNom) {
  const iso = String(filialeCode || "").toUpperCase();
  const nom = String(filialeNom || "").trim().toLowerCase();
  return (
    filialesGie.find((f) => countryToIso2(f.country || f.name) === iso) ||
    filialesGie.find(
      (f) => String(f.country || "").trim().toLowerCase() === nom,
    ) ||
    filialesGie.find((f) => String(f.name || "").trim().toLowerCase() === nom) ||
    null
  );
}

/**
 * Barre de contexte entreprise (reliée Quitus) :
 * - gauche : groupe GIE + entreprises mères Quitus
 * - droite : mères si vue groupe, sinon pays des filiales de la mère
 */
export function CompanyScopeProvider({ children }) {
  const [user, setUser] = useState(() => authService.getUser());
  useEffect(() => authService.subscribe(() => setUser(authService.getUser())), []);
  const estSiege = user?.companyType === HOLDING && isCompanyAdmin(user);
  const estFiliale = user?.companyType === SUBSIDIARY;
  const [groupe, setGroupe] = useState(
    () => (estFiliale ? user?.parentCompanyName : user?.companyName) || "",
  );
  const [filialesGie, setFilialesGie] = useState([]);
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
          setFilialesGie(
            Array.isArray(overview?.subsidiaries) ? overview.subsidiaries : [],
          );
        } catch {
          if (!annule) setFilialesGie([]);
        } finally {
          if (!annule) setChargement(false);
        }
        return;
      }

      if (estFiliale) {
        if (!annule) {
          setGroupe(user?.parentCompanyName || user?.companyName || "");
          setFilialesGie(
            user?.companyName
              ? [{ id: user.companyId, name: user.companyName, country: user?.country }]
              : [],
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
        setFilialesGie([]);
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
  }, [estSiege, estFiliale, user?.companyId, user?.companyName, user?.parentCompanyName, user?.country]);

  const mereCourante = useMemo(() => {
    if (!contexte?.motherId) return null;
    return MERES_QUITUS.find((m) => m.id === contexte.motherId) || null;
  }, [contexte?.motherId]);

  const niveauGauche = useMemo(() => {
    if (!estSiege) return LEFT_GROUP;
    if (contexte?.level === "mother" || contexte?.level === "country") {
      return contexte.motherId || LEFT_GROUP;
    }
    return LEFT_GROUP;
  }, [estSiege, contexte]);

  const optionsDroite = useMemo(() => {
    if (!estSiege) return [];
    if (niveauGauche === LEFT_GROUP) {
      return MERES_QUITUS.map((m) => ({
        kind: "mother",
        id: m.id,
        label: m.name,
      }));
    }
    const mere = MERES_QUITUS.find((m) => m.id === niveauGauche);
    return (mere?.filiales || []).map((f) => ({
      kind: "country",
      id: f.code,
      label: f.name,
    }));
  }, [estSiege, niveauGauche]);

  const valeurDroite = useMemo(() => {
    if (!estSiege) return "";
    if (niveauGauche === LEFT_GROUP) {
      // Sur le groupe, la droite liste les mères ; pas de sélection figée
      // (le drill-down bascule la gauche).
      return "";
    }
    if (contexte?.level === "country" && contexte.filialeCode) {
      return String(contexte.filialeCode).toUpperCase();
    }
    return "";
  }, [estSiege, niveauGauche, contexte]);

  const choisirGauche = (valeur) => {
    if (!estSiege) return;
    if (!valeur || valeur === LEFT_GROUP) {
      setGroupScope();
      return;
    }
    const mere = MERES_QUITUS.find((m) => m.id === valeur);
    if (!mere) return;
    setScopeContext({
      level: "mother",
      motherId: mere.id,
      motherName: mere.name,
    });
  };

  const choisirDroite = (valeur) => {
    if (!estSiege) return;

    // Vue groupe : la droite propose les mères → drill-down à gauche.
    if (niveauGauche === LEFT_GROUP) {
      if (!valeur) {
        setGroupScope();
        return;
      }
      const mere = MERES_QUITUS.find((m) => m.id === valeur);
      if (mere) {
        setScopeContext({
          level: "mother",
          motherId: mere.id,
          motherName: mere.name,
        });
      }
      return;
    }

    // Vue mère : la droite propose les pays.
    const mere = MERES_QUITUS.find((m) => m.id === niveauGauche);
    if (!mere) return;

    if (!valeur) {
      setScopeContext({
        level: "mother",
        motherId: mere.id,
        motherName: mere.name,
      });
      return;
    }

    const pays = mere.filiales.find((f) => f.code === String(valeur).toUpperCase());
    if (!pays) return;

    const gie = matchGieFiliale(filialesGie, pays.code, pays.name);
    if (gie) {
      setSubsidiaryContext(gie.id, gie.name, {
        level: "country",
        motherId: mere.id,
        motherName: mere.name,
        filialeCode: pays.code,
        country: pays.name,
        quitusSocieteId: gie.quitusSocieteId || "",
      });
      return;
    }

    setScopeContext({
      level: "country",
      motherId: mere.id,
      motherName: mere.name,
      filialeCode: pays.code,
      country: pays.name,
      companyId: null,
      companyName: "",
      quitusSocieteId: "",
    });
  };

  return (
    <ScopeContext.Provider
      value={{
        estSiege,
        estFiliale,
        groupe,
        meres: MERES_QUITUS,
        filialesGie,
        chargement,
        contexte,
        mereCourante,
        niveauGauche,
        optionsDroite,
        valeurDroite,
        choisirGauche,
        choisirDroite,
        clearSubsidiaryContext,
      }}
    >
      {children}
    </ScopeContext.Provider>
  );
}

const selectClass =
  "app-native-select inline-block h-9 max-w-[16rem] shrink-0 truncate rounded-md border border-blue-300 bg-blue-50 py-0 pl-2.5 text-sm font-bold text-black outline-none disabled:cursor-not-allowed disabled:opacity-60";

const selectClassPays =
  "app-native-select inline-block h-9 max-w-[14rem] shrink-0 truncate rounded-md border border-sky-300 bg-sky-50 py-0 pl-2.5 text-sm font-bold text-black outline-none disabled:cursor-not-allowed disabled:opacity-60";

/** Gauche : groupe GIE + entreprises mères Quitus. */
export function CompanyGroupSlot() {
  const {
    estSiege,
    groupe,
    meres,
    chargement,
    niveauGauche,
    choisirGauche,
  } = useScope();

  if (!estSiege) {
    const nom = chargement ? "Chargement…" : groupe;
    return (
      <span
        className="inline-flex h-9 max-w-[18rem] shrink-0 items-center overflow-hidden rounded-md border border-blue-300 bg-blue-50 px-2.5 text-sm font-bold text-black"
        title={nom}
      >
        <strong className="min-w-0 truncate">{nom || "—"}</strong>
      </span>
    );
  }

  const libelleGroupe = chargement ? "Chargement…" : groupe || "Groupe";

  return (
    <select
      className={selectClass}
      aria-label="Groupe ou entreprise mère"
      value={niveauGauche}
      disabled={chargement}
      onChange={(e) => choisirGauche(e.target.value)}
      title={
        niveauGauche === LEFT_GROUP
          ? libelleGroupe
          : meres.find((m) => m.id === niveauGauche)?.name || libelleGroupe
      }
    >
      <option value={LEFT_GROUP}>{libelleGroupe}</option>
      {meres.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}

/**
 * Droite :
 * - vue groupe → entreprises mères Quitus
 * - vue mère → pays des filiales de cette mère
 */
export function CompanyFilialeSlot() {
  const {
    estSiege,
    chargement,
    niveauGauche,
    optionsDroite,
    valeurDroite,
    choisirDroite,
  } = useScope();

  if (!estSiege) return null;

  const surGroupe = niveauGauche === LEFT_GROUP;
  const placeholder = surGroupe ? "Entreprises mères" : "Tous les pays";
  const vide = chargement
    ? "Chargement…"
    : surGroupe
      ? "Aucune entreprise mère"
      : "Aucun pays";

  return (
    <select
      className={cn(selectClassPays, "hidden sm:inline-block")}
      aria-label={surGroupe ? "Entreprise mère" : "Pays de la filiale"}
      value={valeurDroite}
      disabled={chargement || optionsDroite.length === 0}
      onChange={(e) => choisirDroite(e.target.value)}
    >
      <option value="">{optionsDroite.length ? placeholder : vide}</option>
      {optionsDroite.map((o) => (
        <option key={`${o.kind}-${o.id}`} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
