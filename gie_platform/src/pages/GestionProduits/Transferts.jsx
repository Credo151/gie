import React, { useMemo, useState } from "react";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import TablePagination from "../../components/ui/TablePagination";
import "../../styles/produits.css";

function formatMovementDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const SAMPLE_STOCK_MOVEMENTS = [
  {
    id: "m1",
    at: "2025-10-06T14:32:00",
    ref: "MOV-2025-0012",
    product: "Ordinateur Lenovo V15",
    movementType: "Transfert",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 12,
    status: "Actif",
  },
  {
    id: "m2",
    at: "2025-10-06T15:00:00",
    ref: "MOV-2025-0013",
    product: "Imprimante HP LaserJet Pro",
    movementType: "Acquisition",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 5,
    status: "Actif",
  },
  {
    id: "m3",
    at: "2025-10-06T15:30:00",
    ref: "MOV-2025-0014",
    product: "Serveur Dell PowerEdge R740",
    movementType: "Transfert",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 3,
    status: "Actif",
  },
  {
    id: "m4",
    at: "2025-10-06T16:00:00",
    ref: "MOV-2025-0015",
    product: 'Écran Samsung 27"',
    movementType: "Acquisition",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 10,
    status: "Actif",
  },
  {
    id: "m5",
    at: "2025-10-06T16:30:00",
    ref: "MOV-2025-0016",
    product: "Clavier Logitech K280e",
    movementType: "Transfert",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 20,
    status: "Actif",
  },
  {
    id: "m7",
    at: "2025-10-06T17:30:00",
    ref: "MOV-2025-0018",
    product: "Souris sans fil Logitech M185",
    movementType: "Transfert",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 15,
    status: "Actif",
  },
  {
    id: "m8",
    at: "2025-10-06T18:00:00",
    ref: "MOV-2025-0019",
    product: "Switch réseau Cisco 24 ports",
    movementType: "Acquisition",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 8,
    status: "Actif",
  },
  {
    id: "m9",
    at: "2025-10-06T18:30:00",
    ref: "MOV-2025-0020",
    product: "Baie de brassage 42U",
    movementType: "Transfert",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 6,
    status: "Actif",
  },
  {
    id: "m10",
    at: "2025-10-06T19:00:00",
    ref: "MOV-2025-0021",
    product: "Onduleur APC 1500VA",
    movementType: "Acquisition",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 4,
    status: "Actif",
  },
  {
    id: "m11",
    at: "2025-10-06T19:30:00",
    ref: "MOV-2025-0022",
    product: "Câble RJ45 Cat6 (rouleau 305m)",
    movementType: "Transfert",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 25,
    status: "Actif",
  },
  {
    id: "m12",
    at: "2025-10-06T20:00:00",
    ref: "MOV-2025-0023",
    product: "Webcam Logitech C920",
    movementType: "Acquisition",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 2,
    status: "Actif",
  },
  {
    id: "m6",
    at: "2025-10-06T17:00:00",
    ref: "MOV-2025-0017",
    product: "Disque SSD Samsung 1 To",
    movementType: "Acquisition",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 30,
    status: "Actif",
  },
  {
    id: "m13",
    at: "2025-10-07T09:15:00",
    ref: "MOV-2025-0024",
    product: "Routeur Wi‑Fi TP-Link Archer AX55",
    movementType: "Transfert",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 7,
    status: "Actif",
  },
  {
    id: "m14",
    at: "2025-10-07T10:00:00",
    ref: "MOV-2025-0025",
    product: "Casque Jabra Evolve 40",
    movementType: "Acquisition",
    fromLoc: "Entrepôt Cotonou",
    toLoc: "Entrepôt Abidjan",
    quantity: 9,
    status: "Actif",
  },
];

function sortMovements(list) {
  return [...list].sort((a, b) => new Date(b.at) - new Date(a.at));
}

/** Interprète une date exportée en fr-FR (ex. 06/10/25 14:32) ou une chaîne ISO. */
function parseImportedDateTime(raw) {
  if (raw == null || raw === "") return new Date().toISOString();
  const s = String(raw).trim();
  if (s.includes("T") && !s.includes(" ")) {
    const iso = new Date(s);
    return Number.isNaN(iso.getTime())
      ? new Date().toISOString()
      : iso.toISOString();
  }
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{2,4})[,\s]+(\d{1,2}):(\d{2})$/);
  if (m) {
    const [, day, month, yRaw, hour, minute] = m;
    const year = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    const dt = new Date(
      `${year}-${month}-${day}T${hour.padStart(2, "0")}:${minute}:00`,
    );
    return Number.isNaN(dt.getTime())
      ? new Date().toISOString()
      : dt.toISOString();
  }
  const fallback = new Date(s);
  return Number.isNaN(fallback.getTime())
    ? new Date().toISOString()
    : fallback.toISOString();
}

