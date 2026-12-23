import React, { useMemo, useState } from "react";
import SurfaceModal from "../../ui/SurfaceModal";
import {
  IconDownload,
  IconEye,
  IconPdf,
} from "../projects/icons/ProjectUiIcons";
import { getEmployeDocumentList } from "../../../utils/employeDisplay";
import "../../../styles/rh-employe-docs.css";

function triggerDownload(doc) {
  if (!doc?.url) return;
  const a = document.createElement("a");
  a.href = doc.url;
  a.download = doc.name || `${doc.label || "document"}.pdf`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export default function EmployeeHiringDocsModal({ open, employe, onClose }) {
  const [preview, setPreview] = useState(null);

  const documents = useMemo(
    () => (employe ? getEmployeDocumentList(employe) : []),
    [employe],
  );
  const availableCount = documents.filter((d) => d.available && d.url).length;

  if (!open) return null;

  return (
    <>
      <SurfaceModal
        open={open}
        onClose={() => {
          setPreview(null);
          onClose?.();
        }}
        className="products-modal--center pe-edit-modal"
        ariaLabel="Mon dossier d'embauche"
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <h3 className="pe-edit-modal__title m-0">Mon dossier d&apos;embauche</h3>
            <p className="m-0 mt-1 text-xs text-slate-500">
              {availableCount > 0
                ? `${availableCount} pièce${availableCount > 1 ? "s" : ""} disponible${availableCount > 1 ? "s" : ""}`
                : "Aucune pièce jointe n'a encore été déposée par l'administration."}
            </p>
          </div>
          <button
            type="button"
            className="products-modal-close"
            onClick={() => {
              setPreview(null);
              onClose?.();
            }}
            aria-label="Fermer"
          >
            ✕
          </button>
        </div>

        <ul className="rh-employe-docs__list">
          {documents.map((doc) => {
            const hasFile = Boolean(doc.available && doc.url);
            return (
              <li
                key={doc.id}
                className={`rh-employe-docs__item${
                  hasFile ? "" : " rh-employe-docs__item--empty"
                }`}
              >
                <IconPdf />
                <div className="rh-employe-docs__meta">
                  <span className="rh-employe-docs__label">{doc.label}</span>
                  <span className="rh-employe-docs__name">
                    {doc.name || "Non déposé"}
                  </span>
                </div>
                <div className="rh-employe-docs__actions">
                  <button
                    type="button"
                    className="rh-employe-docs__preview"
                    disabled={!hasFile}
                    title={hasFile ? "Aperçu" : "Fichier non déposé"}
                    aria-label={`Aperçu — ${doc.label}`}
                    onClick={() => hasFile && setPreview(doc)}
                  >
                    <IconEye />
                    <span>Voir</span>
                  </button>
                  <button
                    type="button"
                    className="rh-employe-docs__download"
                    disabled={!hasFile}
                    title={hasFile ? "Télécharger" : "Fichier non déposé"}
                    aria-label={`Télécharger — ${doc.label}`}
                    onClick={() => hasFile && triggerDownload(doc)}
                  >
                    <IconDownload />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </SurfaceModal>

      {preview?.url ? (
        <div className="rh-pdf-preview-modal" role="dialog" aria-modal="true">
          <div
            className="rh-pdf-preview-modal__overlay"
            onClick={() => setPreview(null)}
          />
          <div className="rh-pdf-preview-modal__dialog">
            <header className="rh-pdf-preview-modal__header">
              <button
                type="button"
                className="rh-pdf-preview-modal__close"
                onClick={() => setPreview(null)}
                aria-label="Fermer"
              >
                ×
              </button>
              <h3 className="rh-pdf-preview-modal__title">
                {preview.name || preview.label}
              </h3>
            </header>
            <div className="rh-pdf-preview-modal__body">
              {String(preview.type || "").startsWith("image/") ||
              /^data:image\//i.test(preview.url) ? (
                <img
                  src={preview.url}
                  alt={preview.name || preview.label}
                  style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
                />
              ) : (
                <iframe src={preview.url} title={preview.name || preview.label} />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
