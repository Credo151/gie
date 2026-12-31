import React, { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import { DOCUMENT_ACCEPT } from "../../utils/documentUpload";
import authService from "../../services/authService";
import {
  archiverDossier,
  archiverFichiers,
  createDossier,
  deleteDossier,
  getDossierById,
  getDossiers,
  deleteFichier,
  getFichiersByDossierId,
  moveDossierContent,
  moveFichiers,
  renameDossier,
  uploadFichiers,
} from "../../services/documentsInternesService";
import { canWriteGrant } from "../../utils/companyGrants";

function nomRole(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function utilisateurPeutArchiver() {
  const user = authService.getUser();
  if (!user) return false;
  if (user.role === "company_admin" || user.role === "admin") return true;
  if (user.role !== "company_user") return false;
  const nom = nomRole(user.companyRole?.name);
  return nom === "it" || nom.includes("technique");
}

function estNomArchives(nom) {
  return String(nom || "").trim().toLowerCase() === "archives";
}

function dossierEstArchive(dossier) {
  if (!dossier) return false;
  if (Array.isArray(dossier.chemin) && dossier.chemin.length) {
    return estNomArchives(dossier.chemin[0]?.nom);
  }
  return !dossier.parentId && estNomArchives(dossier.nom);
}

function metaDossier(dossier) {
  const fichiers = Number(dossier?.fichiers) || 0;
  const sous = Number(dossier?.sousDossiers) || 0;
  const morceaux = [];
  if (sous) morceaux.push(`${sous} sous-dossier${sous > 1 ? "s" : ""}`);
  morceaux.push(`${fichiers} fichier${fichiers > 1 ? "s" : ""}`);
  return morceaux.join(" · ");
}

function libelleDossier(dossier) {
  if (Array.isArray(dossier?.chemin) && dossier.chemin.length) {
    return dossier.chemin.map((item) => item.nom).join(" / ");
  }
  return dossier?.nom || "";
}

function FileCard({
  fichier,
  selected,
  menuOpen,
  onToggle,
  onOpenPreview,
  onDelete,
  onMove,
  onArchive,
  onToggleMenu,
}) {
  return (
    <div
      className={`rh-document-file-card${selected ? " rh-document-file-card--selected" : ""}`}
    >
      <div className="rh-document-file-card__bar">
        <label className="rh-document-file-card__check">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggle(fichier.id)}
            aria-label={`Sélectionner ${fichier.nom}`}
          />
        </label>
        <div className="rh-document-file-card__menu-wrap">
          <button
            type="button"
            className="rh-dossier-card__action-btn"
            title="Actions"
            aria-label={`Actions pour ${fichier.nom}`}
            aria-expanded={menuOpen}
            onClick={() => onToggleMenu(fichier.id)}
          >
            ⋮
          </button>
          {menuOpen ? (
            <div className="rh-document-file-card__dropdown" role="menu">
              {onMove ? (
              <button
                type="button"
                className="rh-dossier-card__dropdown-item"
                role="menuitem"
                onClick={() => onMove(fichier.id)}
              >
                Déplacer
              </button>
              ) : null}
              {onArchive ? (
                <button
                  type="button"
                  className="rh-dossier-card__dropdown-item"
                  role="menuitem"
                  onClick={() => onArchive(fichier.id)}
                >
                  Archiver
                </button>
              ) : null}
              {onDelete ? (
              <button
                type="button"
                className="rh-dossier-card__dropdown-item rh-dossier-card__dropdown-item--danger"
                role="menuitem"
                onClick={() => onDelete(fichier.id)}
              >
                Supprimer
              </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        className="rh-document-file-card__open"
        onClick={() => onOpenPreview && onOpenPreview(fichier)}
      >
        <FileIcon />
        <p className="rh-document-file-name" title={fichier.nom}>
          {fichier.nom}
        </p>
      </button>
    </div>
  );
}

function GridViewIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="3" y="3" width="7" height="7" rx="1" fill="currentColor" />
      <rect x="14" y="3" width="7" height="7" rx="1" fill="currentColor" />
      <rect x="3" y="14" width="7" height="7" rx="1" fill="currentColor" />
      <rect x="14" y="14" width="7" height="7" rx="1" fill="currentColor" />
    </svg>
  );
}

function ListViewIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect x="4" y="5" width="16" height="3" rx="1.5" fill="currentColor" />
      <rect x="4" y="10.5" width="16" height="3" rx="1.5" fill="currentColor" />
      <rect x="4" y="16" width="16" height="3" rx="1.5" fill="currentColor" />
    </svg>
  );
}

function DossierRow({ dossier, isSelected, onSelect, onRename, onShare, onDelete, peutEcrire }) {
  return (
    <div
      className={`rh-dossier-row ${isSelected ? "rh-dossier-row--selected" : ""}`}
      onClick={() => onSelect(dossier.id)}
    >
      <div className="rh-dossier-row__main">
        <div>
          <span className="rh-dossier-row__name">{dossier.nom}</span>
          <span className="rh-dossier-row__meta">
            {metaDossier(dossier)}
          </span>
        </div>
      </div>
      <div className="rh-dossier-row__actions">
        {peutEcrire ? (
          <button
            type="button"
            className="rh-dossier-card__action-btn"
            title="Renommer"
            onClick={(event) => {
              event.stopPropagation();
              onRename(dossier.id, dossier.nom);
            }}
          >
            <RenameIcon />
          </button>
        ) : null}
        <button
          type="button"
          className="rh-dossier-card__action-btn"
          title="Copier le lien"
          onClick={(event) => {
            event.stopPropagation();
            onShare(dossier.id);
          }}
        >
          <ShareIcon />
        </button>
        {peutEcrire ? (
          <button
            type="button"
            className="rh-dossier-card__action-btn rh-dossier-card__action-btn--danger"
            title="Supprimer"
            onClick={(event) => {
              event.stopPropagation();
              onDelete(dossier.id);
            }}
          >
            ⋮
          </button>
        ) : null}
      </div>
    </div>
  );
}

function FolderIcon({ isSelected, isHovered }) {
  // Détermine la couleur orange en fonction de l'état
  const orangeColor = isSelected
    ? "var(--brand-primary, #2563EB)"
    : isHovered
      ? "#F5A940"
      : "var(--brand-primary, #2563EB)";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="100"
      height="100"
      viewBox="0 0 100 100"
      fill="none"
    >
      <path
        d="M83.2327 41.6667V37.5C83.2327 34.1848 81.9158 31.0054 79.5716 28.6612C77.2274 26.317 74.0479 25 70.7327 25H44.5699L43.2523 21.0472C42.4227 18.5583 40.831 16.3935 38.7027 14.8595C36.5743 13.3255 34.0173 12.5 31.3938 12.5H16.5661C13.2509 12.5 10.0714 13.817 7.72724 16.1612C5.38303 18.5054 4.06607 21.6848 4.06607 25V79.1667C4.06607 81.3768 4.94404 83.4964 6.50685 85.0592C8.06965 86.622 10.1893 87.5 12.3994 87.5H13.7779C15.7295 87.5 17.6191 86.8151 19.1175 85.5646C20.6158 84.3141 21.6277 82.5775 21.9768 80.6574L27.8219 48.5093C28.171 46.5892 29.183 44.8525 30.6813 43.6021C32.1796 42.3516 34.0693 41.6667 36.0208 41.6667H83.2327Z"
        fill="#BFDBFE"
      />
      <path
        d="M91.7661 41.667H36.0208C34.0693 41.667 32.1796 42.3519 30.6812 43.6023C29.1829 44.8528 28.1709 46.5894 27.8218 48.5095L21.9767 80.6575C21.6276 82.5776 20.6158 84.3143 19.1175 85.5648C17.6192 86.8153 15.7295 87.5003 13.7779 87.5003H81.4705C83.4221 87.5003 85.3117 86.8153 86.81 85.5648C88.3083 84.3143 89.3202 82.5776 89.6693 80.6575L95.8656 46.579C95.9748 45.9786 95.9507 45.3614 95.7951 44.7713C95.6395 44.1812 95.3562 43.6324 94.9651 43.1639C94.5741 42.6953 94.0848 42.3184 93.5321 42.0597C92.9793 41.801 92.3764 41.667 91.7661 41.667Z"
        fill={orangeColor}
      />
    </svg>
  );
}

function RenameIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
    >
      <path
        d="M8.75 3.125C8.58424 3.125 8.42527 3.19085 8.30806 3.30806C8.19085 3.42527 8.125 3.58424 8.125 3.75V5H1.875C1.54348 5 1.22554 5.1317 0.991117 5.36612C0.756696 5.60054 0.625 5.91848 0.625 6.25V13.75C0.625 14.0815 0.756696 14.3995 0.991117 14.6339C1.22554 14.8683 1.54348 15 1.875 15H8.125V16.25C8.125 16.4158 8.19085 16.5747 8.30806 16.6919C8.42527 16.8092 8.58424 16.875 8.75 16.875C8.91576 16.875 9.07473 16.8092 9.19194 16.6919C9.30915 16.5747 9.375 16.4158 9.375 16.25V3.75C9.375 3.58424 9.30915 3.42527 9.19194 3.30806C9.07473 3.19085 8.91576 3.125 8.75 3.125ZM1.875 13.75V6.25H8.125V13.75H1.875ZM19.375 6.25V13.75C19.375 14.0815 19.2433 14.3995 19.0089 14.6339C18.7745 14.8683 18.4565 15 18.125 15H11.25C11.0842 15 10.9253 14.9342 10.8081 14.8169C10.6908 14.6997 10.625 14.5408 10.625 14.375C10.625 14.2092 10.6908 14.0503 10.8081 13.9331C10.9253 13.8158 11.0842 13.75 11.25 13.75H18.125V6.25H11.25C11.0842 6.25 10.9253 6.18415 10.8081 6.06694C10.6908 5.94973 10.625 5.79076 10.625 5.625C10.625 5.45924 10.6908 5.30027 10.8081 5.18306C10.9253 5.06585 11.0842 5 11.25 5H18.125C18.4565 5 18.7745 5.1317 19.0089 5.36612C19.2433 5.60054 19.375 5.91848 19.375 6.25ZM6.875 8.75C6.875 8.91576 6.80915 9.07473 6.69194 9.19194C6.57473 9.30915 6.41576 9.375 6.25 9.375H5.625V11.25C5.625 11.4158 5.55915 11.5747 5.44194 11.6919C5.32473 11.8092 5.16576 11.875 5 11.875C4.83424 11.875 4.67527 11.8092 4.55806 11.6919C4.44085 11.5747 4.375 11.4158 4.375 11.25V9.375H3.75C3.58424 9.375 3.42527 9.30915 3.30806 9.19194C3.19085 9.07473 3.125 8.91576 3.125 8.75C3.125 8.58424 3.19085 8.42527 3.30806 8.30806C3.42527 8.19085 3.58424 8.125 3.75 8.125H6.25C6.41576 8.125 6.57473 8.19085 6.69194 8.30806C6.80915 8.42527 6.875 8.58424 6.875 8.75Z"
        fill="#AF4C0E"
      />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
    >
      <path
        d="M17.9422 8.56754L14.1922 12.3175C14.0749 12.4348 13.9159 12.5007 13.75 12.5007C13.5841 12.5007 13.4251 12.4348 13.3078 12.3175C13.1905 12.2003 13.1247 12.0412 13.1247 11.8753C13.1247 11.7095 13.1905 11.5504 13.3078 11.4332L15.9914 8.75035H12.8906C11.3661 8.74993 9.88475 9.25621 8.67941 10.1896C7.47407 11.123 6.61315 12.4305 6.23203 13.9066C6.19059 14.0672 6.08706 14.2047 5.94421 14.289C5.80136 14.3732 5.63089 14.3973 5.47031 14.3558C5.30973 14.3144 5.17219 14.2108 5.08795 14.068C5.0037 13.9251 4.97965 13.7547 5.02109 13.5941C5.47079 11.8492 6.48809 10.3034 7.91281 9.20021C9.33752 8.09699 11.0887 7.49898 12.8906 7.50035H15.993L13.3078 4.81753C13.2497 4.75947 13.2037 4.69053 13.1723 4.61466C13.1408 4.53879 13.1247 4.45747 13.1247 4.37535C13.1247 4.29323 13.1408 4.21191 13.1723 4.13604C13.2037 4.06017 13.2497 3.99123 13.3078 3.93316C13.4251 3.81588 13.5841 3.75 13.75 3.75C13.8321 3.75 13.9134 3.76618 13.9893 3.7976C14.0652 3.82903 14.1341 3.87509 14.1922 3.93316L17.9422 7.68316C18.0003 7.74121 18.0464 7.81014 18.0779 7.88601C18.1093 7.96188 18.1255 8.04321 18.1255 8.12535C18.1255 8.20748 18.1093 8.28881 18.0779 8.36469C18.0464 8.44056 18.0003 8.50949 17.9422 8.56754ZM15 16.2503H3.125V6.87535C3.125 6.70959 3.05915 6.55062 2.94194 6.43341C2.82473 6.3162 2.66576 6.25035 2.5 6.25035C2.33424 6.25035 2.17527 6.3162 2.05806 6.43341C1.94085 6.55062 1.875 6.70959 1.875 6.87535V16.2503C1.875 16.5819 2.0067 16.8998 2.24112 17.1342C2.47554 17.3687 2.79348 17.5003 3.125 17.5003H15C15.1658 17.5003 15.3247 17.4345 15.4419 17.3173C15.5592 17.2001 15.625 17.0411 15.625 16.8753C15.625 16.7096 15.5592 16.5506 15.4419 16.4334C15.3247 16.3162 15.1658 16.2503 15 16.2503Z"
        fill="#AF4C0E"
      />
    </svg>
  );
}

function CreateFolderIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
    >
      <path
        d="M16.875 5.625H10.2086L8.04141 4C7.82472 3.83832 7.56176 3.75067 7.29141 3.75H3.125C2.79348 3.75 2.47554 3.8817 2.24112 4.11612C2.0067 4.35054 1.875 4.66848 1.875 5V15.625C1.875 15.9565 2.0067 16.2745 2.24112 16.5089C2.47554 16.7433 2.79348 16.875 3.125 16.875H16.9445C17.2575 16.8746 17.5575 16.7501 17.7788 16.5288C18.0001 16.3075 18.1246 16.0075 18.125 15.6945V6.875C18.125 6.54348 17.9933 6.22554 17.7589 5.99112C17.5245 5.7567 17.2065 5.625 16.875 5.625ZM16.875 15.625H3.125V5H7.29141L9.45859 6.625C9.67528 6.78668 9.93824 6.87433 10.2086 6.875H16.875V15.625ZM12.5 11.25C12.5 11.4158 12.4342 11.5747 12.3169 11.6919C12.1997 11.8092 12.0408 11.875 11.875 11.875H10.625V13.125C10.625 13.2908 10.5592 13.4497 10.4419 13.5669C10.3247 13.6842 10.1658 13.75 10 13.75C9.83424 13.75 9.67527 13.6842 9.55806 13.5669C9.44085 13.4497 9.375 13.2908 9.375 13.125V11.875H8.125C7.95924 11.875 7.80027 11.8092 7.68306 11.6919C7.56585 11.5747 7.5 11.4158 7.5 11.25C7.5 11.0842 7.56585 10.9253 7.68306 10.8081C7.80027 10.6908 7.95924 10.625 8.125 10.625H9.375V9.375C9.375 9.20924 9.44085 9.05027 9.55806 8.93306C9.67527 8.81585 9.83424 8.75 10 8.75C10.1658 8.75 10.3247 8.81585 10.4419 8.93306C10.5592 9.05027 10.625 9.20924 10.625 9.375V10.625H11.875C12.0408 10.625 12.1997 10.6908 12.3169 10.8081C12.4342 10.9253 12.5 11.0842 12.5 11.25Z"
        fill="var(--Couleurs-Primaire-950, #1E3A8A)"
      />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="82"
      height="102"
      viewBox="0 0 82 102"
      fill="none"
    >
      <path
        d="M80.8177 0.5V101.5H5.41736V0.5H80.8177Z"
        fill="white"
        stroke="#93C5FD"
      />
      <path d="M41.5962 8.87109H0V32.4211H41.5962V8.87109Z" fill="#BFDBFE" />
      <path
        d="M9.97062 14.6611H12.3786V22.2359C12.3786 23.2264 12.2914 23.9882 12.1174 24.5214C11.8833 25.218 11.4589 25.7771 10.844 26.1988C10.229 26.6206 9.41828 26.8314 8.41161 26.8314C7.23072 26.8314 6.32201 26.5008 5.68534 25.8396C5.04867 25.1785 4.72753 24.2085 4.72217 22.9297L6.99952 22.6685C7.02667 23.3542 7.1273 23.8386 7.30152 24.1215C7.56272 24.5514 7.95987 24.7663 8.49323 24.7663C9.03196 24.7663 9.4128 24.6126 9.63598 24.3051C9.85904 23.9977 9.97064 23.3597 9.97064 22.391L9.97062 14.6611Z"
        fill="var(--brand-primary, #2563EB)"
      />
      <path
        d="M14.9497 26.6273V14.6611H18.8269C20.2961 14.6611 21.2538 14.7211 21.7001 14.8407C22.3857 15.0203 22.9598 15.4108 23.4224 16.012C23.8848 16.6134 24.1162 17.3902 24.1162 18.3424C24.1162 19.077 23.9827 19.6947 23.7162 20.1953C23.4495 20.696 23.1107 21.0891 22.7 21.3748C22.289 21.6604 21.8715 21.8496 21.447 21.942C20.8702 22.0563 20.0349 22.1135 18.9411 22.1135H17.3658V26.6273H14.9497ZM17.3658 16.6854V20.081H18.6881C19.6403 20.081 20.277 20.0185 20.5981 19.8933C20.9191 19.7682 21.1708 19.5723 21.3532 19.3056C21.5354 19.039 21.6266 18.7289 21.6266 18.3751C21.6266 17.9398 21.4987 17.5806 21.243 17.2976C20.9871 17.0148 20.6634 16.8379 20.2716 16.7671C19.9831 16.7127 19.4036 16.6854 18.533 16.6854L17.3658 16.6854Z"
        fill="var(--brand-primary, #2563EB)"
      />
      <path
        d="M31.6665 22.2287V20.2126H36.8741V24.9795C36.3681 25.4692 35.6347 25.9005 34.6743 26.2732C33.7138 26.6459 32.7411 26.8323 31.7562 26.8323C30.5046 26.8323 29.4136 26.5699 28.4831 26.0447C27.5525 25.5196 26.8532 24.7686 26.3853 23.7918C25.9173 22.8151 25.6833 21.7526 25.6833 20.6044C25.6833 19.3583 25.9445 18.2509 26.467 17.2822C26.9893 16.3137 27.7538 15.5709 28.7606 15.0539C29.5279 14.6567 30.4829 14.458 31.6256 14.458C33.1112 14.458 34.2715 14.7696 35.1069 15.3926C35.9422 16.0158 36.4795 16.8769 36.719 17.976L34.3193 18.425C34.1505 17.8373 33.8336 17.3734 33.3683 17.0333C32.9031 16.6932 32.3221 16.5231 31.6256 16.5231C30.5699 16.5231 29.7306 16.8578 29.1075 17.5271C28.4844 18.1964 28.1729 19.1896 28.1729 20.5064C28.1729 21.9267 28.4884 22.9919 29.1198 23.702C29.7509 24.4121 30.578 24.7672 31.6011 24.7672C32.1072 24.7672 32.6146 24.668 33.1235 24.4693C33.6322 24.2707 34.0689 24.0299 34.4335 23.7469V22.2287H31.6665Z"
        fill="var(--brand-primary, #2563EB)"
      />
      <path
        d="M73.1164 62.6172H13.1183V93.969H73.1164V62.6172Z"
        fill="#BFDBFE"
      />
      <path d="M13.1183 51.6932V47.8184H73.1164V51.6932" fill="#BFDBFE" />
      <path d="M13.1183 59.1551V55.2803H73.1164V59.1551" fill="#BFDBFE" />
      <path d="M13.1183 45.6334V37.8838H73.1164V45.6334" fill="#BFDBFE" />
      <path
        d="M73.1165 26.6289H45.2281V32.4208H73.1165V26.6289Z"
        fill="#BFDBFE"
      />
      <path d="M45.2281 24.8358V19.0439H73.1165V24.8358" fill="#BFDBFE" />
      <path d="M45.2281 14.663V8.87109H73.1165V14.663" fill="#BFDBFE" />
    </svg>
  );
}

