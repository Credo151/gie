import { useEffect, useMemo, useState } from "react";
import { listSocietesQuitusPourLien } from "../services/quitusLinkService";

/** Une seule lecture des sociétés Quitus pour toute l'application. */
let societesPromise = null;
function chargerSocietes() {
  if (!societesPromise) {
    societesPromise = listSocietesQuitusPourLien().catch(() => {
      societesPromise = null;
      return [];
    });
  }
  return societesPromise;
}

/**
 * Sociétés Quitus du périmètre (groupe + filiale) choisi par le super-admin.
 * @param {{ groupId: string, filialeCode: string }} scope
 */
export default function useAdminScopeSocietes(scope) {
  const [societes, setSocietes] = useState(null);

  useEffect(() => {
    let annule = false;
    chargerSocietes().then((liste) => {
      if (!annule) setSocietes(Array.isArray(liste) ? liste : []);
    });
    return () => {
      annule = true;
    };
  }, []);

  const correspondantes = useMemo(
    () =>
      (societes || []).filter(
        (s) =>
          String(s.groupeId) === scope.groupId &&
          String(s.filialeCode) === scope.filialeCode,
      ),
    [societes, scope.groupId, scope.filialeCode],
  );

  return { societes: correspondantes, chargement: societes === null };
}
