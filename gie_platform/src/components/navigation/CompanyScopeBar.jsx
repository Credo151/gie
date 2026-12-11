import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { API_BASE_URL, USE_MOCK_JSON } from "../../services/dataConfig";
import authService from "../../services/authService";
import { isCompanyAdmin } from "../../utils/authRedirect";
import { HOLDING, MOTHER, SUBSIDIARY } from "../../constants/companyTypes";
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
import {
  fetchLienQuitus,
  getLienQuitus,
  QUITUS_LIEN_EVENT,
} from "../../services/quitusLinkService";
import { GROUPES_QUITUS } from "../../services/quitusCatalogueMock";
import { countryToIso2 } from "../../utils/countryFlag";
import ScopeDropdown from "./ScopeDropdown";
import "../../styles/scope-dropdown.css";

const ScopeContext = createContext(null);

/** Valeur select gauche = vue groupe agrégée. */
const LEFT_GROUP = SCOPE_LEVEL_GROUP;

function useScope() {
  return useContext(ScopeContext);
}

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

/** Filiales GIE → options pays / entités pour le sélecteur de droite. */
function mapFilialesGie(filialesGie) {
  return (Array.isArray(filialesGie) ? filialesGie : [])
    .map((f) => {
      const code =
        countryToIso2(f.country || f.name) ||
        String(f.country || "")
          .trim()
          .toUpperCase() ||
        `C${f.id}`;
      const name = String(f.country || f.name || code || "—").trim();
      return {
        code,
        name,
        companyId: f.id,
        companyName: f.name,
        quitusSocieteId: f.quitusSocieteId || "",
      };
    })
    .filter((f) => f.code);
}

/**
 * Entreprises mères du groupe (ex. K-POLYGONE SAS, KP PROPERTIES).
 * Uniquement si le siège a l'offre Quitus / un lien — sinon périmètre GIE pur.
 */
function buildMeresFromCatalogue(filialesGie, lienQuitus, withQuitus) {
  if (!withQuitus && !lienQuitus?.societeId && !lienQuitus?.groupeId) {
    return [];
  }

  const gieParPays = new Map();
  for (const f of Array.isArray(filialesGie) ? filialesGie : []) {
    const iso =
      countryToIso2(f.country || f.name) ||
      String(f.country || "")
        .trim()
        .toUpperCase();
    if (!iso) continue;
    if (!gieParPays.has(iso)) gieParPays.set(iso, f);
  }

  // Toutes les mères du catalogue groupe (pas seulement le groupeId du lien).
  return GROUPES_QUITUS.map((groupe) => ({
    id: String(groupe.id),
    name: String(groupe.libelle),
    societeId: String(lienQuitus?.societeId || ""),
    filiales: (groupe.filiales || []).map((pays) => {
      const code = String(pays.code || "").toUpperCase();
      const gie = gieParPays.get(code) || null;
      return {
        code,
        name: String(pays.nom || code),
        companyId: gie?.id ?? null,
        companyName: gie?.name || "",
        quitusSocieteId: gie?.quitusSocieteId || "",
      };
    }),
  }));
}

/**
 * Barre de périmètre GIE :
 * - gauche : groupe (+ entreprises mères si offre Quitus : SAS, PROPERTIES…)
 * - droite : pays des filiales de la mère choisie (ou filiales GIE sans Quitus)
 */
