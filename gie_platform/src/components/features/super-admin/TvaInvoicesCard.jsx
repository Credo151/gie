import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Download, Printer, Search, X } from "lucide-react";
import { jsPDF } from "jspdf";
import { formatCurrency, formatTotalsByCurrency } from "../../../utils/currency";

const PAR_PAGE = 5;

/** « 2026-03-15 » → « 15/03/2026 ». */
function formatIsoDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Helvetica (jsPDF) ne dessine pas les espaces insécables de toLocaleString("fr-FR"). */
function pdfTexte(value) {
  return String(value ?? "—")
    .replace(/[\u00A0\u202F]/g, " ")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

function lignesFiche(row, { title, tiersLabel, showEntity }) {
  const lignes = [
    ["Document", title],
    ["Date", formatIsoDate(row.date)],
    [tiersLabel, row.tiers || "—"],
    ["N° facture", row.numero || "—"],
    ["Montant", formatCurrency(row.montant, row.devise)],
    ["Devise", row.devise || "—"],
    ["TVA", row.tva == null ? "Non calculable (pas de lignes détaillées)" : formatCurrency(row.tva, row.devise)],
  ];
  if (showEntity && row.entityName) lignes.push(["Société", row.entityName]);
  if (row.fileName) lignes.push(["Justificatif", row.fileName]);
  return lignes;
}

function nomFichier(row) {
  const numero = String(row.numero || row.id || "facture").replace(/[^\w.-]+/g, "-");
  return `facture-${numero}.pdf`;
}

function construirePdf(row, meta) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  doc.setFillColor(38, 55, 70);
  doc.rect(0, 0, 210, 32, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(pdfTexte(meta.title), 16, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(pdfTexte(row.numero ? `Facture ${row.numero}` : "Facture"), 16, 24);

  let y = 48;
  lignesFiche(row, meta).forEach(([label, valeur]) => {
    doc.setDrawColor(226, 232, 240);
    doc.line(16, y + 4, 194, y + 4);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfTexte(label), 16, y);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    const texte = pdfTexte(valeur);
    const lignes = doc.splitTextToSize(texte, 110);
    doc.text(lignes, 78, y);
    y += Math.max(12, lignes.length * 6 + 6);
  });
  return doc;
}

function echapper(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function imprimerFiche(row, meta) {
  const lignes = lignesFiche(row, meta)
    .map(([label, valeur]) => `<tr><th>${echapper(label)}</th><td>${echapper(valeur)}</td></tr>`)
    .join("");
  const cadre = document.createElement("iframe");
  cadre.setAttribute("title", "Impression de la facture");
  cadre.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(cadre);
  const page = cadre.contentDocument;
  page.open();
  page.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${echapper(row.numero || "Facture")}</title>
    <style>
      body { font-family: "Segoe UI", sans-serif; color: #0f172a; margin: 28px; }
      p { margin: 0; color: #64748b; font-size: 13px; letter-spacing: .04em; text-transform: uppercase; }
      h1 { margin: 6px 0 22px; font-size: 26px; }
      table { width: 100%; border-collapse: collapse; }
      th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px 10px 0; vertical-align: top; }
      th { width: 190px; text-align: left; color: #64748b; font-weight: 600; }
      td { font-weight: 700; }
    </style></head><body>
    <p>${echapper(meta.title)}</p>
    <h1>${echapper(row.numero || "Facture")}</h1>
    <table>${lignes}</table>
    </body></html>`);
  page.close();
  const lancer = () => {
    cadre.contentWindow?.focus();
    cadre.contentWindow?.print();
    setTimeout(() => cadre.remove(), 1500);
  };
  if (cadre.contentWindow?.document?.readyState === "complete") lancer();
  else cadre.onload = lancer;
}

function FicheFacture({ row, meta, onClose, onDownloadFile }) {
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  const lignes = lignesFiche(row, meta);

  useEffect(() => {
    const precedent = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = precedent;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const telecharger = async () => {
    setErreur("");
    setEnCours(true);
    try {
      if (row.hasFile && onDownloadFile) {
        await onDownloadFile(row);
      } else {
        construirePdf(row, meta).save(nomFichier(row));
      }
    } catch {
      setErreur("Le PDF n'a pas pu être préparé. Réessayez.");
    } finally {
      setEnCours(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1700] flex items-center justify-center bg-slate-900/45 p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fiche-facture-titre"
        onClick={(event) => event.stopPropagation()}
        className="admin-facture-pop w-full max-w-[520px] overflow-hidden bg-white"
      >
        <header className="flex items-start justify-between gap-3 bg-[#263746] px-5 py-4 text-white">
          <div className="min-w-0">
            <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-white/70">{meta.title}</p>
            <h2 id="fiche-facture-titre" className="m-0 mt-1 text-[20px] font-extrabold tracking-tight">
              {row.numero || "Facture"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-8 shrink-0 cursor-pointer place-items-center !rounded-lg !border !border-white/20 !bg-white/10 !p-0 !text-white"
          >
            <X size={16} aria-hidden />
          </button>
        </header>

        <dl className="m-0 grid gap-0 px-5 py-2">
          {lignes.map(([label, valeur]) => (
            <div key={label} className="grid grid-cols-[140px_1fr] gap-3 border-b border-slate-100 py-3 last:border-b-0">
              <dt className="text-[13px] font-bold text-slate-500">{label}</dt>
              <dd className="m-0 text-[15px] font-bold text-slate-900">{valeur}</dd>
            </div>
          ))}
        </dl>

        {erreur ? (
          <p className="mx-5 mb-0 mt-1 rounded-lg bg-red-50 px-3 py-2 text-[13px] font-medium text-red-800">{erreur}</p>
        ) : null}

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={() => imprimerFiche(row, meta)}
            className="inline-flex h-10 cursor-pointer items-center gap-2 !rounded-lg !border !border-slate-200 !bg-white px-3 text-[14px] font-bold !text-slate-700"
          >
            <Printer size={16} aria-hidden />
            Imprimer
          </button>
          <button
            type="button"
            onClick={telecharger}
            disabled={enCours}
            className="inline-flex h-10 cursor-pointer items-center gap-2 !rounded-lg !border !border-[#3f6377] !bg-[#557C91] px-3 text-[14px] font-bold !text-white disabled:opacity-60"
          >
            <Download size={16} aria-hidden />
            {enCours ? "Préparation…" : "Télécharger le PDF"}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Carte « Factures émises » ou « Factures reçues » : total de TVA dans l'en-tête,
 * recherche, puis le tableau sur toute la largeur. Un clic ouvre la fiche.
 */
export default function TvaInvoicesCard({
  title,
  tvaLabel,
  tiersLabel,
  rows,
  totalTva,
  totalMontant,
  fallbackCurrency,
  showEntity = false,
  note = null,
  emptyText,
  onOpenFile = null,
  onDownloadFile = null,
}) {
  const totaux = formatTotalsByCurrency(totalTva, fallbackCurrency);
  const [page, setPage] = useState(1);
  const [recherche, setRecherche] = useState("");
  const [selection, setSelection] = useState(null);
  const filtre = recherche.trim().toLowerCase();

  const trouves = useMemo(() => {
    if (!filtre) return rows;
    return rows.filter((row) => {
      const texte = [
        row.tiers,
        row.numero,
        row.date,
        formatIsoDate(row.date),
        row.entityName,
        row.fileName,
        row.devise,
        row.montant,
        row.tva,
        formatCurrency(row.montant, row.devise),
        row.tva == null ? "" : formatCurrency(row.tva, row.devise),
      ]
        .filter((valeur) => valeur != null && valeur !== "")
        .join(" ")
        .toLowerCase();
      return texte.includes(filtre);
    });
  }, [rows, filtre]);

  useEffect(() => {
    setPage(1);
  }, [title, rows.length, filtre]);

  const nbPages = Math.max(1, Math.ceil(trouves.length / PAR_PAGE) || 1);
  const pageCourante = Math.min(page, nbPages);
  const debut = (pageCourante - 1) * PAR_PAGE;
  const lignes = trouves.slice(debut, debut + PAR_PAGE);
  const meta = { title, tiersLabel, showEntity };

  return (
    <section className="admin-tva-card overflow-hidden">
      <header className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="min-w-0">
          <h3 className="m-0 text-[16px] font-extrabold tracking-tight text-[#263746]">{title}</h3>
          <p className="m-0 mt-1 text-[13px] font-semibold text-slate-600">
            {rows.length} facture{rows.length > 1 ? "s" : ""}
            <span className="mx-1.5 text-slate-300">·</span>
            {formatTotalsByCurrency(totalMontant, fallbackCurrency).join(" · ")}
          </p>
        </div>
        <div className="text-right">
          <span className="block text-[12px] font-bold uppercase tracking-wide text-[#3f6377]">
            {tvaLabel}
          </span>
          {totaux.map((ligne) => (
            <strong
              key={ligne}
              className="block text-[22px] font-extrabold leading-tight tabular-nums text-[#263746]"
            >
              {ligne}
            </strong>
          ))}
        </div>
      </header>

      {note ? (
        <p className="mx-5 mb-3 mt-0 rounded-lg bg-amber-50 px-3 py-2 text-[13px] font-medium text-amber-900 ring-1 ring-amber-200">
          {note}
        </p>
      ) : null}

      {rows.length > 0 ? (
        <div className="px-5 pb-3">
          <label className="relative block max-w-sm">
            <span className="sr-only">Rechercher dans {title}</span>
            <Search
              size={15}
              aria-hidden
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={recherche}
              onChange={(event) => setRecherche(event.target.value)}
              placeholder="N°, nom, date ou montant…"
              className="h-10 w-full !rounded-lg !border !border-slate-200 !bg-slate-50/70 pr-3 pl-9 text-[14px] text-slate-800 outline-none focus:!border-[#557C91] focus:!bg-white focus:ring-2 focus:ring-[#557C91]/15"
            />
          </label>
        </div>
      ) : null}

      {rows.length === 0 ? (
        <p className="m-0 border-t border-slate-100 px-5 py-8 text-[14px] font-medium text-slate-500">
          {emptyText}
        </p>
      ) : trouves.length === 0 ? (
        <p className="m-0 border-t border-slate-100 px-5 py-8 text-[14px] font-medium text-slate-500">
          Aucune facture ne correspond à « {recherche.trim()} ».
        </p>
      ) : (
        <div className="overflow-x-auto border-t border-slate-100">
          <table className="w-full min-w-[760px] border-collapse text-left text-[14px]">
            <thead>
              <tr className="bg-slate-50 text-[12px] font-bold uppercase tracking-wide text-slate-600">
                <th className="px-5 py-3 font-bold">Date</th>
                <th className="px-4 py-3 font-bold">{tiersLabel}</th>
                <th className="px-4 py-3 font-bold">N° facture</th>
                <th className="px-4 py-3 text-right font-bold">Montant</th>
                <th className="px-5 py-3 text-right font-bold">TVA</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((row) => (
                <tr
                  key={`${row.entityId}-${row.id}`}
                  onClick={() => setSelection(row)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelection(row);
                    }
                  }}
                  tabIndex={0}
                  className="cursor-pointer border-t border-slate-100 transition-colors hover:bg-[#f4f7f9]"
                >
                  <td className="whitespace-nowrap px-5 py-3.5 font-medium text-slate-600">
                    {formatIsoDate(row.date)}
                  </td>
                  <td className="px-4 py-3.5">
                    <strong className="block text-[14px] font-bold text-slate-900">
                      {row.tiers || "—"}
                    </strong>
                    {showEntity ? (
                      <span className="mt-0.5 block text-[13px] font-medium text-slate-500">
                        {row.entityName}
                      </span>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 font-semibold text-slate-700">
                    {row.numero || "—"}
                    {onOpenFile && row.hasFile ? (
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          onOpenFile(row);
                        }}
                        title={`Ouvrir ${row.fileName}`}
                        aria-label={`Ouvrir le justificatif de la facture ${row.numero}`}
                        className="ml-2 inline-flex h-6 cursor-pointer items-center rounded-md !border !border-[#c5d5df] !bg-[#eef3f6] px-1.5 text-[11px] font-bold !text-[#3f6377]"
                      >
                        PDF
                      </button>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right font-semibold tabular-nums text-slate-800">
                    {formatCurrency(row.montant, row.devise)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3.5 text-right text-[15px] font-extrabold tabular-nums text-[#263746]">
                    {row.tva == null ? (
                      <span className="font-medium text-slate-400" title="Facture sans lignes détaillées">
                        —
                      </span>
                    ) : (
                      formatCurrency(row.tva, row.devise)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {trouves.length > PAR_PAGE ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3">
          <p className="m-0 text-[13px] font-medium text-slate-600">
            <span className="font-bold tabular-nums text-slate-800">
              {debut + 1}–{Math.min(debut + PAR_PAGE, trouves.length)}
            </span>{" "}
            sur {trouves.length}
          </p>
          <div className="flex items-center gap-1" role="navigation" aria-label={`Pages ${title}`}>
            <button
              type="button"
              aria-label="Page précédente"
              disabled={pageCourante <= 1}
              onClick={() => setPage(pageCourante - 1)}
              className="grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-slate-200 !bg-white !p-0 !text-slate-600 disabled:!cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={16} aria-hidden />
            </button>
            {Array.from({ length: nbPages }, (_, index) => index + 1).map((numero) => (
              <button
                key={numero}
                type="button"
                aria-current={numero === pageCourante ? "page" : undefined}
                onClick={() => setPage(numero)}
                className={
                  numero === pageCourante
                    ? "grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-[#3f6377] !bg-[#557C91] !p-0 text-[13px] font-bold !text-white"
                    : "grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-slate-200 !bg-white !p-0 text-[13px] font-bold !text-slate-600"
                }
              >
                {numero}
              </button>
            ))}
            <button
              type="button"
              aria-label="Page suivante"
              disabled={pageCourante >= nbPages}
              onClick={() => setPage(pageCourante + 1)}
              className="grid size-8 cursor-pointer place-items-center !rounded-lg !border !border-slate-200 !bg-white !p-0 !text-slate-600 disabled:!cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={16} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {selection ? (
        <FicheFacture
          row={selection}
          meta={meta}
          onClose={() => setSelection(null)}
          onDownloadFile={onDownloadFile}
        />
      ) : null}
    </section>
  );
}
