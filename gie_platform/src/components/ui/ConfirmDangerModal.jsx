import React from "react";
import SurfaceModal from "./SurfaceModal";

const DELETE_TRASH_SRC = `${import.meta.env.BASE_URL}images/delete/delete_poub.svg`;

const SUBJECT_TITLES = {
  produit: "Supprimer ce produit ?",
  categorie: "Supprimer cette catégorie ?",
  client: "Supprimer ce client ?",
  groupe: "Supprimer ce groupe ?",
  facture: "Supprimer cette facture ?",
  document: "Supprimer ce document ?",
  employe: "Supprimer cet employé ?",
  departement: "Supprimer ce département ?",
  filiale: "Modifier le statut de la filiale ?",
};

const BOUTON_BASE =
  "inline-flex h-10 min-w-[120px] cursor-pointer items-center justify-center !rounded-lg px-4 text-[14px] font-bold no-underline transition-colors disabled:opacity-60";

const BOUTON_ANNULER = `${BOUTON_BASE} !border !border-slate-300 !bg-white !text-slate-700 hover:!bg-slate-50 hover:!text-slate-900`;
const BOUTON_DANGER = `${BOUTON_BASE} !border !border-rose-700 !bg-rose-600 !text-white hover:!bg-rose-700 hover:!text-white`;
const BOUTON_CONFIRMER = `${BOUTON_BASE} !border !border-[#3f6377] !bg-[#557C91] !text-white hover:!bg-[#3f6377] hover:!text-white`;

/**
 * Modale de confirmation (suppression, changement de statut, validation…).
 * Les deux boutons ont des styles distincts : « Annuler » en neutre, l'action en couleur.
 *
 * @param {keyof typeof SUBJECT_TITLES} [subjectType] — titre standard selon l’entité ; sinon utiliser `title`.
 * @param {boolean} [confirmDanger=true] — rouge pour une action destructive, teal sinon.
 */
export default function ConfirmDangerModal({
  open,
  onCancel,
  onConfirm,
  subjectType,
  title,
  message,
  confirmLabel = "Supprimer",
  cancelLabel = "Annuler",
  ariaLabel,
  showIcon = true,
  confirmDanger = true,
}) {
  const resolvedTitle =
    subjectType && SUBJECT_TITLES[subjectType] != null ? SUBJECT_TITLES[subjectType] : title;

  return (
    <SurfaceModal
      open={open}
      onClose={onCancel}
      className="products-modal--center products-modal--delete-surface"
      ariaLabel={ariaLabel}
    >
      <div className="flex flex-col items-center px-6 pb-6 pt-6 text-center">
        {showIcon ? (
          <div className="mb-3" aria-hidden>
            <img src={DELETE_TRASH_SRC} alt="" width={72} height={72} />
          </div>
        ) : null}

        <h3 className="m-0 text-[18px] font-extrabold !text-[#263746]">{resolvedTitle}</h3>
        <p className="m-0 mt-2 max-w-[420px] text-[15px] leading-relaxed text-slate-600">{message}</p>

        <div className="mt-6 flex w-full flex-wrap justify-center gap-3">
          <button type="button" className={BOUTON_ANNULER} onClick={onCancel}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={confirmDanger ? BOUTON_DANGER : BOUTON_CONFIRMER}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </SurfaceModal>
  );
}
