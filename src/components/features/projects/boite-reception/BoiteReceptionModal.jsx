import React, { useMemo, useState } from "react";
import SurfaceModal from "../../../ui/SurfaceModal";
import { getChatMessages, getInboxThreads, getThreadById } from "../../../../mocks/projetInboxSample";
import InboxSidebar from "./InboxSidebar";
import ProjectChatPanel from "./ProjectChatPanel";
import "../../../../styles/projet-boite-reception.css";

export default function BoiteReceptionModal({ open, onClose }) {
  const [filter, setFilter] = useState("en_cours");
  const [selectedThreadId, setSelectedThreadId] = useState("thread-invision");

  const threads = useMemo(() => getInboxThreads(filter), [filter]);
  const selectedThread = useMemo(
    () => getThreadById(selectedThreadId),
    [selectedThreadId]
  );
  const messages = useMemo(() => getChatMessages(selectedThreadId), [selectedThreadId]);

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
          threads={threads}
          filter={filter}
          onFilterChange={setFilter}
          selectedThreadId={selectedThreadId}
          onSelectThread={setSelectedThreadId}
          onBack={onClose}
        />
        <ProjectChatPanel thread={selectedThread} messages={messages} />
      </div>
    </SurfaceModal>
  );
}
