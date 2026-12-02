import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import {
  IconBackArrow,
  IconDownload,
  IconEye,
  IconPdf,
} from "../../components/features/projects/icons/ProjectUiIcons";
import { getEmployeById } from "../../services/employesService";
import { getEmployeDocumentList } from "../../utils/employeDisplay";
import "../../styles/rh-employe-docs.css";
import "../../styles/rh-documents.css";

const SAMPLE_PDF =
  "https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf";

function triggerDownload(doc) {
  const href = doc.url || SAMPLE_PDF;
  const a = document.createElement("a");
  a.href = href;
  a.download = doc.name || `${doc.label || "document"}.pdf`;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function PdfPreviewModal({ file, onClose }) {
  if (!file) return null;
  const src = file.url || SAMPLE_PDF;

  return (
    <div className="rh-pdf-preview-modal" role="dialog" aria-modal="true">
      <div className="rh-pdf-preview-modal__overlay" onClick={onClose} />
      <div className="rh-pdf-preview-modal__dialog">
        <header className="rh-pdf-preview-modal__header">
          <button
            type="button"
            className="rh-pdf-preview-modal__close"
            onClick={onClose}
            aria-label="Fermer"
          >
            ×
          </button>
          <h3 className="rh-pdf-preview-modal__title">
            {file.name || file.label}
          </h3>
        </header>
        <div className="rh-pdf-preview-modal__body">
          <iframe src={src} title={file.name || file.label} />
        </div>
      </div>
    </div>
  );
}

export default function EmployeDocsList() {
  const { employeId } = useParams();
  const navigate = useNavigate();
  const [employe, setEmploye] = useState(null);
  const [error, setError] = useState(null);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!employeId) {
      setError("missing");
      return;
    }
    getEmployeById(employeId)
      .then((e) => {
        if (!e) {
          setEmploye(null);
          setError("notfound");
          return;
        }
        setEmploye(e);
        setError(null);
      })
      .catch(() => {
        setEmploye(null);
        setError("notfound");
      });
  }, [employeId]);

  const documents = useMemo(
    () => (employe ? getEmployeDocumentList(employe) : []),
    [employe],
  );

  const availableCount = documents.filter((d) => d.available).length;

  if (error) {
    return (
      <div className="rh-employe-docs">
        <BreadcrumbTrail
          items={[
            { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
            { label: "Employés", to: "/admin/rh/employes" },
            { label: "Documents", current: true },
          ]}
        />
        <p className="rh-employe-docs__empty">Employé introuvable.</p>
        <button
          type="button"
          className="rh-employe-btn rh-employe-btn--outline"
          onClick={() => navigate("/admin/rh/employes")}
        >
          Retour à la liste
        </button>
      </div>
    );
  }

  if (!employe) {
    return (
      <div className="rh-employe-docs rh-employe-docs--loading">
        Chargement…
      </div>
    );
  }

  return (
    <div className="rh-employe-docs">
      <BreadcrumbTrail
        items={[
          { label: "Ressource humaine", to: "/admin/rh/tableau-de-bord" },
          { label: "Employés", to: "/admin/rh/employes" },
          {
            label: employe.fullName || "Détail",
            to: `/admin/rh/employes/${employe.id}`,
          },
          { label: "Documents", current: true },
        ]}
      />

      <div className="rh-employe-docs__title-row">
        <button
          type="button"
          className="rh-employe-docs__back"
          onClick={() => navigate(`/admin/rh/employes/${employe.id}`)}
          aria-label="Retour"
        >
          <IconBackArrow />
        </button>
        <div>
          <h1 className="rh-employe-docs__title">Document d&apos;embauche</h1>
          <p className="rh-employe-docs__subtitle">
            {employe.fullName} — {availableCount} document
            {availableCount > 1 ? "s" : ""}
          </p>
        </div>
      </div>

      <section className="rh-employe-docs__card" aria-label="Liste des documents">
        {documents.every((d) => !d.available) ? (
          <p className="rh-employe-docs__empty">
            Aucun document n&apos;a encore été déposé pour cet employé.
          </p>
        ) : null}

        <ul className="rh-employe-docs__list">
          {documents.map((doc) => (
            <li
              key={doc.id}
              className={`rh-employe-docs__item${
                doc.available ? "" : " rh-employe-docs__item--empty"
              }`}
            >
              <IconPdf />
              <div className="rh-employe-docs__meta">
                <span className="rh-employe-docs__label">{doc.label}</span>
                <span className="rh-employe-docs__name">
                  {doc.name || "Aucun fichier"}
                </span>
              </div>
              <div className="rh-employe-docs__actions">
                <button
                  type="button"
                  className="rh-employe-docs__preview"
                  disabled={!doc.available}
                  title="Aperçu"
                  aria-label={`Aperçu — ${doc.label}`}
                  onClick={() => setPreview(doc)}
                >
                  <IconEye />
                  <span>Voir</span>
                </button>
                <button
                  type="button"
                  className="rh-employe-docs__download"
                  disabled={!doc.available}
                  title="Télécharger"
                  aria-label={`Télécharger — ${doc.label}`}
                  onClick={() => triggerDownload(doc)}
                >
                  <IconDownload />
                </button>
              </div>
            </li>
          ))}
        </ul>

        <div className="rh-employe-docs__footer">
          <button
            type="button"
            className="rh-employe-btn rh-employe-btn--primary"
            onClick={() => navigate(`/admin/rh/employes/${employe.id}/modifier`)}
          >
            Mettre à jour les documents
          </button>
        </div>
      </section>

      <PdfPreviewModal file={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
