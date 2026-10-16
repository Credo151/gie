import { useEffect } from "react";
import authService from "../services/authService";
import { autoGenerateIfDue } from "../services/paieService";

const STAFF_ROLES = new Set(["company_admin", "admin", "rh_manager"]);

/** Déclenche la génération auto côté API pour le staff RH connecté. */
export default function RhDataBootstrap() {
  useEffect(() => {
    const user = authService.getUser();
    if (!user || !STAFF_ROLES.has(user.role)) return;
    autoGenerateIfDue().catch(() => {});
  }, []);

  return null;
}