export function CompanyScopeProvider({ children }) {
  const [user, setUser] = useState(() => authService.getUser());
  useEffect(() => authService.subscribe(() => setUser(authService.getUser())), []);
  const estSiege =
    (user?.companyType === HOLDING || user?.companyType === MOTHER) &&
    isCompanyAdmin(user);
  const estMere = user?.companyType === MOTHER;
  const estFiliale = user?.companyType === SUBSIDIARY;
  const [groupe, setGroupe] = useState(
    () => (estFiliale ? user?.parentCompanyName : user?.companyName) || "",
  );
  const [filialesGie, setFilialesGie] = useState([]);
  const [meresGie, setMeresGie] = useState([]);
  const [lienQuitus, setLienQuitus] = useState(() => getLienQuitus());
  const [chargement, setChargement] = useState(estSiege || !user?.companyName);
  const [contexte, setContexte] = useState(() => getSubsidiaryContext());

  useEffect(() => {
    const lire = () => setContexte(getSubsidiaryContext());
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, lire);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, lire);
  }, []);

  // Invalide un scope résiduel (ex. kp-group) d’une autre entreprise.
  useEffect(() => {
    const ctx = getSubsidiaryContext();
    if (!ctx) return;
    if (
      ctx.ownerCompanyId != null &&
      user?.companyId != null &&
      String(ctx.ownerCompanyId) !== String(user.companyId)
    ) {
      clearSubsidiaryContext();
    }
  }, [user?.companyId]);

  useEffect(() => {
    let annule = false;

    async function chargerLien() {
      try {
        const lien = await fetchLienQuitus();
        if (!annule) setLienQuitus(lien);
      } catch {
        if (!annule) setLienQuitus(getLienQuitus());
      }
    }

    // Sur événement : lecture cache seule (pas de re-fetch → évite boucle infinie).
    const syncDepuisCache = () => setLienQuitus(getLienQuitus());

    chargerLien();
    window.addEventListener(QUITUS_LIEN_EVENT, syncDepuisCache);
    return () => {
      annule = true;
      window.removeEventListener(QUITUS_LIEN_EVENT, syncDepuisCache);
    };
  }, [user?.companyId]);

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
          setMeresGie(Array.isArray(overview?.mothers) ? overview.mothers : []);
        } catch {
          if (!annule) {
            setFilialesGie([]);
            setMeresGie([]);
          }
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
          const res = await fetch(`${API_BASE_URL}/settings/entreprise`, {
            credentials: "include",
            headers: { "X-Requested-With": "XMLHttpRequest" },
          });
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

  const meres = useMemo(() => {
    if (!estSiege || estMere) return [];
    // overview.mothers = mères GIE + catalogue (même source que le formulaire).
    if (meresGie.length > 0) {
      return meresGie.map((m) => {
        const kids = filialesGie.filter(
          (f) =>
            String(f.motherId) === String(m.id) ||
            String(f.motherName || "")
              .trim()
              .toLowerCase() === String(m.name || "").trim().toLowerCase(),
        );
        const catalogue = GROUPES_QUITUS.find(
          (g) =>
            String(g.id) === String(m.id) ||
            String(g.libelle).trim().toLowerCase() ===
              String(m.name || "").trim().toLowerCase(),
        );
        const paysCatalogue = (catalogue?.filiales || []).map((p) => ({
          code: String(p.code || "").toUpperCase(),
          name: String(p.nom || p.code || ""),
          companyId: null,
          companyName: "",
          quitusSocieteId: "",
        }));
        const fromKids = kids.map((f) => {
          const code =
            countryToIso2(f.country || f.name) ||
            String(f.country || "")
              .trim()
              .toUpperCase() ||
            `C${f.id}`;
          return {
            code,
            name: String(f.country || f.name || code),
            companyId: f.id,
            companyName: f.name,
            quitusSocieteId: f.quitusSocieteId || "",
          };
        });
        const codes = new Set(fromKids.map((f) => f.code));
        const mergedPays = [
          ...fromKids,
          ...paysCatalogue.filter((p) => p.code && !codes.has(p.code)),
        ];
        return {
          id: String(m.id),
          name: String(m.name),
          societeId: "",
          filiales: mergedPays,
        };
      });
    }
    return buildMeresFromCatalogue(
      filialesGie,
      lienQuitus,
      Boolean(user?.withQuitus),
    );
  }, [estSiege, estMere, meresGie, filialesGie, lienQuitus, user?.withQuitus]);

  // Purge un motherId orphelin (catalogue KP résiduel).
  useEffect(() => {
    if (!estSiege) return;
    const ctx = getSubsidiaryContext();
    if (!ctx?.motherId) return;
    if (meres.some((m) => m.id === ctx.motherId)) return;
    clearSubsidiaryContext();
  }, [estSiege, meres]);

  const mereCourante = useMemo(() => {
    if (!contexte?.motherId) return null;
    return meres.find((m) => m.id === contexte.motherId) || null;
  }, [contexte?.motherId, meres]);

  const niveauGauche = useMemo(() => {
    if (!estSiege) return LEFT_GROUP;
    if (contexte?.level === "mother" || contexte?.level === "country") {
      return contexte.motherId || LEFT_GROUP;
    }
    return LEFT_GROUP;
  }, [estSiege, contexte]);

  const filialesOptions = useMemo(
    () =>
      mapFilialesGie(filialesGie).map((f) => ({
        kind: "country",
        id: f.code,
        label: f.companyName ? `${f.name} · ${f.companyName}` : f.name,
        companyId: f.companyId,
        companyName: f.companyName,
        quitusSocieteId: f.quitusSocieteId,
        country: f.name,
      })),
    [filialesGie],
  );

  const optionsDroite = useMemo(() => {
    if (!estSiege) return [];
    // Vue groupe : entreprises mères du groupe (SAS, PROPERTIES…).
    if (niveauGauche === LEFT_GROUP) {
      if (meres.length > 0) {
        return meres.map((m) => ({
          kind: "mother",
          id: m.id,
          label: m.name,
        }));
      }
      return filialesOptions;
    }
    // Vue mère : pays des filiales de cette mère.
    const mere = meres.find((m) => m.id === niveauGauche);
    return (mere?.filiales || []).map((f) => ({
      kind: "country",
      id: f.code,
      label: f.companyName ? `${f.name} · ${f.companyName}` : f.name,
      companyId: f.companyId,
      companyName: f.companyName,
      quitusSocieteId: f.quitusSocieteId,
      country: f.name,
    }));
  }, [estSiege, niveauGauche, meres, filialesOptions]);

  const valeurDroite = useMemo(() => {
    if (!estSiege) return "";
    if (contexte?.level === "country" && contexte.filialeCode) {
      return String(contexte.filialeCode).toUpperCase();
    }
    return "";
  }, [estSiege, contexte]);

  const ownerCompanyId = user?.companyId ?? null;

  const choisirGauche = (valeur) => {
    if (!estSiege) return;
    if (!valeur || valeur === LEFT_GROUP) {
      setGroupScope({ ownerCompanyId });
      return;
    }
    const mere = meres.find((m) => m.id === valeur);
    if (!mere) return;
    setScopeContext({
      level: "mother",
      motherId: mere.id,
      motherName: mere.name,
      countryCodes: mere.filiales.map((f) => f.code).filter(Boolean),
      ownerCompanyId,
    });
  };

  const activerFilialeGie = (opt, mere = null) => {
    if (!opt) return;
    const code = String(opt.id || "").toUpperCase();
    const gie =
      (opt.companyId
        ? filialesGie.find((f) => String(f.id) === String(opt.companyId))
        : null) || matchGieFiliale(filialesGie, code, opt.country || opt.label);

    if (gie) {
      setSubsidiaryContext(gie.id, gie.name, {
        level: "country",
        motherId: mere?.id || "",
        motherName: mere?.name || "",
        filialeCode: code,
        country: opt.country || gie.country || gie.name || "",
        quitusSocieteId: gie.quitusSocieteId || opt.quitusSocieteId || "",
        ownerCompanyId,
      });
      return;
    }

    setScopeContext({
      level: "country",
      motherId: mere?.id || "",
      motherName: mere?.name || "",
      filialeCode: code,
      country: opt.country || opt.label || "",
      companyId: opt.companyId || null,
      companyName: opt.companyName || "",
      quitusSocieteId: opt.quitusSocieteId || "",
      ownerCompanyId,
    });
  };

  const choisirDroite = (valeur) => {
    if (!estSiege) return;

    if (niveauGauche === LEFT_GROUP) {
      if (!valeur) {
        setGroupScope({ ownerCompanyId });
        return;
      }
      // Vue groupe : choisir une entreprise mère → passe à gauche + pays à droite.
      const mere = meres.find((m) => m.id === valeur);
      if (mere) {
        setScopeContext({
          level: "mother",
          motherId: mere.id,
          motherName: mere.name,
          countryCodes: mere.filiales.map((f) => f.code).filter(Boolean),
          ownerCompanyId,
        });
        return;
      }
      // Sans mères : sélection directe d'une filiale GIE.
      const opt = filialesOptions.find(
        (o) => String(o.id) === String(valeur).toUpperCase(),
      );
      activerFilialeGie(opt);
      return;
    }

    const mere = meres.find((m) => m.id === niveauGauche);
    if (!mere) return;

    if (!valeur) {
      setScopeContext({
        level: "mother",
        motherId: mere.id,
        motherName: mere.name,
        countryCodes: mere.filiales.map((f) => f.code).filter(Boolean),
        ownerCompanyId,
      });
      return;
    }

    const pays = mere.filiales.find((f) => f.code === String(valeur).toUpperCase());
    if (!pays) return;
    activerFilialeGie(
      {
        id: pays.code,
        country: pays.name,
        companyId: pays.companyId,
        companyName: pays.companyName,
        quitusSocieteId: pays.quitusSocieteId,
        label: pays.name,
      },
      mere,
    );
  };

  return (
    <ScopeContext.Provider
      value={{
        estSiege,
        estFiliale,
        groupe,
        meres,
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
        hasQuitusLink: Boolean(lienQuitus?.societeId),
      }}
    >
      {children}
    </ScopeContext.Provider>
  );
}