function DossierCard({
  dossier,
  isSelected,
  onSelect,
  onRename,
  onShare,
  onDelete,
  onMove,
  onArchive,
  showActionsMenu,
  onToggleActionsMenu,
  peutEcrire,
}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <div
      className={`rh-dossier-card ${isSelected ? "rh-dossier-card--selected" : ""} ${isHovered ? "rh-dossier-card--hovered" : ""}`}
      onClick={() => onSelect(dossier.id)}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <FolderIcon isSelected={isSelected} isHovered={isHovered} />
      <h3 className="rh-dossier-card__name">{dossier.nom}</h3>
      <div className="rh-dossier-card__actions">
        {peutEcrire ? (
          <button
            type="button"
            className="rh-dossier-card__action-btn"
            title="Renommer"
            onClick={(event) => {
              event.stopPropagation();
              onRename(dossier.id, dossier.nom);
            }}
          >
            <RenameIcon />
          </button>
        ) : null}
        <button
          type="button"
          className="rh-dossier-card__action-btn"
          title="Copier le lien"
          onClick={(event) => {
            event.stopPropagation();
            onShare(dossier.id);
          }}
        >
          <ShareIcon />
        </button>
        {peutEcrire ? (
        <div className="rh-dossier-card__actions-menu-wrapper">
          <button
            type="button"
            className="rh-dossier-card__action-btn rh-dossier-card__action-btn--danger"
            title="Plus d’actions"
            onClick={(event) => {
              event.stopPropagation();
              onToggleActionsMenu(showActionsMenu === dossier.id ? null : dossier.id);
            }}
          >
            ⋮
          </button>
          {showActionsMenu === dossier.id ? (
            <div
              className="rh-dossier-card__actions-dropdown"
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="rh-dossier-card__dropdown-item"
                onClick={(event) => {
                  event.stopPropagation();
                  onMove(dossier.id);
                }}
              >
                Déplacer
              </button>
              {onArchive ? (
                <button
                  type="button"
                  className="rh-dossier-card__dropdown-item"
                  onClick={(event) => {
                    event.stopPropagation();
                    onArchive(dossier.id);
                  }}
                >
                  Archiver
                </button>
              ) : null}
              <button
                type="button"
                className="rh-dossier-card__dropdown-item rh-dossier-card__dropdown-item--danger"
                onClick={(event) => {
                  event.stopPropagation();
                  onDelete(dossier.id);
                }}
              >
                Supprimer
              </button>
            </div>
          ) : null}
        </div>
        ) : null}
      </div>
    </div>
  );
}

