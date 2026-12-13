import { useEffect, useMemo, useState } from "react";
import { getAdminScope, setAdminScope } from "../services/adminScopeContext";
import { listSocietesQuitusPourLien } from "../services/quitusLinkService";
import useAdminScope from "./useAdminScope";

/**
 * Catalogue groupes/filiales pour la topbar super-admin.
 * Source : sociétés Quitus réelles uniquement (jamais le mock KP).
 */
export default function useAdminScopeCatalogue() {
  const scope = useAdminScope();
  const [groupes, setGroupes] = useState([]);
  const [chargement, setChargement] = useState(true);

  useEffect(() => {
    let annule = false;
    setChargement(true);
    listSocietesQuitusPourLien()
      .then((liste) => {
        if (annule) return;
        const byGroupe = new Map();
        for (const s of Array.isArray(liste) ? liste : []) {
          const id = String(s.groupeId || "").trim();
          const name = String(s.groupeLibelle || id).trim();
          if (!id || id === "kp-group" || id === "kp-property") continue;
          if (!byGroupe.has(id)) {
            byGroupe.set(id, {
              id,
              name: name || id,
              description: "",
              filiales: new Map(),
            });
          }
          const g = byGroupe.get(id);
          const code = String(s.filialeCode || s.countryCode || "").toUpperCase();
          if (!code) continue;
          if (!g.filiales.has(code)) {
            g.filiales.set(code, {
              code,
              name: String(s.filialeNom || code),
              devise: String(s.currencyCode || ""),
            });
          }
        }
        setGroupes(
          [...byGroupe.values()].map((g) => ({
            id: g.id,
            name: g.name,
            description: g.description,
            filiales: [...g.filiales.values()],
          })),
        );
      })
      .catch(() => {
        if (!annule) setGroupes([]);
      })
      .finally(() => {
        if (!annule) setChargement(false);
      });
    return () => {
      annule = true;
    };
  }, []);

  // Purge un ancien périmètre mock KP résiduel en session.
  useEffect(() => {
    const courant = getAdminScope();
    if (courant.groupId === "kp-group" || courant.groupId === "kp-property") {
      setAdminScope(null, null);
    }
  }, []);

  useEffect(() => {
    if (chargement || groupes.length === 0) return;
    const courant = getAdminScope();
    const groupe =
      groupes.find((g) => g.id === courant.groupId) || groupes[0] || null;
    if (!groupe) {
      if (courant.groupId) setAdminScope(null, null);
      return;
    }
    const filiale =
      groupe.filiales.find((f) => f.code === courant.filialeCode) ||
      groupe.filiales[0] ||
      null;
    if (
      courant.groupId !== groupe.id ||
      courant.filialeCode !== (filiale?.code || "")
    ) {
      setAdminScope(groupe, filiale);
    }
  }, [chargement, groupes, scope.groupId, scope.filialeCode]);

  const groupeCourant = useMemo(
    () => groupes.find((g) => g.id === scope.groupId) || null,
    [groupes, scope.groupId],
  );

  return {
    scope,
    groupes,
    filiales: groupeCourant?.filiales || [],
    chargement,
  };
}
