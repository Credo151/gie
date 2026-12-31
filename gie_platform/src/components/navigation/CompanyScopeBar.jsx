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
import { countryDisplayLabel, countryShortLabel, countryToIso2 } from "../../utils/countryFlag";
import ScopeDropdown from "./ScopeDropdown";
import { useLanguage } from "../../i18n/LanguageContext";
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

/** Une valeur par entité : deux filiales d'un même pays restent distinctes. */
function filialeOptionId(companyId, code) {
  return companyId != null && companyId !== "" ? `c-${companyId}` : String(code || "").toUpperCase();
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
      const rawCountry = String(f.country || f.name || code || "—").trim();
      const name = countryShortLabel(rawCountry);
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
 * Barre de périmètre GIE :
 * - gauche : le groupe, puis l'entreprise mère une fois choisie
 * - droite : les entreprises mères du groupe, puis les filiales de la mère choisie
 */
export function CompanyScopeProvider({ children }) {
  const [user, setUser] = useState(() => authService.getUser());
  useEffect(() => authService.subscribe(() => setUser(authService.getUser())), []);
  const estSiege =
    (user?.companyType === HOLDING || user?.companyType === MOTHER) &&
    isCompanyAdmin(user);
  const estNomme = Boolean(user?.appointment?.groupView) && !estSiege;
  const estMere = user?.companyType === MOTHER;
  const estFiliale = user?.companyType === SUBSIDIARY && !estNomme;
  const [groupe, setGroupe] = useState(
    () => user?.companyName || "",
  );
  const [filialesGie, setFilialesGie] = useState([]);
  const [meresGie, setMeresGie] = useState([]);
  const [lienQuitus, setLienQuitus] = useState(() => getLienQuitus());
  const [chargement, setChargement] = useState(estSiege || estNomme || !user?.companyName);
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
      if (estSiege || estNomme) {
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
          setGroupe(user?.companyName || user?.parentCompanyName || "");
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
  }, [estSiege, estNomme, estFiliale, user?.companyId, user?.companyName, user?.parentCompanyName, user?.country]);

  // Uniquement les mères GIE réelles (API) — jamais le catalogue mock KP.
  const meres = useMemo(() => {
    if (!estNomme && (!estSiege || estMere)) return [];
    return meresGie.map((m) => {
      const kids = filialesGie.filter(
        (f) =>
          String(f.motherId) === String(m.id) ||
          String(f.motherName || "")
            .trim()
            .toLowerCase() === String(m.name || "").trim().toLowerCase(),
      );
      return {
        id: String(m.id),
        name: String(m.name),
        societeId: "",
        filiales: kids.map((f) => {
          const code =
            countryToIso2(f.country || f.name) ||
            String(f.country || "")
              .trim()
              .toUpperCase() ||
            `C${f.id}`;
          const rawCountry = String(f.country || f.name || code).trim();
          return {
            code,
            name: countryShortLabel(rawCountry),
            companyId: f.id,
            companyName: f.name,
            quitusSocieteId: f.quitusSocieteId || "",
          };
        }),
      };
    }).filter((mere) => !estNomme || mere.filiales.length > 0);
  }, [estSiege, estMere, estNomme, meresGie, filialesGie]);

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

  const toFilialeOption = (f) => ({
    kind: "country",
    id: filialeOptionId(f.companyId, f.code),
    code: f.code,
    label: f.companyName ? `${f.name} · ${f.companyName}` : f.name,
    companyId: f.companyId,
    companyName: f.companyName,
    quitusSocieteId: f.quitusSocieteId,
    country: f.name,
  });

  const filialesOptions = useMemo(
    () => mapFilialesGie(filialesGie).map(toFilialeOption),
    [filialesGie],
  );

  // Filiales rattachées directement au siège (sans entreprise mère).
  const filialesDirectesOptions = useMemo(
    () =>
      mapFilialesGie(filialesGie.filter((f) => !f.motherId)).map(
        toFilialeOption,
      ),
    [filialesGie],
  );

  const optionsDroite = useMemo(() => {
    if (!estSiege) return [];
    // Vue groupe : entreprises mères du groupe, puis filiales directes du siège.
    if (niveauGauche === LEFT_GROUP) {
      if (meres.length > 0) {
        return [
          ...meres.map((m) => ({
            kind: "mother",
            id: m.id,
            label: m.name,
          })),
          ...filialesDirectesOptions,
        ];
      }
      return filialesOptions;
    }
    // Vue mère : filiales de cette mère.
    const mere = meres.find((m) => m.id === niveauGauche);
    return (mere?.filiales || []).map(toFilialeOption);
  }, [estSiege, niveauGauche, meres, filialesOptions, filialesDirectesOptions]);

  const valeurDroite = useMemo(() => {
    if (!estSiege) return "";
    if (contexte?.level === "country") {
      if (contexte.companyId) return filialeOptionId(contexte.companyId);
      if (contexte.filialeCode) return String(contexte.filialeCode).toUpperCase();
    }
    return "";
  }, [estSiege, contexte]);

  const ownerCompanyId = user?.companyId ?? null;

  const mereNommeeActive = useMemo(() => {
    if (!estNomme) return "";
    if (contexte?.motherId && meres.some((mere) => mere.id === String(contexte.motherId))) {
      return String(contexte.motherId);
    }
    const courante =
      filialesGie.find((f) => String(f.id) === String(contexte?.companyId || user?.companyId)) ||
      filialesGie[0];
    return courante?.motherId != null ? String(courante.motherId) : meres[0]?.id || "";
  }, [estNomme, contexte?.motherId, contexte?.companyId, meres, filialesGie, user?.companyId]);

  const filialesNommees = useMemo(() => {
    if (!estNomme || !mereNommeeActive) return [];
    const mere = meres.find((item) => item.id === mereNommeeActive);
    return (mere?.filiales || []).map((filiale) => ({
      id: String(filiale.companyId),
      label: filiale.companyName || `Entreprise ${filiale.companyId}`,
      country: filiale.name || "",
      countryRaw: filialesGie.find((f) => String(f.id) === String(filiale.companyId))?.country || "",
      code: filiale.code,
      quitusSocieteId: filiale.quitusSocieteId || "",
    }));
  }, [estNomme, mereNommeeActive, meres, filialesGie]);

  const entrepriseNommeeActive = useMemo(() => {
    if (!estNomme) return "";
    const courant = String(contexte?.companyId || user?.companyId || "");
    if (filialesNommees.some((item) => item.id === courant)) return courant;
    return filialesNommees[0]?.id || "";
  }, [estNomme, contexte?.companyId, user?.companyId, filialesNommees]);

  const choisirEntrepriseNommee = (companyId) => {
    const filiale = filialesGie.find((f) => String(f.id) === String(companyId));
    if (!filiale) return;
    const brut = String(filiale.country || "").trim();
    const mere = meres.find((item) => item.id === String(filiale.motherId || ""));
    setSubsidiaryContext(filiale.id, filiale.name, {
      level: "country",
      motherId: mere?.id || (filiale.motherId != null ? String(filiale.motherId) : ""),
      motherName: mere?.name || filiale.motherName || "",
      filialeCode: countryToIso2(brut) || brut.toUpperCase(),
      country: brut,
      quitusSocieteId: filiale.quitusSocieteId || "",
      ownerCompanyId,
    });
  };

  const choisirMereNommee = (motherId) => {
    if (!estNomme || !motherId) return;
    const mere = meres.find((item) => item.id === String(motherId));
    if (!mere) return;
    const maison = mere.filiales.find((f) => String(f.companyId) === String(user?.companyId));
    const cible = maison || mere.filiales[0];
    if (cible) choisirEntrepriseNommee(cible.companyId);
  };

  // À la connexion, le compte nommé reste sur une filiale de sa mère d'origine.
  useEffect(() => {
    if (!estNomme || chargement || !filialesGie.length) return;
    const ctx = getSubsidiaryContext();
    const connue = filialesGie.some((f) => String(f.id) === String(ctx?.companyId));
    if (ctx?.level === "country" && ctx.companyId && ctx.motherId && connue) return;
    const maison =
      filialesGie.find((f) => String(f.id) === String(ctx?.companyId || user?.companyId)) ||
      filialesGie[0];
    if (!maison) return;
    const brut = String(maison.country || "").trim();
    const mere = meres.find((item) => item.id === String(maison.motherId || ""));
    setSubsidiaryContext(maison.id, maison.name, {
      level: "country",
      motherId: mere?.id || (maison.motherId != null ? String(maison.motherId) : ""),
      motherName: mere?.name || maison.motherName || "",
      filialeCode: countryToIso2(brut) || brut.toUpperCase(),
      country: brut,
      quitusSocieteId: maison.quitusSocieteId || "",
      ownerCompanyId,
    });
  }, [estNomme, chargement, filialesGie, meres, user?.companyId, ownerCompanyId]);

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
    const code = String(opt.code || opt.id || "").toUpperCase();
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
      // Filiale GIE (directe du siège, ou toutes les filiales s'il n'y a pas de mère).
      const opt = optionsDroite.find(
        (o) => o.kind === "country" && String(o.id) === String(valeur),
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

    const opt = optionsDroite.find((o) => String(o.id) === String(valeur));
    if (!opt) return;
    activerFilialeGie(opt, mere);
  };

  return (
    <ScopeContext.Provider
      value={{
        estSiege,
        estNomme,
        estFiliale,
        groupe,
        mereNommeeActive,
        filialesNommees,
        entrepriseNommeeActive,
        choisirMereNommee,
        choisirEntrepriseNommee,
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

/** Gauche : le groupe, puis les mères une fois l'une d'elles choisie. */
export function CompanyGroupSlot() {
  const { tr } = useLanguage();
  const {
    estSiege,
    estNomme,
    groupe,
    meres,
    chargement,
    niveauGauche,
    choisirGauche,
    mereNommeeActive,
    choisirMereNommee,
  } = useScope();

  const libelleGroupe = chargement ? tr("Chargement…") : groupe || tr("Groupe");

  if (estNomme) {
    const mereActive = meres.find((mere) => mere.id === mereNommeeActive) || null;
    return (
      <ScopeDropdown
        tone="groupe"
        aria-label={tr("Entreprise mère")}
        value={mereActive?.id || ""}
        disabled={chargement || meres.length === 0}
        options={meres.map((mere) => ({ value: mere.id, label: mere.name }))}
        placeholder={chargement ? tr("Chargement…") : tr("Entreprise mère")}
        onChange={choisirMereNommee}
      />
    );
  }

  if (!estSiege) {
    return (
      <span
        className="inline-flex h-9 max-w-[18rem] min-w-0 items-center overflow-hidden rounded-md border border-blue-300 bg-blue-50 px-2.5 text-sm font-bold text-black"
        title={libelleGroupe}
      >
        <strong className="min-w-0 truncate">{libelleGroupe || "—"}</strong>
      </span>
    );
  }

  const mereActive = meres.find((m) => m.id === niveauGauche) || null;
  if (!mereActive) {
    return (
      <span className="scope-dropdown" title={libelleGroupe}>
        <span className="scope-dropdown__trigger" style={{ cursor: "default" }} aria-label={tr("Groupe")}>
          <span className="scope-dropdown__value">{libelleGroupe}</span>
        </span>
      </span>
    );
  }

  return (
    <ScopeDropdown
      tone="groupe"
      aria-label={tr("Entreprise mère")}
      value={mereActive.id}
      disabled={chargement}
      options={meres.map((m) => ({ value: m.id, label: m.name }))}
      placeholder={mereActive.name}
      onChange={choisirGauche}
    />
  );
}

/**
 * Droite :
 * - vue groupe → entreprises mères (jamais le siège)
 * - vue mère → filiales de cette mère
 */
export function CompanyFilialeSlot() {
  const { tr, translateCountry } = useLanguage();
  const {
    estSiege,
    estNomme,
    chargement,
    niveauGauche,
    optionsDroite,
    valeurDroite,
    choisirDroite,
    meres,
    filialesNommees,
    entrepriseNommeeActive,
    choisirEntrepriseNommee,
  } = useScope();

  if (estNomme) {
    return (
      <ScopeDropdown
        tone="filiale"
        aria-label={tr("Filiales")}
        value={entrepriseNommeeActive}
        disabled={chargement || filialesNommees.length === 0}
        options={filialesNommees.map((item) => {
          const countryTranslated = countryDisplayLabel(
            item.countryRaw || item.country,
          ) || (item.countryRaw
            ? translateCountry(item.countryRaw)
            : item.country);
          return {
            value: item.id,
            label: countryTranslated ? `${countryTranslated} · ${item.label}` : item.label,
            leading: countryTranslated,
            trailing: item.label,
          };
        })}
        placeholder={chargement ? tr("Chargement…") : tr("Filiales")}
        onChange={choisirEntrepriseNommee}
      />
    );
  }

  if (!estSiege) return null;

  const surGroupe = niveauGauche === LEFT_GROUP;
  const listeMeres = surGroupe && meres.length > 0;
  const avecFilialesDirectes =
    listeMeres && optionsDroite.some((o) => o.kind === "country");
  const placeholder = avecFilialesDirectes
    ? tr("Choisir une entité")
    : listeMeres
      ? tr("Choisir une entreprise mère")
      : tr("Filiales");
  const vide = chargement
    ? tr("Chargement…")
    : listeMeres
      ? tr("Aucune entreprise mère")
      : tr("Aucune filiale");

  const libelleVide = optionsDroite.length ? placeholder : vide;
  const options = [
    ...(listeMeres ? [] : [{ value: "", label: libelleVide }]),
    ...optionsDroite.map((o) => {
      const countryTranslated = o.country
        ? countryDisplayLabel(o.country) || translateCountry(o.country)
        : "";
      const labelTranslated =
        o.country && o.companyName
          ? `${countryTranslated} · ${o.companyName}`
          : o.country
            ? countryTranslated
            : o.label;
      return {
        value: o.id,
        label: labelTranslated,
        // Pays tronqué · nom filiale toujours lisible.
        ...(o.country && o.companyName
          ? { leading: countryTranslated, trailing: o.companyName }
          : {}),
      };
    }),
  ];

  return (
    <ScopeDropdown
      tone="filiale"
      aria-label={listeMeres ? tr("Entreprise mère") : tr("Filiales")}
      value={valeurDroite}
      disabled={chargement || optionsDroite.length === 0}
      options={options}
      placeholder={libelleVide}
      onChange={choisirDroite}
    />
  );
}