/** Gauche : groupe GIE + entreprises mères (ex. K-POLYGONE SAS, KP-PROPERTIES). */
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
  const options = [
    { value: LEFT_GROUP, label: libelleGroupe },
    ...meres.map((m) => ({ value: m.id, label: m.name })),
  ];

  return (
    <ScopeDropdown
      tone="groupe"
      aria-label="Groupe ou entreprise mère"
      value={niveauGauche}
      disabled={chargement}
      options={options}
      placeholder={libelleGroupe}
      onChange={choisirGauche}
    />
  );
}

/**
 * Droite :
 * - siège GIE sans Quitus → pays des filiales GIE
 * - siège + Quitus, vue groupe → entreprises mères du groupe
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
    meres,
  } = useScope();

  if (!estSiege) return null;

  const surGroupe = niveauGauche === LEFT_GROUP;
  const listeMeres = surGroupe && meres.length > 0;
  const placeholder = listeMeres
    ? "Choisir une entreprise mère"
    : "Choisir une filiale";
  const vide = chargement
    ? "Chargement…"
    : listeMeres
      ? "Aucune entreprise mère"
      : "Aucune filiale";

  const libelleVide = optionsDroite.length ? placeholder : vide;
  const options = [
    { value: "", label: libelleVide },
    ...optionsDroite.map((o) => ({
      value: o.id,
      label: o.label,
    })),
  ];

  return (
    <ScopeDropdown
      tone="filiale"
      hiddenClassName="hidden sm:inline-flex"
      aria-label={listeMeres ? "Entreprise mère" : "Choisir une filiale"}
      value={valeurDroite}
      disabled={chargement || optionsDroite.length === 0}
      options={options}
      placeholder={libelleVide}
      onChange={choisirDroite}
    />
  );
}
