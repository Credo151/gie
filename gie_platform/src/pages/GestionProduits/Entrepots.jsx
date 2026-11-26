import React, { useMemo, useState } from "react";
import ExporterButton from "../../components/shared/ExporterButton";
import ImporterButton from "../../components/shared/ImporterButton";
import PlusIcon from "../../components/icons/PlusIcon";
import ListPageHeader from "../../components/ui/ListPageHeader";
import RowActionsMenu from "../../components/ui/RowActionsMenu";
import StatusPill from "../../components/ui/StatusPill";
import TablePagination from "../../components/ui/TablePagination";
import "../../styles/produits.css";

const SAMPLE_ENTREPOTS = [
  {
    id: "w1",
    nom: "Entrepôt Cotonou",
    type: "Physique",
    localisation: "Cotonou, Bénin",
    capacite: "2 000 m²",
    responsable: "Alain K.",
    statut: "Actif",
  },
  {
    id: "w2",
    nom: "Entrepôt Cotonou",
    type: "Virtuel",
    localisation: "Cotonou, Bénin",
    capacite: "2 000 m²",
    responsable: "Alain K.",
    statut: "Actif",
  },
  {
    id: "w3",
    nom: "Entrepôt Abidjan",
    type: "Physique",
    localisation: "Abidjan, Côte d'Ivoire",
    capacite: "3 500 m²",
    responsable: "Marie L.",
    statut: "Actif",
  },
  {
    id: "w4",
    nom: "Entrepôt Abidjan",
    type: "Virtuel",
    localisation: "Abidjan, Côte d'Ivoire",
    capacite: "3 500 m²",
    responsable: "Marie L.",
    statut: "Libre",
  },
  {
    id: "w5",
    nom: "Entrepôt Lagos",
    type: "Physique",
    localisation: "Lagos, Nigéria",
    capacite: "4 000 m²",
    responsable: "Ola A.",
    statut: "Occupé",
  },
  {
    id: "w6",
    nom: "Entrepôt Lagos",
    type: "Virtuel",
    localisation: "Lagos, Nigéria",
    capacite: "4 000 m²",
    responsable: "Ola A.",
    statut: "Actif",
  },
  {
    id: "w7",
    nom: "Entrepôt Dakar",
    type: "Physique",
    localisation: "Dakar, Sénégal",
    capacite: "2 500 m²",
    responsable: "Fatou B.",
    statut: "Désactivé",
  },
  {
    id: "w8",
    nom: "Entrepôt Dakar",
    type: "Virtuel",
    localisation: "Dakar, Sénégal",
    capacite: "2 500 m²",
    responsable: "Fatou B.",
    statut: "Libre",
  },
  {
    id: "w9",
    nom: "Entrepôt Nairobi",
    type: "Physique",
    localisation: "Nairobi, Kenya",
    capacite: "5 000 m²",
    responsable: "James N.",
    statut: "Actif",
  },
  {
    id: "w10",
    nom: "Entrepôt Nairobi",
    type: "Virtuel",
    localisation: "Nairobi, Kenya",
    capacite: "5 000 m²",
    responsable: "James N.",
    statut: "Libre",
  },
  {
    id: "w11",
    nom: "Entrepôt Accra",
    type: "Physique",
    localisation: "Accra, Ghana",
    capacite: "3 200 m²",
    responsable: "Kwame O.",
    statut: "Actif",
  },
  {
    id: "w12",
    nom: "Entrepôt Accra",
    type: "Virtuel",
    localisation: "Accra, Ghana",
    capacite: "3 200 m²",
    responsable: "Kwame O.",
    statut: "Occupé",
  },
];

const ENTREPOT_STATUS_TONE = {
  Actif: "active",
  Occupé: "busy",
  Libre: "free",
  Désactivé: "disabled",
};

