import React, { useEffect, useMemo, useRef, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import { importFacturesRecues } from "../../../services/tvaControlService";
import { COUNTRY_CURRENCY_OPTIONS } from "../../../constants/countriesCurrencies";
import {
  SPREADSHEET_EXTENSIONS,
  buildFacturesRecuesTemplate,
  readFacturesRecuesSpreadsheet,
} from "../../../utils/facturesRecuesImport";
import { readInvoicePdf } from "../../../utils/facturePdfReader";

const noop = () => {};
const PREVIEW_ROWS = 5;
const MAX_PDF_FILES = 5;
const MAX_PDF_BYTES = 5 * 1024 * 1024;

const PDF_FIELDS = [
  { key: "emetteur", label: "Émetteur", type: "text", wide: true },
  { key: "numero", label: "N° de facture", type: "text" },
  { key: "date", label: "Date de facture", type: "date" },
  { key: "montant", label: "Montant de la facture (TTC)", type: "amount" },
  { key: "tva", label: "Montant de la TVA", type: "amount" },
  { key: "devise", label: "Devise", type: "currency" },
];

const CURRENCY_CODES = [...new Set(COUNTRY_CURRENCY_OPTIONS.map((option) => option.devise))].sort();

function fileExtension(name) {
  return String(name).split(".").pop()?.toLowerCase() || "";
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error(`Lecture de « ${file.name} » impossible`));
    reader.readAsDataURL(file);
  });
}

function pdfStatus(item) {
  if (item.reading) return "Lecture du PDF…";
  if (item.readError) return item.readError;
  if (!item.hasText) return "PDF scanné, sans texte lisible : saisissez les informations de la facture.";
  const missing = PDF_FIELDS.filter((field) => !item.detected.includes(field.key)).length;
  return missing
    ? "Informations repérées dans le PDF : vérifiez-les et complétez les champs vides."
    : "Informations repérées dans le PDF : vérifiez-les avant d'importer.";
}

/**
 * Import des factures reçues (TVA payée) pour le siège ou une de ses filiales :
 * fichier tableur (CSV, Excel) ou factures PDF complétées à la main.
 * @param {{ id: number, name: string, role: string, currency: string }[]} entities entités possibles (la 1re par défaut)
 */
