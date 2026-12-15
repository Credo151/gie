import { useEffect, useMemo, useState } from "react";
import { getCompanies, getPlatformStats } from "../../../services/companiesService";
import { buildGieFinanceData } from "./buildGieFinanceData";

/** Charge le parc réel et construit la vue finances (zéro si aucune donnée). */
export default function useGieFinanceData() {
  const [parc, setParc] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    Promise.all([
      getPlatformStats().catch(() => null),
      getCompanies({ topLevel: true }).catch(() => []),
    ])
      .then(([stats, companies]) => {
        if (cancelled) return;
        const list = Array.isArray(companies) ? companies : [];
        const avecQuitus =
          stats?.withQuitus ?? list.filter((c) => c.withQuitus).length;
        setParc({
          companies: stats?.companies ?? list.length,
          activeCompanies:
            stats?.activeCompanies ??
            list.filter((c) => c.status === "active").length,
          withQuitus: avecQuitus,
          pendingApplications: stats?.pendingApplications ?? 0,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || "Impossible de charger le parc");
        setParc({
          companies: 0,
          activeCompanies: 0,
          withQuitus: 0,
          pendingApplications: 0,
        });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const data = useMemo(
    () => (parc == null ? null : buildGieFinanceData(parc)),
    [parc],
  );

  return { data, loading, error };
}