export default function Entrepots() {
  const [items, setItems] = useState(SAMPLE_ENTREPOTS);
  const [page, setPage] = useState(1);
  const perPage = 10;
  const [menuOpenId, setMenuOpenId] = useState(null);

  const pageCount = Math.max(1, Math.ceil(items.length / perPage));
  const paginated = useMemo(() => {
    const start = (page - 1) * perPage;
    return items.slice(start, start + perPage);
  }, [items, page]);

  const toggleStatus = (row) => {
    setItems((prev) =>
      prev.map((w) => (w.id === row.id ? { ...w, statut: w.statut === "Désactivé" ? "Actif" : "Désactivé" } : w))
    );
    setMenuOpenId(null);
  };

  return (
    <div style={{ padding: 20 }}>
      <ListPageHeader
        breadcrumb={
          <>
            Gestion produits / <span style={{ color: "var(--brand-primary, #2563EB)" }}>Entrepôts</span>
          </>
        }
        title="Liste des entrepôts"
        actions={
          <>
            <ExporterButton data={items} filename="entrepots-export.csv" className="btn-outline">
              Exporter
            </ExporterButton>
            <ImporterButton
              onImport={(rows) => {
                if (!rows || !rows.length) return;
                const parsed = rows.map((r, idx) => ({
                  id: `imp-${Date.now()}-${idx}`,
                  nom: r.nom || r["L'entrepôt"] || r.entrepot || `Entrepôt import ${idx + 1}`,
                  type: r.type || r.Type || "Physique",
                  localisation: r.localisation || r.Localisation || "",
                  capacite: r.capacite || r.Capacité || r.superficie || "",
                  responsable: r.responsable || r.Responsable || "",
                  statut: r.statut || r.Statut || "Actif",
                }));
                setItems((s) => [...parsed, ...s]);
                setPage(1);
              }}
              className="btn-outline"
            >
              Importer
            </ImporterButton>
            <button
              type="button"
              className="btn-primary"
              onClick={() => window.alert("Création d’un entrepôt : à brancher sur le formulaire / API.")}
            >
              <PlusIcon />
              <span> Nouvel entrepôt </span>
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
        <table className="products-table categories-table entrepots-table">
          <colgroup>
            <col style={{ width: 210 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 260 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 160 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 86 }} />
          </colgroup>
          <thead>
            <tr className="categories-thead">
              <th>L'entrepôt</th>
              <th>Type</th>
              <th>Localisation</th>
              <th>Capacité</th>
              <th>Responsable</th>
              <th>Statut</th>
              <th style={{ textAlign: "center" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {paginated.map((w) => (
              <tr key={w.id} className="categories-row">
                <td>{w.nom}</td>
                <td>{w.type}</td>
                <td className="entrepots-col-localisation">{w.localisation}</td>
                <td className="entrepots-col-capacite">{w.capacite}</td>
                <td>{w.responsable}</td>
                <td className="categories-col-statut">
                  <StatusPill status={w.statut} toneByStatus={ENTREPOT_STATUS_TONE} />
                </td>
                <td className="categories-col-actions">
                  <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <RowActionsMenu
                      open={menuOpenId === w.id}
                      onOpenChange={(v) => setMenuOpenId(v ? w.id : null)}
                      items={[
                        { key: "view", label: "Voir détails", icon: "eye" },
                        { key: "edit", label: "Modifier", icon: "edit" },
                        { key: "status", label: "Activer / Désactiver", icon: "refresh" },
                        { key: "delete", label: "Supprimer", icon: "trash", danger: true },
                      ]}
                      onAction={(key) => {
                        if (key === "view") window.alert(`Détails entrepôt (démo) : ${w.nom}`);
                        else if (key === "edit") window.alert(`Édition (démo) : ${w.nom}`);
                        else if (key === "status") toggleStatus(w);
                        else if (key === "delete") window.alert(`Suppression (à brancher) : ${w.nom}`);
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
            formatRange={(from, to, total) => `Affichage ${from} - ${to} sur ${total} entrepôts`}
          />
        </div>
      </div>
    </div>
  );
}
