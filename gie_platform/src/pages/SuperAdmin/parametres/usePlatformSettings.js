import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getPlatformSettings,
  updatePlatformSettings,
} from "../../../services/adminPlatformService";
import {
  DEFAULT_KPPAY,
  getKppayConfig,
  updateKppayConfig,
} from "../../../services/kppayService";
import { PASSERELLE_HEBERGEE } from "../../../utils/invoicePayment";
import { DEFAULT_EXTRAS, mergeExtras } from "./settingsConfig";

const EMPTY_SETTINGS = {
  platformName: "",
  supportEmail: "",
  defaultModules: ["rh"],
  extras: DEFAULT_EXTRAS,
};

function normalizeSettings(data, fallback = EMPTY_SETTINGS) {
  return {
    platformName: data?.platformName ?? fallback.platformName,
    supportEmail: data?.supportEmail ?? fallback.supportEmail,
    defaultModules:
      Array.isArray(data?.defaultModules) && data.defaultModules.length
        ? data.defaultModules
        : fallback.defaultModules,
    extras: mergeExtras(data?.extras),
  };
}

export default function usePlatformSettings() {
  const [settings, setSettings] = useState(EMPTY_SETTINGS);
  const [savedSettings, setSavedSettings] = useState(EMPTY_SETTINGS);
  const [updatedAt, setUpdatedAt] = useState(null);
  const [kppay, setKppay] = useState(DEFAULT_KPPAY);
  const [savedKppay, setSavedKppay] = useState(DEFAULT_KPPAY);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingKppay, setSavingKppay] = useState(false);
  const [status, setStatus] = useState(null);
  const [kppayStatus, setKppayStatus] = useState(null);

  useEffect(() => {
    Promise.all([getPlatformSettings(), getKppayConfig().catch(() => null)])
      .then(([data, gateway]) => {
        const next = normalizeSettings(data);
        const gw = data.kppay || gateway || DEFAULT_KPPAY;
        setSettings(next);
        setSavedSettings(next);
        setUpdatedAt(data.updatedAt);
        setKppay(gw);
        setSavedKppay(gw);
      })
      .catch(() => setLoadError("Impossible de charger les paramètres."))
      .finally(() => setLoading(false));
  }, []);

  const isDirty = useMemo(
    () => JSON.stringify(settings) !== JSON.stringify(savedSettings),
    [settings, savedSettings],
  );
  const isKppayDirty = useMemo(
    () => JSON.stringify(kppay) !== JSON.stringify(savedKppay),
    [kppay, savedKppay],
  );

  const setField = useCallback((key, value) => {
    setStatus(null);
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  const setExtra = useCallback((key, value) => {
    setStatus(null);
    setSettings((prev) => ({ ...prev, extras: { ...prev.extras, [key]: value } }));
  }, []);

  const toggleModule = useCallback((key) => {
    setStatus(null);
    setSettings((prev) => {
      const list = prev.defaultModules;
      if (list.includes(key)) {
        if (list.length <= 1) return prev;
        return { ...prev, defaultModules: list.filter((m) => m !== key) };
      }
      return { ...prev, defaultModules: [...list, key] };
    });
  }, []);

  const setKppayField = useCallback((key, value) => {
    setKppayStatus(null);
    setKppay((prev) => {
      const next = { ...prev, [key]: value };
      if (
        key === "hebergement" &&
        value === PASSERELLE_HEBERGEE &&
        !String(prev.lienBase || "").trim()
      ) {
        next.lienBase = DEFAULT_KPPAY.lienBase;
      }
      return next;
    });
  }, []);

  const save = useCallback(async () => {
    setSaving(true);
    setStatus(null);
    try {
      const updated = await updatePlatformSettings(settings);
      const next = normalizeSettings(updated, settings);
      setSettings(next);
      setSavedSettings(next);
      setUpdatedAt(updated.updatedAt);
      setStatus({ type: "success", text: "Paramètres enregistrés." });
    } catch (err) {
      setStatus({ type: "error", text: err.message || "Erreur lors de l'enregistrement." });
    } finally {
      setSaving(false);
    }
  }, [settings]);

  const reset = useCallback(() => {
    setSettings(savedSettings);
    setStatus(null);
  }, [savedSettings]);

  const saveKppay = useCallback(async () => {
    setSavingKppay(true);
    setKppayStatus(null);
    try {
      const saved = await updateKppayConfig(kppay);
      setKppay(saved);
      setSavedKppay(saved);
      setKppayStatus({ type: "success", text: "Passerelle KPPAY enregistrée." });
    } catch (err) {
      setKppayStatus({
        type: "error",
        text: err.message || "Impossible d’enregistrer KPPAY.",
      });
    } finally {
      setSavingKppay(false);
    }
  }, [kppay]);

  const resetKppay = useCallback(() => {
    setKppay(savedKppay);
    setKppayStatus(null);
  }, [savedKppay]);

  return {
    loading,
    loadError,
    settings,
    savedSettings,
    updatedAt,
    isDirty,
    saving,
    status,
    setField,
    setExtra,
    toggleModule,
    save,
    reset,
    kppay,
    savedKppay,
    isKppayDirty,
    savingKppay,
    kppayStatus,
    setKppayField,
    saveKppay,
    resetKppay,
  };
}
