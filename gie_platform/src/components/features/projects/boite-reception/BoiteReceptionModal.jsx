import React, { useCallback, useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../../ui/SurfaceModal";
import { getInboxThreads } from "../../../../services/projectMessagesService";
import InboxSidebar from "./InboxSidebar";
import ProjectChatPanel from "./ProjectChatPanel";
import "../../../../styles/projet-boite-reception.css";

const THREADS_REFRESH_MS = 8000;

/**
 * Messagerie des projets : un fil par projet, partagé par tous les membres du staff
 * qui ont accès au module Projets. `projectId` ouvre directement le fil du projet.
 */
export default function BoiteReceptionModal({ open, onClose, projectId = null }) {
  const [threads, setThreads] = useState([]);
  const [filter, setFilter] = useState("en_cours");
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadThreads = useCallback(async () => {
    try {
      setThreads(await getInboxThreads());
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // À l'ouverture : le fil du projet courant (dans son onglet), sinon le premier de la liste.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    setSelectedId(projectId != null ? Number(projectId) : null);
    setFilter("en_cours");

    getInboxThreads()
      .then((list) => {
        if (cancelled) return;
        setThreads(list);
        const current = list.find((t) => t.id === Number(projectId));
        if (current?.closed) setFilter("termine");
        setError("");
      })
      .catch((err) => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));

    const timer = setInterval(loadThreads, THREADS_REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [open, projectId, loadThreads]);

  const visibleThreads = useMemo(
    () => threads.filter((t) => (filter === "termine" ? t.closed : !t.closed)),
    [threads, filter],
  );

  const selectedThread = useMemo(
    () =>
      visibleThreads.find((t) => t.id === selectedId) || visibleThreads[0] || null,
    [visibleThreads, selectedId],
  );

  const handleFilterChange = (next) => {
    setFilter(next);
    setSelectedId(null);
  };

  if (!open) return null;

  return (
    <SurfaceModal
      open={open}
      onClose={onClose}
      className="boite-reception-modal"
      ariaLabel="Boîte de réception"
    >
      <div className="boite-reception">
        <InboxSidebar
          threads={visibleThreads}
          loading={loading}
          error={error}
          filter={filter}
          onFilterChange={handleFilterChange}
          selectedThreadId={selectedThread?.id ?? null}
          onSelectThread={setSelectedId}
          onBack={onClose}
        />
        <ProjectChatPanel
          thread={selectedThread}
          onActivity={loadThreads}
        />
      </div>
    </SurfaceModal>
  );
}
