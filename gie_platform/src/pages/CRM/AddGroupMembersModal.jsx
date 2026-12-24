import React, { useEffect, useMemo, useState } from "react";
import SurfaceModal from "../../components/ui/SurfaceModal";
import EmptyState, { ListSkeleton } from "../../components/ui/EmptyState";
import { mergeAllClientsForInvoice } from "../../services/unifiedClientRegistry";

/**
 * Sélection multi-clients pour rattacher au groupe courant.
 */
export default function AddGroupMembersModal({
  open,
  onClose,
  onConfirm,
  memberIds = [],
  groupName = "",
}) {
  const [clients, setClients] = useState([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const memberSet = useMemo(
    () => new Set((memberIds || []).map(String)),
    [memberIds],
  );

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelected(new Set());
    setError("");
    setLoading(true);
    mergeAllClientsForInvoice()
      .then((list) => setClients(Array.isArray(list) ? list : []))
      .catch(() => setClients([]))
      .finally(() => setLoading(false));
  }, [open]);

  const available = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients
      .filter((c) => !memberSet.has(String(c.id)))
      .filter((c) => {
        if (!q) return true;
        return (
          String(c.nom || "").toLowerCase().includes(q) ||
          String(c.email || "").toLowerCase().includes(q) ||
          String(c.telephone || "").toLowerCase().includes(q)
        );
      });
  }, [clients, memberSet, query]);

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(String(id))) next.delete(String(id));
      else next.add(String(id));
      return next;
    });
  };

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selected.size) {
      setError("Sélectionnez au moins un client.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onConfirm([...selected]);
      onClose();
    } catch (err) {
      setError(err?.message || "Impossible d'ajouter les clients.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SurfaceModal open={open} onClose={onClose} ariaLabel="Ajouter des clients au groupe">
      <div className="products-modal-header">
        <h3 className="products-modal-title">
          Ajouter au groupe{groupName ? ` « ${groupName} »` : ""}
        </h3>
        <button type="button" className="products-modal-close" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      <form className="product-edit-form" onSubmit={handleSubmit}>
        <label className="product-edit-field product-edit-field--full">
          <span>Rechercher un client</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom, email, téléphone…"
            autoFocus
          />
        </label>
        <div
          className="crm-add-members-list"
          style={{
            maxHeight: 280,
            overflow: "auto",
            border: "1px solid #e8e2dc",
            borderRadius: 8,
            padding: 8,
          }}
        >
          {loading ? (
            <ListSkeleton rows={4} />
          ) : available.length === 0 ? (
            <EmptyState
              compact
              icon="users"
              title="Aucun client disponible"
              hint="Tous vos clients font déjà partie de ce groupe, ou aucun client n'est encore enregistré."
            />
          ) : (
            available.map((c) => {
              const id = String(c.id);
              const checked = selected.has(id);
              return (
                <label
                  key={id}
                  style={{
                    display: "flex",
                    gap: 10,
                    alignItems: "flex-start",
                    padding: "8px 6px",
                    cursor: "pointer",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(id)}
                  />
                  <span>
                    <strong>{c.nom}</strong>
                    <br />
                    <span style={{ color: "#5c534d", fontSize: 13 }}>
                      {[c.email, c.telephone].filter(Boolean).join(" · ") || "—"}
                    </span>
                  </span>
                </label>
              );
            })
          )}
        </div>
        {error ? (
          <p className="admin-feedback" style={{ color: "#ed3c14" }}>
            {error}
          </p>
        ) : null}
        <div className="product-edit-actions">
          <button type="button" className="btn-outline" onClick={onClose} disabled={saving}>
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={saving || !selected.size}>
            {saving ? "Ajout…" : `Ajouter (${selected.size})`}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
