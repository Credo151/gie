import React, { useCallback, useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../../ui/SurfaceModal";
import { getInboxThreads } from "../../../../services/projectMessagesService";
import InboxSidebar from "./InboxSidebar";
import ProjectChatPanel from "./ProjectChatPanel";
import "../../../../styles/projet-boite-reception.css";

const THREADS_REFRESH_MS = 8000;

/**
 * Messagerie des projets : un fil par projet, partagé par tous les membres du staff
 * qui ont accès au module Projets. Avec `projectId`, seul le fil de ce projet est affiché.
 * `api` (portail employé) : { getThreads, getMessages, send, markRead }.
 */
export default function BoiteReceptionModal({ open, onClose, projectId = null, api = null }) {
  const getThreads = api?.getThreads || getInboxThreads;
  const [threads, setThreads] = useState([]);
  const [filter, setFilter] = useState("en_cours");
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadThreads = useCallback(async () => {
    try {
      setThreads(await getThreads());
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [getThreads]);

  // À l'ouverture : le fil du projet courant (dans son onglet), sinon le premier de la liste.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoading(true);
    setSelectedId(projectId != null ? Number(projectId) : null);
    setFilter("en_cours");

    getThreads()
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
  }, [open, projectId, loadThreads, getThreads]);

  const visibleThreads = useMemo(() => {
    if (projectId != null) return threads.filter((t) => t.id === Number(projectId));
    return threads.filter((t) => (filter === "termine" ? t.closed : !t.closed));
  }, [threads, filter, projectId]);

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
          showTabs={projectId == null}
        />
        <ProjectChatPanel
          thread={selectedThread}
          onActivity={loadThreads}
          {...(api ? { api } : {})}
        />
      </div>
    </SurfaceModal>
  );
}