export default function ImportFacturesRecuesModal({ open, companyId, entities, onClose, onImported }) {
  const [entityId, setEntityId] = useState("");
  const [mode, setMode] = useState("");
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [pdfs, setPdfs] = useState([]);
  const [error, setError] = useState("");
  const [lineErrors, setLineErrors] = useState([]);
  const [showMissing, setShowMissing] = useState(false);
  const [working, setWorking] = useState(false);
  const inputRef = useRef(null);
  const pdfKey = useRef(0);
  const previewUrls = useRef([]);

  const entity = entities.find((item) => String(item.id) === entityId);
  const defaultCurrency = entity?.currency || entities[0]?.currency || "XOF";

  const revokePreviews = () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current = [];
  };

  useEffect(() => {
    if (!open) return undefined;
    setEntityId(entities[0] ? String(entities[0].id) : "");
    setMode("");
    setFileName("");
    setRows([]);
    setPdfs([]);
    setError("");
    setLineErrors([]);
    setShowMissing(false);
    return revokePreviews;
  }, [open, entities]);

  const resetErrors = () => {
    setError("");
    setLineErrors([]);
  };

  const loadSpreadsheet = async (file) => {
    revokePreviews();
    setPdfs([]);
    setMode("table");
    setFileName(file.name);
    setRows([]);
    const parsed = await readFacturesRecuesSpreadsheet(file);
    if (parsed.error) setError(parsed.error);
    else setRows(parsed.rows);
  };

  const addPdfs = (files) => {
    const current = mode === "pdf" ? pdfs : [];
    if (mode !== "pdf") {
      revokePreviews();
      setRows([]);
      setFileName("");
    }
    const room = MAX_PDF_FILES - current.length;
    const tooBig = files.filter((file) => file.size > MAX_PDF_BYTES);
    const accepted = files.filter((file) => file.size <= MAX_PDF_BYTES).slice(0, Math.max(room, 0));
    const messages = [];
    if (tooBig.length) {
      messages.push(`${tooBig.map((f) => f.name).join(", ")} : 5 Mo maximum par fichier.`);
    }
    if (files.length - tooBig.length > accepted.length) {
      messages.push(`${MAX_PDF_FILES} factures PDF maximum par import.`);
    }
    setError(messages.join(" "));
    setMode("pdf");
    if (!accepted.length) return;

    const items = accepted.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrls.current.push(previewUrl);
      pdfKey.current += 1;
      return {
        key: pdfKey.current,
        file,
        previewUrl,
        reading: true,
        hasText: false,
        readError: "",
        detected: [],
        values: { date: "", emetteur: "", numero: "", montant: "", tva: "", devise: "" },
      };
    });
    setPdfs([...current, ...items]);

    items.forEach(async (item) => {
      const result = await readInvoicePdf(item.file);
      setPdfs((prev) =>
        prev.map((entry) =>
          entry.key === item.key
            ? {
                ...entry,
                reading: false,
                hasText: result.hasText,
                readError: result.error,
                detected: result.detected,
                values: {
                  ...result.values,
                  devise: result.values.devise || defaultCurrency,
                },
              }
            : entry,
        ),
      );
    });
  };

  const handleFiles = async (event) => {
    const files = [...(event.target.files || [])];
    event.target.value = "";
    resetErrors();
    setShowMissing(false);
    if (!files.length) return;

    const pdfFiles = files.filter((file) => fileExtension(file.name) === "pdf");
    if (pdfFiles.length === files.length) {
      addPdfs(pdfFiles);
      return;
    }
    if (files.length > 1 || !SPREADSHEET_EXTENSIONS.includes(fileExtension(files[0].name))) {
      setError(
        "Choisissez soit un fichier tableur (CSV ou Excel .xlsx), soit une ou plusieurs factures PDF. " +
          "Pour un ancien classeur .xls, enregistrez-le au format .xlsx.",
      );
      return;
    }
    await loadSpreadsheet(files[0]);
  };

  const updatePdfValue = (key, field, value) => {
    setPdfs((prev) =>
      prev.map((item) =>
        item.key === key
          ? {
              ...item,
              values: { ...item.values, [field]: value },
              detected: item.detected.filter((name) => name !== field),
            }
          : item,
      ),
    );
  };

  const removePdf = (key) => {
    setPdfs((prev) => {
      const item = prev.find((entry) => entry.key === key);
      if (item) {
        URL.revokeObjectURL(item.previewUrl);
        previewUrls.current = previewUrls.current.filter((url) => url !== item.previewUrl);
      }
      const next = prev.filter((entry) => entry.key !== key);
      if (!next.length) setMode("");
      return next;
    });
    resetErrors();
  };

  const downloadTemplate = () => {
    const url = URL.createObjectURL(buildFacturesRecuesTemplate());
    const link = document.createElement("a");
    link.href = url;
    link.download = "modele-factures-recues.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const pdfMissingCount = useMemo(
    () =>
      pdfs.reduce(
        (count, item) =>
          count + PDF_FIELDS.filter((field) => !String(item.values[field.key] || "").trim()).length,
        0,
      ),
    [pdfs],
  );
  const pdfReading = pdfs.some((item) => item.reading);
  const ready = mode === "pdf" ? pdfs.length > 0 && !pdfReading : rows.length > 0;

  const buildPdfRows = async () =>
    Promise.all(
      pdfs.map(async (item, index) => ({
        line: index + 1,
        ...item.values,
        fichier: {
          name: item.file.name,
          type: item.file.type || "application/pdf",
          dataUrl: await readFileAsDataUrl(item.file),
        },
      })),
    );

  const handleSubmit = async (event) => {
    event.preventDefault();
    resetErrors();
    if (!ready) {
      setError("Choisissez un fichier contenant au moins une facture.");
      return;
    }
    if (mode === "pdf" && pdfMissingCount) {
      setShowMissing(true);
      setError("Complétez les champs manquants de chaque facture avant d'importer.");
      return;
    }
    setWorking(true);
    try {
      const payloadRows = mode === "pdf" ? await buildPdfRows() : rows;
      const result = await importFacturesRecues(companyId, {
        rows: payloadRows,
        entityId: entityId ? Number(entityId) : null,
      });
      onImported(result);
    } catch (err) {
      setError(err.message || "Import impossible");
      setLineErrors(err.errors || []);
    } finally {
      setWorking(false);
    }
  };

  const lineLabel = (line) => {
    if (mode !== "pdf") return `Ligne ${line}`;
    const item = pdfs[line - 1];
    return item ? `Facture « ${item.file.name} »` : `Facture ${line}`;
  };

  const renderPdfField = (item, field) => {
    const value = item.values[field.key] ?? "";
    const missing = showMissing && !String(value).trim();
    const detected = item.detected.includes(field.key);
    const inputClass = `crm-input${missing ? " is-missing" : ""}`;
    const id = `tva-pdf-${item.key}-${field.key}`;
    let control;
    if (field.type === "currency") {
      const codes = CURRENCY_CODES.includes(value) || !value ? CURRENCY_CODES : [value, ...CURRENCY_CODES];
      control = (
        <select
          id={id}
          className={`crm-select${missing ? " is-missing" : ""}`}
          value={value}
          onChange={(e) => updatePdfValue(item.key, field.key, e.target.value)}
          disabled={working || item.reading}
        >
          <option value="">—</option>
          {codes.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </select>
      );
    } else {
      control = (
        <input
          id={id}
          className={inputClass}
          type={field.type === "date" ? "date" : "text"}
          inputMode={field.type === "amount" ? "decimal" : undefined}
          placeholder={field.type === "amount" ? "0" : undefined}
          value={value}
          onChange={(e) => updatePdfValue(item.key, field.key, e.target.value)}
          disabled={working || item.reading}
          maxLength={field.key === "emetteur" ? 200 : 80}
        />
      );
    }
    return (
      <label
        key={field.key}
        htmlFor={id}
        className={`admin-field${field.wide ? " admin-tva-pdf__wide" : ""}`}
      >
        <span>
          {field.label}
          {detected ? <em className="admin-tva-pdf__detected">repéré</em> : null}
        </span>
        {control}
      </label>
    );
  };

  return (
    <SurfaceModal
      open={open}
      onClose={working ? noop : onClose}
      className={`products-modal--center admin-tva-import-modal${mode === "pdf" ? " is-pdf" : ""}`}
      ariaLabel="Importer des factures reçues"
    >
      <form className="admin-tva-import-modal__form" onSubmit={handleSubmit}>
        <div className="admin-tva-import-modal__head">
          <h3>Importer des factures reçues</h3>
          <p>
            Tableur CSV ou Excel (.xlsx) avec une facture par ligne : date, émetteur, numéro,
            montant de la facture, montant de la TVA et devise. Ou jusqu&apos;à {MAX_PDF_FILES}{" "}
            factures PDF : les informations repérées sont pré-remplies, à vérifier et compléter.
          </p>
        </div>

        {entities.length > 1 ? (
          <label className="admin-field">
            <span>Factures reçues par</span>
            <select
              className="crm-select"
              value={entityId}
              onChange={(e) => setEntityId(e.target.value)}
              disabled={working}
            >
              {entities.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {item.role === "siege" ? " (siège)" : " (filiale)"}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div className="admin-tva-import-modal__file">
          <button
            type="button"
            className="btn-outline"
            onClick={() => inputRef.current?.click()}
            disabled={working || (mode === "pdf" && pdfs.length >= MAX_PDF_FILES)}
          >
            {mode === "pdf" && pdfs.length ? "Ajouter un PDF" : "Choisir un fichier"}
          </button>
          <span>
            {mode === "pdf"
              ? `${pdfs.length} facture${pdfs.length > 1 ? "s" : ""} PDF`
              : fileName || "CSV, Excel (.xlsx) ou PDF"}
          </span>
          <input
            ref={inputRef}
            type="file"
            accept=".csv,text/csv,.txt,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.pdf,application/pdf"
            multiple
            onChange={handleFiles}
            hidden
          />
        </div>

        {mode !== "pdf" ? (
          <button type="button" className="admin-tva-import-modal__template" onClick={downloadTemplate}>
            Télécharger le modèle (s&apos;ouvre dans Excel)
          </button>
        ) : null}

        {mode === "table" && rows.length ? (
          <div className="admin-tva-import-modal__preview">
            <p>
              <strong>{rows.length}</strong> facture{rows.length > 1 ? "s" : ""} détectée
              {rows.length > 1 ? "s" : ""}
              {entity && entities.length > 1 ? <> pour <strong>{entity.name}</strong></> : null}. Les
              factures déjà enregistrées (même émetteur et même numéro) seront ignorées.
            </p>
            <table className="admin-tva-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Émetteur</th>
                  <th>N°</th>
                  <th className="is-num">Montant</th>
                  <th className="is-num">TVA</th>
                  <th>Devise</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, PREVIEW_ROWS).map((row) => (
                  <tr key={row.line}>
                    <td>{row.date}</td>
                    <td>{row.emetteur}</td>
                    <td>{row.numero}</td>
                    <td className="is-num">{row.montant}</td>
                    <td className="is-num">{row.tva}</td>
                    <td>{row.devise || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {rows.length > PREVIEW_ROWS ? (
              <small>… et {rows.length - PREVIEW_ROWS} autre(s).</small>
            ) : null}
          </div>
        ) : null}

        {mode === "pdf" && pdfs.length ? (
          <div className="admin-tva-pdf-list">
            {pdfs.map((item) => (
              <article key={item.key} className="admin-tva-pdf">
                <header className="admin-tva-pdf__head">
                  <div>
                    <strong>{item.file.name}</strong>
                    <small className={item.readError || (!item.reading && !item.hasText) ? "is-warning" : ""}>
                      {pdfStatus(item)}
                    </small>
                  </div>
                  <div className="admin-tva-pdf__actions">
                    <a href={item.previewUrl} target="_blank" rel="noreferrer">
                      Voir le PDF
                    </a>
                    <button
                      type="button"
                      onClick={() => removePdf(item.key)}
                      disabled={working}
                      aria-label={`Retirer ${item.file.name}`}
                    >
                      Retirer
                    </button>
                  </div>
                </header>
                <div className="admin-tva-pdf__grid">
                  {PDF_FIELDS.map((field) => renderPdfField(item, field))}
                </div>
              </article>
            ))}
            <p className="admin-tva-pdf-list__note">
              Chaque PDF est conservé comme justificatif et reste consultable depuis la liste des
              factures reçues.
            </p>
          </div>
        ) : null}

        {error ? <p className="admin-error">{error}</p> : null}
        {lineErrors.length ? (
          <ul className="admin-tva-import-modal__errors">
            {lineErrors.slice(0, 20).map((item) => (
              <li key={item.line}>
                {lineLabel(item.line)} : {item.message}
              </li>
            ))}
            {lineErrors.length > 20 ? <li>… et {lineErrors.length - 20} autre(s) ligne(s).</li> : null}
          </ul>
        ) : null}

        <div className="admin-form-actions">
          <button type="button" className="btn-outline" onClick={onClose} disabled={working}>
            Annuler
          </button>
          <button type="submit" className="btn-primary" disabled={working || !ready}>
            {working
              ? "Import…"
              : mode === "pdf" && pdfs.length > 1
                ? `Importer les ${pdfs.length} factures`
                : "Importer"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
