import React, { useEffect, useMemo, useState } from "react";
import authService from "../../services/authService";
import { getBulletins } from "../../services/paieService";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import BulletinPaiePreviewModal from "../../components/features/ressources-humaines/BulletinPaiePreviewModal";
import { downloadBulletinPaiePdf } from "../../utils/bulletinPaiePdf";
import { buildEmployeeBulletinsTableColumns } from "./employeeBulletinsTableColumns";

export default function MesBulletinsRh() {
  const user = authService.getUser();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [previewBulletin, setPreviewBulletin] = useState(null);

  useEffect(() => {
    if (!user?.employeeId) {
      setLoading(false);
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const list = await getBulletins({
          employeId: user.employeeId,
          disponibleOnly: true,
        });
        if (!cancelled) setItems(list);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.employeeId]);

  const columns = useMemo(
    () =>
      buildEmployeeBulletinsTableColumns({
        onView: (row) => setPreviewBulletin(row),
        onDownload: (row) => downloadBulletinPaiePdf(row),
      }),
    [],
  );

  return (
    <div className="employee-page employee-page--admin rh-liste-paie rh-liste-paie--portal">
      <BulletinPaiePreviewModal
        open={Boolean(previewBulletin)}
        bulletin={previewBulletin}
        onClose={() => setPreviewBulletin(null)}
      />

      <header className="employee-page__head">
        <h1>Mes bulletins de paie</h1>
        <p className="employee-page__intro">
          Consultez et téléchargez vos fiches de paie disponibles.
        </p>
      </header>

      {loading ? (
        <p className="employee-page-loading">Chargement…</p>
      ) : items.length === 0 ? (
        <div className="employee-empty">
          <p>Aucun bulletin disponible pour le moment.</p>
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