export default function GestionDocumentsInternes() {
  const peutEcrire = canWriteGrant(authService.getUser(), "administrations.documents-internes");
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedId, setSelectedId] = useState(() => {
    const fromUrl = Number(searchParams.get("dossier"));
    return Number.isFinite(fromUrl) && fromUrl > 0 ? fromUrl : null;
  });
  const [viewMode, setViewMode] = useState("grid");
  const [previewFile, setPreviewFile] = useState(null);
  const [fichiers, setFichiers] = useState([]);
  const [dossiers, setDossiers] = useState([]);
  const [sousDossiers, setSousDossiers] = useState([]);
  const [dossierCourant, setDossierCourant] = useState(null);
  const [destinations, setDestinations] = useState([]);
  const [docsLoading, setDocsLoading] = useState(true);
  const [docsError, setDocsError] = useState("");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renamingDossierId, setRenamingDossierId] = useState(null);
  const [newDossierName, setNewDossierName] = useState("");
  const [showActionsMenu, setShowActionsMenu] = useState(null);
  const [selectedFileIds, setSelectedFileIds] = useState([]);
  const [fileMenuId, setFileMenuId] = useState(null);
  const [moveFileIds, setMoveFileIds] = useState(null);
  const [lienPartage, setLienPartage] = useState(null);
  const fileInputRef = useRef(null);
  const selectedDossier = dossierCourant;

  const refreshDossiers = useCallback(async () => {
    const rows = await getDossiers();
    const list = Array.isArray(rows) ? rows : [];
    setDossiers(list);
    return list;
  }, []);

  const chargerDossier = useCallback(async (id) => {
    const [dossier, enfants, files] = await Promise.all([
      getDossierById(id),
      getDossiers({ parentId: id }),
      getFichiersByDossierId(id),
    ]);
    const listeFichiers = Array.isArray(files) ? files : [];
    setDossierCourant(dossier);
    setSousDossiers(Array.isArray(enfants) ? enfants : []);
    setFichiers(listeFichiers);
    setSelectedFileIds((prev) =>
      prev.filter((fileId) => listeFichiers.some((fichier) => String(fichier.id) === fileId)),
    );
    return dossier;
  }, []);

  const openDossier = (id) => {
    setSelectedId(id);
    setShowActionsMenu(null);
    setSelectedFileIds([]);
    setFileMenuId(null);
    setMoveFileIds(null);
    if (id) setSearchParams({ dossier: String(id) });
    else setSearchParams({});
  };

  useEffect(() => {
    if (fileMenuId == null) return undefined;
    const close = (event) => {
      if (event.target.closest(".rh-document-file-card__menu-wrap")) return;
      setFileMenuId(null);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [fileMenuId]);

  useEffect(() => {
    let cancelled = false;
    setDocsLoading(true);
    refreshDossiers()
      .then(() => {
        if (!cancelled) setDocsError("");
      })
      .catch((err) => {
        if (!cancelled) setDocsError(err?.message || "Impossible de charger les dossiers");
      })
      .finally(() => {
        if (!cancelled) setDocsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshDossiers]);

  useEffect(() => {
    if (!selectedId) {
      setDossierCourant(null);
      setSousDossiers([]);
      setFichiers([]);
      return undefined;
    }
    let cancelled = false;
    chargerDossier(selectedId)
      .then(() => {
        if (!cancelled) setDocsError("");
      })
      .catch((err) => {
        if (!cancelled) {
          setDossierCourant(null);
          setSousDossiers([]);
          setFichiers([]);
          setDocsError(err?.message || "Impossible de charger le dossier");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, chargerDossier]);

  useEffect(() => {
    return () => {
      fichiers.forEach((fichier) => {
        if (fichier.isLocal && fichier.url) {
          URL.revokeObjectURL(fichier.url);
        }
      });
    };
  }, [fichiers]);

  const handleOpenFilePicker = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = async (event) => {
    const selectedFiles = Array.from(event.target.files || []);
    event.target.value = "";
    if (!selectedFiles.length || !selectedId) return;
    try {
      await uploadFichiers(selectedId, selectedFiles);
      await Promise.all([chargerDossier(selectedId), refreshDossiers()]);
      setDocsError("");
    } catch (err) {
      setDocsError(err?.message || "Impossible d’ajouter les fichiers");
    }
  };

  const handleCreateDossier = () => {
    setNewDossierName("");
    setShowCreateModal(true);
  };

  const confirmCreate = async () => {
    const nom = newDossierName.trim();
    if (!nom) return;
    try {
      await createDossier(nom, selectedId);
      if (selectedId) await chargerDossier(selectedId);
      await refreshDossiers();
      setDocsError("");
      setShowCreateModal(false);
      setNewDossierName("");
    } catch (err) {
      setDocsError(err?.message || "Impossible de créer le dossier");
    }
  };

  const handleRenameDossier = (dossierId, currentName) => {
    setRenamingDossierId(dossierId);
    setNewDossierName(currentName);
    setShowRenameModal(true);
    setShowActionsMenu(null);
  };

  const confirmRename = async () => {
    const nom = newDossierName.trim();
    if (nom && renamingDossierId !== null) {
      try {
        await renameDossier(renamingDossierId, nom);
        if (selectedId) await chargerDossier(selectedId);
        await refreshDossiers();
        setDocsError("");
      } catch (err) {
        setDocsError(err?.message || "Impossible de renommer le dossier");
      }
    }
    setShowRenameModal(false);
    setRenamingDossierId(null);
    setNewDossierName("");
  };

  const handleShareDossier = async (dossierId) => {
    setShowActionsMenu(null);
    try {
      const dossier = await getDossierById(dossierId);
      if (!dossier) return;
      const link = `${window.location.origin}/admin/administrations/documents-internes?dossier=${dossier.id}`;
      let copie = false;
      try {
        await navigator.clipboard.writeText(link);
        copie = true;
      } catch {
        copie = false;
      }
      setLienPartage({ nom: dossier.nom, link, copie });
    } catch (err) {
      setDocsError(err?.message || "Impossible de partager le dossier");
    }
  };

  const copierLienPartage = async () => {
    if (!lienPartage?.link) return;
    try {
      await navigator.clipboard.writeText(lienPartage.link);
      setLienPartage((actuel) => (actuel ? { ...actuel, copie: true } : actuel));
    } catch {
      setLienPartage((actuel) => (actuel ? { ...actuel, copie: false } : actuel));
    }
  };

  const trouverDossier = (dossierId) =>
    sousDossiers.find((item) => String(item.id) === String(dossierId))
    || dossiers.find((item) => String(item.id) === String(dossierId))
    || (dossierCourant && String(dossierCourant.id) === String(dossierId) ? dossierCourant : null);

  const handleDeleteDossier = async (dossierId) => {
    const dossier = trouverDossier(dossierId);
    const fichiers = Number(dossier?.fichiers) || 0;
    const sous = Number(dossier?.sousDossiers) || 0;
    const details = [
      sous ? `${sous} sous-dossier${sous > 1 ? "s" : ""}` : "",
      fichiers ? `${fichiers} fichier${fichiers > 1 ? "s" : ""}` : "",
    ].filter(Boolean);
    const detail = details.length ? ` et ${details.join(" et ")}` : "";
    if (!window.confirm(`Supprimer le dossier « ${dossier?.nom || ""} »${detail} ?`)) {
      setShowActionsMenu(null);
      return;
    }
    try {
      await deleteDossier(dossierId);
      if (String(selectedId) === String(dossierId)) {
        openDossier(dossierCourant?.parentId || null);
      } else if (selectedId) {
        await chargerDossier(selectedId);
      }
      await refreshDossiers();
      setDocsError("");
    } catch (err) {
      setDocsError(err?.message || "Impossible de supprimer le dossier");
    }
    setShowActionsMenu(null);
  };

  const reloadFichiers = async () => {
    if (!selectedId) return;
    await Promise.all([chargerDossier(selectedId), refreshDossiers()]);
  };

  const toggleFileSelection = (fichierId) => {
    const key = String(fichierId);
    setFileMenuId(null);
    setSelectedFileIds((prev) =>
      prev.includes(key) ? prev.filter((id) => id !== key) : [...prev, key],
    );
  };

  const toggleAllFiles = () => {
    setFileMenuId(null);
    setSelectedFileIds((prev) =>
      fichiers.length && prev.length === fichiers.length
        ? []
        : fichiers.map((fichier) => String(fichier.id)),
    );
  };

  const handleDeleteFichiers = async (ids) => {
    const keys = (Array.isArray(ids) ? ids : [ids]).map(String);
    const rows = fichiers.filter((fichier) => keys.includes(String(fichier.id)));
    if (!rows.length || !selectedId) return;
    const message =
      rows.length === 1
        ? `Supprimer « ${rows[0].nom} » ?`
        : `Supprimer ces ${rows.length} documents ?`;
    if (!window.confirm(message)) {
      setFileMenuId(null);
      return;
    }
    try {
      await Promise.all(rows.map((fichier) => deleteFichier(selectedId, fichier.id)));
      await reloadFichiers();
      setDocsError("");
    } catch (err) {
      setDocsError(err?.message || "Impossible de supprimer les documents");
      try {
        await reloadFichiers();
      } catch {
        /* le message d’erreur ci-dessus reste affiché */
      }
    }
    setFileMenuId(null);
  };

  const handleArchiveDossier = async (dossierId) => {
    const dossier = trouverDossier(dossierId);
    const nom = dossier?.nom || "ce dossier";
    if (!window.confirm(
      `Archiver le contenu du dossier « ${nom} » ?\nLes fichiers iront dans Archives, en gardant leur classement, puis l'année.\nLe contrat lié sera clôturé : expiré si sa date est dépassée, sinon résilié.\nLe dossier de travail reste en place.`,
    )) {
      setShowActionsMenu(null);
      return;
    }
    try {
      await archiverDossier(dossierId);
      if (selectedId) await chargerDossier(selectedId);
      await refreshDossiers();
      setSelectedFileIds([]);
      setDocsError("");
    } catch (err) {
      setDocsError(err?.message || "Impossible d'archiver le dossier");
    }
    setShowActionsMenu(null);
  };

  const handleArchiveFichiers = async (ids) => {
    const keys = (Array.isArray(ids) ? ids : [ids]).map(String);
    const rows = fichiers.filter((fichier) => keys.includes(String(fichier.id)));
    if (!rows.length || !selectedId) return;
    const message = rows.length === 1
      ? `Archiver « ${rows[0].nom} » ?\nLe fichier ira dans Archives, en gardant son classement, puis l'année.\nLe contrat lié sera clôturé : expiré si sa date est dépassée, sinon résilié.`
      : `Archiver ces ${rows.length} documents ?\nIls iront dans Archives.\nLes contrats liés seront clôturés : expirés si leur date est dépassée, sinon résiliés.`;
    if (!window.confirm(message)) {
      setFileMenuId(null);
      return;
    }
    try {
      await archiverFichiers(selectedId, rows.map((fichier) => fichier.id));
      await reloadFichiers();
      setSelectedFileIds([]);
      setDocsError("");
    } catch (err) {
      setDocsError(err?.message || "Impossible d'archiver les documents");
    }
    setFileMenuId(null);
  };

  const openMoveFichiers = async (ids) => {
    const keys = (Array.isArray(ids) ? ids : [ids]).map(String).filter(Boolean);
    if (!keys.length) return;
    setFileMenuId(null);
    try {
      const tous = await getDossiers({ tous: true });
      setDestinations(
        (Array.isArray(tous) ? tous : []).filter(
          (dossier) => String(dossier.id) !== String(selectedId),
        ),
      );
      setMoveFileIds(keys);
      setDocsError("");
    } catch (err) {
      setDocsError(err?.message || "Impossible de charger les dossiers");
    }
  };

  const confirmMoveFichiers = async (targetId) => {
    if (!selectedId || !moveFileIds?.length) return;
    try {
      await moveFichiers(selectedId, moveFileIds, targetId);
      await reloadFichiers();
      setDocsError("");
      setMoveFileIds(null);
    } catch (err) {
      setDocsError(err?.message || "Impossible de déplacer les documents");
    }
  };

  const handleMoveDossier = async (dossierId) => {
    const others = dossiers.filter((item) => String(item.id) !== String(dossierId));
    if (!others.length) {
      setDocsError("Aucun autre dossier pour recevoir les fichiers.");
      setShowActionsMenu(null);
      return;
    }
    const choice = window.prompt(
      `Déplacer le contenu vers quel dossier ?\n${others
        .map((item) => `${item.id} — ${item.nom}`)
        .join("\n")}`,
    );
    const targetId = Number(choice);
    if (!Number.isFinite(targetId) || !others.some((item) => Number(item.id) === targetId)) {
      setShowActionsMenu(null);
      return;
    }
    try {
      await moveDossierContent(dossierId, targetId);
      if (String(selectedId) === String(dossierId)) openDossier(targetId);
      else if (selectedId) await chargerDossier(selectedId);
      await refreshDossiers();
      setDocsError("");
    } catch (err) {
      setDocsError(err?.message || "Impossible de déplacer le dossier");
    }
    setShowActionsMenu(null);
  };

  const peutArchiver = utilisateurPeutArchiver();
  const dansArchives = dossierEstArchive(selectedDossier);
  const archiverDossierSiPossible = (dossier) => (
    peutArchiver && !dansArchives && !dossierEstArchive(dossier) ? handleArchiveDossier : undefined
  );

  function dossierPourAction() {
    if (showActionsMenu != null) {
      const fromMenu = dossiers.find((item) => String(item.id) === String(showActionsMenu));
      if (fromMenu) return fromMenu;
    }
    if (dossiers.length === 1) return dossiers[0];
    return null;
  }

  return (
    <div className="rh-documents-rh">
      <input
        ref={fileInputRef}
        type="file"
        accept={DOCUMENT_ACCEPT}
        multiple
        hidden
        onChange={handleFileInputChange}
      />
      <BreadcrumbTrail
        items={[
          {
            label: "Administrations",
            to: "/admin/administrations/gestion-contrats",
          },
          {
            label: "Gestion des documents internes",
            to: "/admin/administrations/documents-internes",
            current: !selectedDossier,
          },
          ...(selectedDossier
            ? [{ label: selectedDossier.nom, current: true }]
            : []),
        ]}
        onLinkClick={() => openDossier(null)}
      />

      {selectedDossier ? (
        <>
          <div className="rh-documents-folder-header">
            <div className="rh-documents-folder-header__left">
              <button
                type="button"
                className="rh-documents-back-btn"
                onClick={() => openDossier(selectedDossier.parentId || null)}
              >
                ←
              </button>
              <span className="rh-documents-folder-title">
                {libelleDossier(selectedDossier)}
              </span>
            </div>

            <div className="rh-documents-folder-header__actions">
              {peutEcrire ? (
              <button
                type="button"
                className="rh-documents-create-btn"
                onClick={handleCreateDossier}
              >
                <CreateFolderIcon />
                <span>Créer un sous-dossier</span>
              </button>
              ) : null}
              {peutEcrire ? (
              <button
                type="button"
                className="rh-documents-create-btn"
                onClick={handleOpenFilePicker}
              >
                <CreateFolderIcon />
                <span>Ajouter un fichier</span>
              </button>
              ) : null}
              {peutEcrire ? (
              <button
                type="button"
                className="rh-documents-action-btn"
                onClick={() => handleRenameDossier(selectedDossier.id, selectedDossier.nom)}
              >
                Renommer
              </button>
              ) : null}
              <button
                type="button"
                className="rh-documents-action-btn"
                onClick={() => handleShareDossier(selectedDossier.id)}
              >
                Copier le lien
              </button>
              {peutEcrire && peutArchiver && !dansArchives ? (
                <button
                  type="button"
                  className="rh-documents-action-btn"
                  onClick={() => handleArchiveDossier(selectedDossier.id)}
                >
                  Archiver
                </button>
              ) : null}
              {peutEcrire ? (
              <button
                type="button"
                className="rh-documents-action-btn rh-documents-action-btn--danger"
                onClick={() => handleDeleteDossier(selectedDossier.id)}
              >
                Supprimer
              </button>
              ) : null}
            </div>
          </div>

          {docsError ? <p className="administrations-documents-empty">{docsError}</p> : null}
          {sousDossiers.length ? (
            <div className="rh-documents-grid">
              {sousDossiers.map((dossier) => (
                <DossierCard
                  key={dossier.id}
                  dossier={dossier}
                  isSelected={false}
                  onSelect={openDossier}
                  onRename={handleRenameDossier}
                  onShare={handleShareDossier}
                  onDelete={handleDeleteDossier}
                  onMove={handleMoveDossier}
                  onArchive={archiverDossierSiPossible(dossier)}
                  showActionsMenu={showActionsMenu}
                  onToggleActionsMenu={setShowActionsMenu}
                  peutEcrire={peutEcrire}
                />
              ))}
            </div>
          ) : null}
          {fichiers.length ? (
            <div className="rh-documents-file-selection">
              <label className="rh-document-file-card__check">
                <input
                  type="checkbox"
                  checked={selectedFileIds.length === fichiers.length}
                  ref={(input) => {
                    if (input) {
                      input.indeterminate =
                        selectedFileIds.length > 0 &&
                        selectedFileIds.length < fichiers.length;
                    }
                  }}
                  onChange={toggleAllFiles}
                  aria-label="Sélectionner tous les documents"
                />
                <span>
                  {selectedFileIds.length
                    ? `${selectedFileIds.length} document${selectedFileIds.length > 1 ? "s" : ""} sélectionné${selectedFileIds.length > 1 ? "s" : ""}`
                    : "Tout sélectionner"}
                </span>
              </label>
              {peutEcrire && selectedFileIds.length ? (
                <>
                  <button
                    type="button"
                    className="rh-documents-action-btn"
                    onClick={() => openMoveFichiers(selectedFileIds)}
                  >
                    Déplacer
                  </button>
                  {peutArchiver && !dansArchives ? (
                    <button
                      type="button"
                      className="rh-documents-action-btn"
                      onClick={() => handleArchiveFichiers(selectedFileIds)}
                    >
                      Archiver
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className="rh-documents-action-btn rh-documents-action-btn--danger"
                    onClick={() => handleDeleteFichiers(selectedFileIds)}
                  >
                    Supprimer
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
          <div className="rh-documents-files-grid">
            {fichiers.length ? (
              fichiers.map((fichier) => (
                <FileCard
                  key={fichier.id}
                  fichier={fichier}
                  selected={selectedFileIds.includes(String(fichier.id))}
                  menuOpen={String(fileMenuId) === String(fichier.id)}
                  onToggle={toggleFileSelection}
                  onOpenPreview={setPreviewFile}
                  onDelete={peutEcrire ? handleDeleteFichiers : undefined}
                  onMove={peutEcrire ? openMoveFichiers : undefined}
                  onArchive={peutEcrire && peutArchiver && !dansArchives ? handleArchiveFichiers : undefined}
                  onToggleMenu={(id) =>
                    setFileMenuId((current) =>
                      String(current) === String(id) ? null : id,
                    )
                  }
                />
              ))
            ) : sousDossiers.length ? null : (
              <p className="administrations-documents-empty">Ce dossier est vide.</p>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="rh-documents-header">
            {peutEcrire ? (
            <button
              type="button"
              className="rh-documents-create-btn"
              onClick={handleCreateDossier}
            >
              <CreateFolderIcon />
              <span>Créer un dossier</span>
            </button>
            ) : <span />}

            <div className="rh-documents-actions">
              <div className="rh-documents-view-toggle">
                <button
                  type="button"
                  className={`rh-documents-view-toggle__button ${viewMode === "grid" ? "rh-documents-view-toggle__button--active" : ""}`}
                  onClick={() => setViewMode("grid")}
                  title="Vue grille"
                >
                  <GridViewIcon />
                </button>
                <button
                  type="button"
                  className={`rh-documents-view-toggle__button ${viewMode === "list" ? "rh-documents-view-toggle__button--active" : ""}`}
                  onClick={() => setViewMode("list")}
                  title="Vue liste"
                >
                  <ListViewIcon />
                </button>
              </div>
              {peutEcrire ? (
              <button
                type="button"
                className="rh-documents-action-btn"
                title="Renommer"
                onClick={() => {
                  const dossier = dossierPourAction();
                  if (!dossier) {
                    setDocsError("Ouvrez un dossier, ou utilisez les icônes sur sa carte.");
                    return;
                  }
                  handleRenameDossier(dossier.id, dossier.nom);
                }}
              >
                Renommer
              </button>
              ) : null}
              <button
                type="button"
                className="rh-documents-action-btn"
                title="Copier le lien"
                onClick={() => {
                  const dossier = dossierPourAction();
                  if (!dossier) {
                    setDocsError("Ouvrez un dossier, ou utilisez les icônes sur sa carte.");
                    return;
                  }
                  handleShareDossier(dossier.id);
                }}
              >
                Copier le lien
              </button>
              {peutEcrire ? (
              <button
                type="button"
                className="rh-documents-action-btn rh-documents-action-btn--danger"
                title="Supprimer"
                onClick={() => {
                  const dossier = dossierPourAction();
                  if (!dossier) {
                    setDocsError("Ouvrez un dossier, ou utilisez les icônes sur sa carte.");
                    return;
                  }
                  handleDeleteDossier(dossier.id);
                }}
              >
                Supprimer
              </button>
              ) : null}
            </div>
          </div>

          {docsLoading ? <p className="administrations-documents-empty">Chargement des dossiers…</p> : null}
          {docsError ? <p className="administrations-documents-empty">{docsError}</p> : null}
          {!docsLoading && !dossiers.length ? (
            <p className="administrations-documents-empty">Aucun dossier pour le moment.</p>
          ) : null}
          {viewMode === "grid" ? (
            <div className="rh-documents-grid">
              {dossiers.map((dossier) => (
                <DossierCard
                  key={dossier.id}
                  dossier={dossier}
                  isSelected={selectedId === dossier.id}
                  onSelect={openDossier}
                  onRename={handleRenameDossier}
                  onShare={handleShareDossier}
                  onDelete={handleDeleteDossier}
                  onMove={handleMoveDossier}
                  onArchive={archiverDossierSiPossible(dossier)}
                  showActionsMenu={showActionsMenu}
                  onToggleActionsMenu={setShowActionsMenu}
                  peutEcrire={peutEcrire}
                />
              ))}
            </div>
          ) : (
            <div className="rh-documents-list">
              {dossiers.map((dossier) => (
                <DossierRow
                  key={dossier.id}
                  dossier={dossier}
                  isSelected={selectedId === dossier.id}
                  onSelect={openDossier}
                  onRename={handleRenameDossier}
                  onShare={handleShareDossier}
                  onDelete={handleDeleteDossier}
                  onMove={handleMoveDossier}
                  peutEcrire={peutEcrire}
                />
              ))}
            </div>
          )}
        </>
      )}
      {previewFile && (
        <PdfPreviewModal
          file={previewFile}
          onClose={() => setPreviewFile(null)}
        />
      )}

      {moveFileIds ? (
        <div
          className="rh-rename-modal-overlay"
          onClick={() => setMoveFileIds(null)}
        >
          <div className="rh-rename-modal" onClick={(event) => event.stopPropagation()}>
            <h3>
              {moveFileIds.length > 1
                ? `Déplacer ${moveFileIds.length} documents`
                : "Déplacer le document"}
            </h3>
            {destinations.length ? (
              <div className="rh-documents-move-list">
                {destinations.map((dossier) => (
                  <button
                    key={dossier.id}
                    type="button"
                    onClick={() => confirmMoveFichiers(dossier.id)}
                  >
                    {libelleDossier(dossier)}
                  </button>
                ))}
              </div>
            ) : (
              <p>Créez un autre dossier pour recevoir ces documents.</p>
            )}
            <div className="rh-rename-modal__actions">
              <button type="button" onClick={() => setMoveFileIds(null)}>Annuler</button>
            </div>
          </div>
        </div>
      ) : null}

      {showCreateModal ? (
        <div
          className="rh-rename-modal-overlay"
          onClick={() => setShowCreateModal(false)}
        >
          <div className="rh-rename-modal" onClick={(event) => event.stopPropagation()}>
            <h3>{selectedId ? "Créer un sous-dossier" : "Créer un dossier"}</h3>
            <input
              type="text"
              value={newDossierName}
              onChange={(event) => setNewDossierName(event.target.value)}
              placeholder="Nom du dossier"
              autoFocus
              onKeyDown={(event) => event.key === "Enter" && confirmCreate()}
            />
            <div className="rh-rename-modal__actions">
              <button type="button" onClick={confirmCreate}>Créer</button>
              <button type="button" onClick={() => setShowCreateModal(false)}>Annuler</button>
            </div>
          </div>
        </div>
      ) : null}

      {lienPartage ? (
        <div
          className="rh-rename-modal-overlay"
          onClick={() => setLienPartage(null)}
        >
          <div
            className="rh-rename-modal rh-share-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="partage-dossier-titre"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 id="partage-dossier-titre">Copier le lien de « {lienPartage.nom} »</h3>
            <input
              type="text"
              readOnly
              value={lienPartage.link}
              aria-label="Lien du dossier"
              onFocus={(event) => event.target.select()}
            />
            <p className={lienPartage.copie ? "rh-share-modal__status rh-share-modal__status--ok" : "rh-share-modal__status"}>
              {lienPartage.copie
                ? "Lien copié."
                : "Sélectionnez le lien, puis copiez-le."}
            </p>
            <div className="rh-rename-modal__actions">
              <button type="button" onClick={copierLienPartage}>Copier le lien</button>
              <button type="button" onClick={() => setLienPartage(null)}>Fermer</button>
            </div>
          </div>
        </div>
      ) : null}

      {showRenameModal && (
        <div
          className="rh-rename-modal-overlay"
          onClick={() => setShowRenameModal(false)}
        >
          <div className="rh-rename-modal" onClick={(e) => e.stopPropagation()}>
            <h3>Renommer le dossier</h3>
            <input
              type="text"
              value={newDossierName}
              onChange={(e) => setNewDossierName(e.target.value)}
              placeholder="Nouveau nom"
              autoFocus
              onKeyPress={(e) => e.key === "Enter" && confirmRename()}
            />
            <div className="rh-rename-modal__actions">
              <button onClick={confirmRename}>Renommer</button>
              <button onClick={() => setShowRenameModal(false)}>Annuler</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PdfPreviewModal({ file, onClose }) {
  if (!file) return null;

  // Use provided URL or a sample PDF if none provided
  const src =
    file.url ||
    "https://mozilla.github.io/pdf.js/web/compressed.tracemonkey-pldi-09.pdf";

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
          <h3 className="rh-pdf-preview-modal__title">{file.nom}</h3>
        </header>
        <div className="rh-pdf-preview-modal__body">
          <iframe src={src} frameBorder="0" title={file.nom} />
        </div>
      </div>
    </div>
  );
}
