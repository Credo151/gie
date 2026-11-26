import React, { useMemo, useState } from "react";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import TablePagination from "../../components/ui/TablePagination";
import "../../styles/produits.css";

/** Affiche une date au format jj/mm/aaaa (stockée en YYYY-MM-DD). */
function formatOrderDate(ymd) {
  if (!ymd) return "—";
  const part = String(ymd).split("T")[0];
  const [y, m, d] = part.split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
}

function formatFcfa(amount) {
  if (amount == null || Number.isNaN(Number(amount))) return "—";
  const n = Math.round(Number(amount));
  return `${new Intl.NumberFormat("fr-FR").format(n)} FCFA`;
}

function parseImportedOrderDate(raw) {
  if (raw == null || raw === "") {
    const t = new Date();
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }
  const s = String(raw).trim();
  const isoDay = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoDay) return `${isoDay[1]}-${isoDay[2]}-${isoDay[3]}`;
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{2,4})$/);
  if (m) {
    const [, d, mo, yRaw] = m;
    const y = yRaw.length === 2 ? `20${yRaw}` : yRaw;
    return `${y}-${mo}-${d}`;
  }
  const t = new Date(s);
  if (!Number.isNaN(t.getTime())) {
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const SAMPLE_PURCHASE_ORDERS = [
  {
    id: "bc1",
    ref: "BC-2025-001",
    supplier: "CFAO Industries",
    orderDate: "2025-10-05",
    warehouse: "Entrepôt Cotonou",
    amountFcfa: 1200000,
    status: "Actif",
  },
  {
    id: "bc2",
    ref: "BC-2025-002",
    supplier: "Nexa Solutions",
    orderDate: "2025-10-04",
    warehouse: "Entrepôt Lagos",
    amountFcfa: 845000,
    status: "Actif",
  },
  {
    id: "bc3",
    ref: "BC-2025-003",
    supplier: "TechCorp",
    orderDate: "2025-10-04",
    warehouse: "Entrepôt Accra",
    amountFcfa: 2100000,
    status: "Inactif",
  },
  {
    id: "bc4",
    ref: "BC-2025-004",
    supplier: "Distrib Afrique Ouest",
    orderDate: "2025-10-03",
    warehouse: "Entrepôt Cotonou",
    amountFcfa: 450000,
    status: "Actif",
  },
  {
    id: "bc5",
    ref: "BC-2025-005",
    supplier: "CFAO Industries",
    orderDate: "2025-10-03",
    warehouse: "Entrepôt Abidjan",
    amountFcfa: 3200000,
    status: "Actif",
  },
  {
    id: "bc6",
    ref: "BC-2025-006",
    supplier: "Global IT Supply",
    orderDate: "2025-10-02",
    warehouse: "Entrepôt Dakar",
    amountFcfa: 980000,
    status: "Inactif",
  },
  {
    id: "bc7",
    ref: "BC-2025-007",
    supplier: "Nexa Solutions",
    orderDate: "2025-10-02",
    warehouse: "Entrepôt Lagos",
    amountFcfa: 1560000,
    status: "Actif",
  },
  {
    id: "bc8",
    ref: "BC-2025-008",
    supplier: "TechCorp",
    orderDate: "2025-10-01",
    warehouse: "Entrepôt Accra",
    amountFcfa: 720000,
    status: "Actif",
  },
  {
    id: "bc9",
    ref: "BC-2025-009",
    supplier: "Sonepar Bénin",
    orderDate: "2025-10-01",
    warehouse: "Entrepôt Cotonou",
    amountFcfa: 5400000,
    status: "Actif",
  },
  {
    id: "bc10",
    ref: "BC-2025-010",
    supplier: "Ingram Micro CI",
    orderDate: "2025-09-30",
    warehouse: "Entrepôt Abidjan",
    amountFcfa: 1890000,
    status: "Inactif",
  },
  {
    id: "bc11",
    ref: "BC-2025-011",
    supplier: "CFAO Industries",
    orderDate: "2025-09-29",
    warehouse: "Entrepôt Nairobi",
    amountFcfa: 2750000,
    status: "Actif",
  },
  {
    id: "bc12",
    ref: "BC-2025-012",
    supplier: "Nexa Solutions",
    orderDate: "2025-09-28",
    warehouse: "Entrepôt Cotonou",
    amountFcfa: 412000,
    status: "Actif",
  },
];

function sortByDateDesc(list) {
  return [...list].sort((a, b) => String(b.orderDate).localeCompare(String(a.orderDate)));
}

function rowToExport(r) {
  return {
    Référence: r.ref,
    Fournisseur: r.supplier,
    "Date commande": formatOrderDate(r.orderDate),
    Entrepôt: r.warehouse,
    "Montant total": formatFcfa(r.amountFcfa),
    Statut: r.status,
  };
}

export default function BonsDeCommande() {
  const [items, setItems] = useState(() => sortByDateDesc(SAMPLE_PURCHASE_ORDERS));
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const exportData = useMemo(() => items.map(rowToExport), [items]);

  const handleImport = (rows) => {
    if (!rows || !rows.length) return;
    const parsed = rows.map((r, idx) => {
      const ref = r.ref || r.Référence || r.reference || `BC-IMP-${Date.now()}-${idx}`;
      const supplier = r.supplier || r.Fournisseur || r.fournisseur || `Fournisseur import ${idx + 1}`;
      const orderDate = parseImportedOrderDate(
        r.orderDate || r["Date commande"] || r.date || r.Date
      );
      const warehouse = r.warehouse || r.Entrepôt || r.entrepot || r["Entrepôt"] || "—";
      const rawAmount =
        r.amountFcfa ??
        r["Montant total"] ??
        r.montant ??
        r.Montant ??
        "";
      let amountFcfa = 0;
      if (typeof rawAmount === "number") amountFcfa = rawAmount;
      else if (rawAmount != null) {
        const digits = String(rawAmount).replace(/\s/g, "").replace(/FCFA/gi, "").replace(/,/g, ".").trim();
        const n = Number.parseFloat(digits.replace(/[^\d.-]/g, ""));
        amountFcfa = Number.isFinite(n) ? Math.round(n) : 0;
      }
      const status = r.status || r.Statut || "Actif";
      return {
        id: `imp-${Date.now()}-${idx}`,
        ref,
        supplier,
        orderDate,
        warehouse,
        amountFcfa,
        status: status === "Inactif" ? "Inactif" : "Actif",
      };
    });
    setItems((prev) => sortByDateDesc([...parsed, ...prev]));
    setPage(1);
  };

  const toggleStatus = (row) => {
    setItems((prev) =>
      prev.map((x) =>
        x.id === row.id ? { ...x, status: x.status === "Actif" ? "Inactif" : "Actif" } : x
      )
    );
    setMenuOpenId(null);
  };

  return (
    <div style={{ padding: 20 }}>
      <ListPageHeader
        breadcrumb={
          <>
            Gestion produits / <span style={{ color: "var(--brand-primary, #2563EB)" }}>Bons de commande</span>
          </>
        }
        title="Liste des bons de commande"
        actions={
          <>
            <ExporterButton data={exportData} filename="bons-de-commande-export.csv" className="btn-outline">
              Exporter
            </ExporterButton>
            <ImporterButton onImport={handleImport} className="btn-outline">
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.alert("Nouveau bon de commande : à brancher sur le formulaire / API.")}
            >
              <PlusIcon />
              <span> Nouveau bon de commande </span>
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
        <table className="products-table categories-table entrepots-table bons-commande-table">
          <colgroup>
            <col style={{ width: 128 }} />
            <col />
            <col style={{ width: 118 }} />
            <col style={{ width: 160 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 100 }} />
            <col style={{ width: 86 }} />
          </colgroup>
          <thead>
            <tr className="categories-thead">
              <th>Référence</th>
              <th>Fournisseur</th>
              <th>Date commande</th>
              <th>Entrepôt</th>
              <th>Montant total</th>
              <th>Statut</th>
              <th style={{ textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((row) => (
              <tr key={row.id} className="categories-row">
                <td className="bons-bc-ref">{row.ref}</td>
                <td className="bons-bc-supplier">{row.supplier}</td>
                <td>{formatOrderDate(row.orderDate)}</td>
                <td className="bons-bc-warehouse">{row.warehouse}</td>
                <td className="bons-bc-amount">{formatFcfa(row.amountFcfa)}</td>
                <td className="categories-col-statut">
                  <StatusPill status={row.status} />
                </td>
                <td className="categories-col-actions">
                  <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <RowActionsMenu
                      open={menuOpenId === row.id}
                      onOpenChange={(v) => setMenuOpenId(v ? row.id : null)}
                      items={[
                        { key: "view", label: "Voir détails", icon: "eye" },
                        { key: "edit", label: "Modifier", icon: "edit" },
                        { key: "status", label: "Activer / Désactiver", icon: "refresh" },
                        { key: "delete", label: "Supprimer", icon: "trash", danger: true },
                      ]}
                      onAction={(key) => {
                        if (key === "view") window.alert(`Détails du bon (démo) : ${row.ref}`);
                        else if (key === "edit") window.alert(`Édition (démo) : ${row.ref}`);
                        else if (key === "status") toggleStatus(row);
                        else if (key === "delete") window.alert(`Suppression (à brancher) : ${row.ref}`);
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
            formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} bons de commande`}
          />
        </div>
      </div>
    </div>
  );
}
