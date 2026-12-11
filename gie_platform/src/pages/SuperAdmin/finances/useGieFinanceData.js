import { useEffect, useMemo, useState } from "react";
import { getCompanies, getPlatformStats } from "../../../services/companiesService";
import { buildGieFinanceDemo } from "./gieFinanceDemo";

/** Charge le parc réel puis construit le jeu finances GIE (démo enrichie). */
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
          stats?.withQuitus ??
          list.filter((c) => c.withQuitus).length;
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
        setParc({});
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const data = useMemo(
    () => (parc == null ? null : buildGieFinanceDemo(parc)),
    [parc],
  );

  return { data, loading, error };
}
