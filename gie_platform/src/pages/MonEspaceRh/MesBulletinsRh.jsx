import React, { useEffect, useMemo, useState } from "react";
import authService from "../../services/authService";
import {
  formatBulletinMoisLabel,
  formatBulletinPeriodeRange,
  getBulletins,
} from "../../services/paieService";
import { bulletinCurrency, formatCurrency } from "../../utils/currency";
import ZebraDataTable from "../../components/ui/ZebraDataTable";
import BulletinPaiePreviewModal from "../../components/features/ressources-humaines/BulletinPaiePreviewModal";
import { downloadBulletinPaiePdf } from "../../utils/bulletinPaiePdf";
import { IconRhPaieDownload, IconRhPaieEye } from "../../components/icons/RhPaieIcons";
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
          Consultez et téléchargez vos fiches de paie validées par l&apos;administration.
        </p>
      </header>

      {loading ? (
        <p className="employee-page-loading">Chargement…</p>
      ) : items.length === 0 ? (
        <div className="employee-empty">
          <p>Aucun bulletin disponible pour le moment.</p>
        </div>
      ) : (
        <>
          <div className="employee-desktop-only">
            <ZebraDataTable
              columns={columns}
              rows={items}
              getRowKey={(row) => row.id}
            />
          </div>

          <ul className="employee-mobile-cards" aria-label="Bulletins de paie">
            {items.map((row) => (
              <li key={row.id} className="employee-mobile-card">
                <div className="employee-mobile-card__head">
                  <strong>{formatBulletinMoisLabel(row)}</strong>
                  <span>{formatCurrency(row.netAPayer, bulletinCurrency(row))}</span>
                </div>
                <p className="employee-mobile-card__meta">
                  Période {formatBulletinPeriodeRange(row)}
                </p>
                <div className="employee-mobile-card__actions">
                  <button
                    type="button"
                    className="btn-outline employee-mobile-card__btn"
                    onClick={() => setPreviewBulletin(row)}
                  >
                    <IconRhPaieEye />
                    Voir
                  </button>
                  <button
                    type="button"
                    className="btn-primary employee-mobile-card__btn"
                    onClick={() => downloadBulletinPaiePdf(row)}
                  >
                    <IconRhPaieDownload />
                    PDF
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
