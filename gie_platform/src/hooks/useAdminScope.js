import { useSyncExternalStore } from "react";
import {
  getAdminScope,
  subscribeAdminScope,
} from "../services/adminScopeContext";

/** Périmètre (groupe / filiale) choisi par le super-admin dans la topbar. */
export default function useAdminScope() {
  return useSyncExternalStore(subscribeAdminScope, getAdminScope, getAdminScope);
}
