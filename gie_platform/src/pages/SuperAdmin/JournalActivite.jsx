import React, { useEffect, useState } from "react";
import { ADMIN_BASE } from "../../constants/routes";
import ListPageHeader from "../../components/ui/ListPageHeader";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import { getActivityLog } from "../../services/adminPlatformService";
import { buildAdminActivityTableColumns } from "./adminActivityTableColumns";

export default function JournalActivite() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getActivityLog(50)
      .then((data) => setItems(Array.isArray(data) ? data : []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const columns = buildAdminActivityTableColumns();

  return (
    <div className="admin-page admin-journal">
      <ListPageHeader
        className="admin-page-header"
        breadcrumb={
          <BreadcrumbTrail
            items={[
              { label: "Administration GIE", to: ADMIN_BASE },
              { label: "Journal d'activité", current: true },
            ]}
          />
        }
        title="Journal d'activité"
      />

      {loading ? (
        <p className="admin-loading">Chargement…</p>
      ) : items.length === 0 ? (
        <div className="admin-empty-state">
          <p>Aucune activité enregistrée pour le moment.</p>
        </div>
      ) : (
        <ZebraDataTable
          columns={columns}
          rows={items}
          getRowKey={(row) => row.id}
        />
      )}
    </div>
  );
}
