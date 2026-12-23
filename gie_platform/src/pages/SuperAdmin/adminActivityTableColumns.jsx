import React from "react";

const TYPE_LABELS = {
  company_created: "Entreprise",
  company_profile_updated: "Entreprise",
  subsidiary_updated: "Entreprise",
  subsidiary_deleted: "Entreprise",
  subsidiary_modules_updated: "Entreprise",
  group_subsidiaries_synced: "Entreprise",
  account_created: "Compte",
  credentials_resent: "Compte",
  password_reset_requested: "Compte",
  password_reset: "Compte",
  application_submitted: "Inscription",
  application_approved: "Demande",
  application_rejected: "Demande",
};

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function buildAdminActivityTableColumns() {
  return [
    {
      key: "createdAt",
      header: "Date",
      render: (row) => formatDateTime(row.createdAt),
    },
    {
      key: "type",
      header: "Type",
      render: (row) => TYPE_LABELS[row.type] || row.type,
    },
    {
      key: "label",
      header: "Événement",
      render: (row) => row.label,
    },
    {
      key: "detail",
      header: "Détail",
      render: (row) => row.detail || "—",
    },
    {
      key: "actorName",
      header: "Auteur",
      cellClassName: "admin-journal-actor",
      render: (row) => row.actorName || "—",
    },
    {
      key: "ipAddress",
      header: "Adresse IP",
      cellClassName: "admin-journal-ip-cell",
      render: (row) => (
        <span className="admin-journal-ip">{row.ipAddress || "—"}</span>
      ),
    },
  ];
}
