import React, { useMemo, useState } from "react";
import ExporterButton from "../../../components/shared/ExporterButton";
import ImporterButton from "../../../components/shared/ImporterButton";
import PlusIcon from "../../../components/icons/PlusIcon";
import ListPageHeader from "../../../components/ui/ListPageHeader";
import ZebraDataTable from "../../../components/ui/ZebraDataTable";
import StatusPill from "../../../components/ui/StatusPill";
import RowActionsMenu from "../../../components/ui/RowActionsMenu";
import ConfirmDangerModal from "../../../components/ui/ConfirmDangerModal";
import PaiementItemModal from "./PaiementItemModal";

function nextId(prefix) {
  return `${prefix}-${Date.now()}`;
}

export default function PaiementTableTab({
  title,
  newLabel,
  exportFilename,
  exportFields,
  rows,
  onChange,
  columns,
  fields,
  nameKey,
  idPrefix,
  emptyLabel,
  mapImported,
  tableWrapClassName = "",
  deleteScopeLabel = "configuration de paiement",
  ItemModal,
  extraActions = null,
}) {
  const EditModal = ItemModal || PaiementItemModal;
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const tableColumns = useMemo(
    () => [
      ...columns,
      {
        key: "statut",
        header: "Statut",
        align: "center",
        render: (row) => (
          <StatusPill
            status={row.statut === "Actif" ? "Actif" : "Inactif"}
            tone={row.statut === "Actif" ? "active" : "inactive"}
          />
        ),
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        headerClassName: "categories-col-actions",
        cellClassName: "categories-col-actions",
        render: (row) => (
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <RowActionsMenu
              variant="crm"
              open={menuOpenId === row.id}
              onOpenChange={(open) => setMenuOpenId(open ? row.id : null)}
              items={[
                { key: "edit", label: "Modifier", icon: "edit" },
                {
                  key: "toggle",
                  label: row.statut === "Actif" ? "Désactiver" : "Activer",
                  icon: "refresh",
                },
                { key: "delete", label: "Supprimer", icon: "trash", danger: true },
              ]}
              onAction={(key) => {
                setMenuOpenId(null);
                if (key === "edit") setEditing(row);
                if (key === "toggle") {
                  onChange(
                    rows.map((item) =>
                      item.id === row.id
                        ? {
                            ...item,
                            statut: item.statut === "Actif" ? "Inactif" : "Actif",
                          }
                        : item,
                    ),
                  );
                }
                if (key === "delete") setPendingDelete(row);
              }}
            />
          </div>
        ),
      },
    ],
    [columns, menuOpenId, onChange, rows],
  );

  const handleSave = (payload) => {
    if (editing) {
      onChange(
        rows.map((item) =>
          item.id === editing.id ? { ...item, ...payload, id: editing.id } : item,
        ),
      );
      setEditing(null);
      return;
    }
    onChange([...rows, { ...payload, id: nextId(idPrefix) }]);
    setCreating(false);
  };

  const handleImport = (imported) => {
    const mapped = (imported || [])
      .map((row) => mapImported?.(row))
      .filter((row) => row && row[nameKey]);
    if (!mapped.length) return;
    onChange([
      ...rows,
      ...mapped.map((row) => ({ ...row, id: nextId(idPrefix) })),
    ]);
  };

  return (
    <>
      <ListPageHeader
        className="pp-section-header"
        actions={
          <>
            {extraActions}
            <ExporterButton
              data={rows}
              filename={exportFilename}
              fields={exportFields}
              className="btn-outline"
            >
              Exporter
            </ExporterButton>
            <ImporterButton onImport={handleImport} className="btn-outline">
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setCreating(true)}
            >
              <PlusIcon />
              <span> {newLabel} </span>
            </button>
          </>
        }
      />

      {rows.length === 0 ? (
        <div className="pp-empty-state">
          <p>{emptyLabel}</p>
          <p className="pp-empty-state__hint">
            Ajoutez un élément pour commencer la configuration.
          </p>
        </div>
      ) : (
        <div className={tableWrapClassName || undefined}>
          <ZebraDataTable
            columns={tableColumns}
            rows={rows}
            getRowKey={(row) => row.id}
          />
        </div>
      )}

      <EditModal
        open={creating || Boolean(editing)}
        title={editing ? `Modifier ${title.toLowerCase()}` : newLabel}
        fields={fields}
        initial={
          editing || {
            statut: "Actif",
          }
        }
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
        onSave={handleSave}
      />

      <ConfirmDangerModal
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          onChange(rows.filter((item) => item.id !== pendingDelete.id));
          setPendingDelete(null);
        }}
        title="Supprimer cet élément ?"
        message={
          pendingDelete
            ? `« ${pendingDelete[nameKey]} » sera retiré de la ${deleteScopeLabel}.`
            : ""
        }
        confirmLabel="Supprimer"
      />
    </>
  );
}
