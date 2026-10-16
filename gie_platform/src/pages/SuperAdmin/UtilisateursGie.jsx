import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ADMIN_BASE } from "../../constants/routes";
import {
  GIE_ASSIGNABLE_ROLES,
  GIE_ROLE_LABELS,
} from "../../constants/platformRoles";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import ConfirmDangerModal from "../../components/ui/ConfirmDangerModal";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import PlusIcon from "../../components/icons/PlusIcon";
import authService from "../../services/authService";
import {
  deleteGieUser,
  getGieUsers,
  updateGieUserStatus,
} from "../../services/adminPlatformService";
import { isStrictSuperAdmin } from "../../utils/authRedirect";

function formatDate(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function UtilisateursGie() {
  const navigate = useNavigate();
  const currentUser = authService.getUser();
  const canManage = isStrictSuperAdmin(currentUser);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recherche, setRecherche] = useState("");
  const [filtreRole, setFiltreRole] = useState("");
  const [menuOpenId, setMenuOpenId] = useState(null);
  const [error, setError] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);

  const reload = useCallback(() => {
    setLoading(true);
    getGieUsers()
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const filtered = useMemo(() => {
    let list = items;
    const q = recherche.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (u) =>
          u.fullName?.toLowerCase().includes(q) ||
          u.username?.toLowerCase().includes(q) ||
          u.email?.toLowerCase().includes(q),
      );
    }
    if (filtreRole) {
      list = list.filter((u) => u.role === filtreRole);
    }
    return list;
  }, [items, recherche, filtreRole]);

  const handleAction = useCallback(
    async (key, row) => {
      setError("");
      if (key === "detail") {
        navigate(`${ADMIN_BASE}/utilisateurs-gie/${row.id}`);
        return;
      }
      if (key === "edit") {
        navigate(`${ADMIN_BASE}/utilisateurs-gie/${row.id}/modifier`);
        return;
      }
      if (key === "activate" || key === "disable") {
        try {
          const updated = await updateGieUserStatus(
            row.id,
            key === "activate" ? "active" : "disabled",
          );
          setItems((prev) =>
            prev.map((u) => (String(u.id) === String(row.id) ? updated : u)),
          );
        } catch (err) {
          setError(err.message || "Impossible de changer le statut.");
        }
        return;
      }
      if (key === "delete") {
        setPendingDelete(row);
      }
    },
    [navigate],
  );

  const confirmDelete = async () => {
    if (!pendingDelete || !canManage) return;
    try {
      await deleteGieUser(pendingDelete.id);
      setPendingDelete(null);
      reload();
    } catch (err) {
      setError(err.message || "Suppression impossible");
      setPendingDelete(null);
    }
  };

  const columns = useMemo(
    () => [
      {
        key: "fullName",
        header: "Nom",
        render: (row) => (
          <div>
            <strong>{row.fullName || row.username}</strong>
            <span className="admin-company-slug">{row.username}</span>
          </div>
        ),
      },
      {
        key: "email",
        header: "E-mail",
        render: (row) => row.email || "—",
      },
      {
        key: "role",
        header: "Rôle",
        render: (row) => (
          <span className={`admin-gie-role admin-gie-role--${row.role}`}>
            {GIE_ROLE_LABELS[row.role] || row.roleLabel || row.role}
          </span>
        ),
      },
      {
        key: "status",
        header: "Statut",
        render: (row) => (
          <StatusPill
            status={row.status === "active" ? "Actif" : "Désactivé"}
            tone={row.status === "active" ? "active" : "inactive"}
          />
        ),
      },
      {
        key: "createdAt",
        header: "Créé le",
        render: (row) => formatDate(row.createdAt),
      },
      {
        key: "actions",
        header: "Actions",
        align: "center",
        headerClassName: "categories-col-actions",
        cellClassName: "categories-col-actions",
        render: (row) => {
          const isActive = row.status !== "disabled";
          const isSelf = String(row.id) === String(currentUser?.id);
          return (
            <div
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              <RowActionsMenu
                variant="crm"
                open={menuOpenId === row.id}
                onOpenChange={(open) =>
                  setMenuOpenId(open ? row.id : null)
                }
                items={[
                  { key: "detail", label: "Détails", icon: "eye" },
                  ...(canManage
                    ? [
                        { key: "edit", label: "Modifier", icon: "edit" },
                        isActive
                          ? {
                              key: "disable",
                              label: "Désactiver",
                              icon: "refresh",
                              disabled: isSelf,
                            }
                          : {
                              key: "activate",
                              label: "Activer",
                              icon: "refresh",
                            },
                        {
                          key: "delete",
                          label: "Supprimer",
                          icon: "trash",
                          danger: true,
                          disabled: isSelf,
                        },
                      ]
                    : []),
                ]}
                onAction={(key) => {
                  setMenuOpenId(null);
                  handleAction(key, row);
                }}
              />
            </div>
          );
        },
      },
    ],
    [canManage, currentUser?.id, menuOpenId, handleAction],
  );

  return (
    <div className="admin-page admin-utilisateurs-gie">
      <ConfirmDangerModal
        open={Boolean(pendingDelete)}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDelete}
        title="Supprimer cet utilisateur ?"
        message={
          pendingDelete
            ? `Le compte « ${pendingDelete.fullName || pendingDelete.username} » sera définitivement retiré.`
            : ""
        }
        confirmLabel="Supprimer"
      />

      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Utilisateurs et Rôles", current: true },
            ]}
          />
        }
        title="Utilisateurs et Rôles"
        actions={
          canManage ? (
            <Link
              to={`${ADMIN_BASE}/utilisateurs-gie/new`}
              className="btn-primary"
            >
              <PlusIcon />
              <span> Nouvel utilisateur </span>
            </Link>
          ) : null
        }
      />

      {!canManage ? (
        <p className="admin-page__note">
          Seul un super-administrateur peut créer ou supprimer des comptes
          staff.
        </p>
      ) : null}

      {error ? (
        <p className="admin-inline-error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="admin-filters">
        <label className="admin-filter admin-filter--wide">
          <span>Recherche</span>
          <input
            type="search"
            className="crm-input"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Nom ou identifiant…"
          />
        </label>
        <label className="admin-filter">
          <span>Rôle</span>
          <select
            className="crm-select"
            value={filtreRole}
            onChange={(e) => setFiltreRole(e.target.value)}
          >
            <option value="">Tous les rôles</option>
            {GIE_ASSIGNABLE_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : filtered.length === 0 ? (
        <div className="admin-empty-state">
          <p>Aucun utilisateur de la plateforme trouvé.</p>
        </div>
      ) : (
        <ZebraDataTable
          columns={columns}
          rows={filtered}
          getRowKey={(row) => row.id}
        />
      )}
    </div>
  );
}