function movementToExportRow(m) {
  return {
    "Date et heure": formatMovementDate(m.at),
    Référence: m.ref,
    Produit: m.product,
    "Type de mouvement": m.movementType,
    De: m.fromLoc,
    Vers: m.toLoc,
    Quantité: m.quantity,
    Statut: m.status,
  };
}

export default function Transferts() {
  const [items, setItems] = useState(() =>
    sortMovements(SAMPLE_STOCK_MOVEMENTS),
  );
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const exportData = useMemo(() => items.map(movementToExportRow), [items]);

  const handleImport = (rows) => {
    if (!rows || !rows.length) return;
    const parsed = rows.map((r, idx) => {
      const rawDate =
        r.at ||
        r.date ||
        r["Date et heure"] ||
        r["Date & Heure"] ||
        r["Date & heure"] ||
        "";
      const at = parseImportedDateTime(rawDate);
      const ref =
        r.ref || r.Référence || r.reference || `MOV-IMP-${Date.now()}-${idx}`;
      const product = r.product || r.Produit || `Produit import ${idx + 1}`;
      const movementType =
        r.movementType || r["Type de mouvement"] || r.type || "Transfert";
      const fromLoc = r.fromLoc || r.De || r.de || r.source || "—";
      const toLoc = r.toLoc || r.Vers || r.vers || r.destination || "—";
      const quantity = Number(r.quantity || r.Quantité || r.qty || 0);
      const status = r.status || r.Statut || "Actif";
      return {
        id: `imp-${Date.now()}-${idx}`,
        at,
        ref,
        product,
        movementType,
        fromLoc,
        toLoc,
        quantity: Number.isFinite(quantity) ? quantity : 0,
        status,
      };
    });
    setItems((prev) => sortMovements([...parsed, ...prev]));
    setPage(1);
  };

  return (
    <div style={{ padding: 20 }}>
      <ListPageHeader
        breadcrumb={
          <>
            Gestion produits /{" "}
            <span style={{ color: "var(--brand-primary, #2563EB)" }}>Transferts</span>
          </>
        }
        title="Mouvements de stock"
        actions={
          <>
            <ExporterButton
              data={exportData}
              filename="mouvements-stock-export.csv"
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
              onClick={() =>
                window.alert(
                  "Nouveau transfert : à brancher sur le formulaire / API.",
                )
              }
            >
              <PlusIcon />
              <span> Nouveau transfert </span>
            </button>
          </>
        }
      />

      <div
        style={{
          background: "#fff",
          borderRadius: 12,
          padding: 0,
          overflow: "hidden",
          border: "1px solid rgba(0,0,0,0.04)",
        }}
      >
        <table className="products-table categories-table entrepots-table transferts-table">
          <colgroup>
            <col style={{ width: 130 }} />
            <col style={{ width: 130 }} />
            <col style={{ width: 260 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 88 }} />
            <col style={{ width: 100 }} />
            <col style={{ width: 86 }} />
          </colgroup>
          <thead>
            <tr className="categories-thead">
              <th>Date &amp; Heure</th>
              <th>Référence</th>
              <th>Produit</th>
              <th>Type de mouvement</th>
              <th>De</th>
              <th>Vers</th>
              <th>Quantité</th>
              <th>Statut</th>
              <th style={{ textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((row) => (
              <tr key={row.id} className="categories-row">
                <td className="transferts-col-datetime">
                  {formatMovementDate(row.at)}
                </td>
                <td className="transferts-col-ref">{row.ref}</td>
                <td className="transferts-col-product">{row.product}</td>
                <td className="transferts-col-movement">{row.movementType}</td>
                <td className="transferts-col-loc">{row.fromLoc}</td>
                <td className="transferts-col-loc">{row.toLoc}</td>
                <td>{row.quantity}</td>
                <td className="categories-col-statut">
                  <StatusPill status={row.status} />
                </td>
                <td className="categories-col-actions">
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                  >
                    <RowActionsMenu
                      open={menuOpenId === row.id}
                      onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
                      items={[
                        { key: "view", label: "Voir détails", icon: "eye" },
                        { key: "edit", label: "Modifier", icon: "edit" },
                        {
                          key: "delete",
                          label: "Supprimer",
                          icon: "trash",
                          danger: true,
                        },
                      ]}
                      onAction={(key) => {
                        if (key === "view")
                          window.alert(
                            `Détails du mouvement (démo) : ${row.ref}`,
                          );
                        else if (key === "edit")
                          window.alert(`Édition (démo) : ${row.ref}`);
                        else if (key === "delete")
                          window.alert(`Suppression (à brancher) : ${row.ref}`);
                      }}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ padding: "12px 12px 14px" }}>
          <TablePagination
            page={page}
            pageCount={pageCount}
            totalItems={items.length}
            perPage={perPage}
            onPageChange={setPage}
            formatRange={(from, to, total) =>
              `Affichage ${from} - ${to} sur ${total} mouvements`
            }
          />
        </div>
      </div>
    </div>
  );
}
