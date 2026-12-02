import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { REJECTION_REASONS } from "../../../constants/applicationReasons";

const CHAMP =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[14px] font-medium text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#557C91]";

/** Refus d'une demande : au moins un motif, et un message si « Autre » est coché. */
export default function RejectApplicationModal({
  open,
  companyName,
  contactEmail,
  initialNote = "",
  working = false,
  error = "",
  onCancel,
  onConfirm,
}) {
  const [reasons, setReasons] = useState([]);
  const [message, setMessage] = useState("");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    if (!open) return undefined;
    setReasons([]);
    setMessage("");
    setNote(initialNote);
    setLocalError("");
    const precedent = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => {
      if (event.key === "Escape" && !working) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = precedent;
      document.removeEventListener("keydown", onKey);
    };
  }, [open, initialNote, onCancel, working]);

  if (!open) return null;

  const toggle = (key) => {
    setLocalError("");
    setReasons((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );
  };

  const otherSelected = reasons.includes("other");

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!reasons.length) {
      setLocalError("Cochez au moins un motif de refus.");
      return;
    }
    if (otherSelected && !message.trim()) {
      setLocalError("Précisez le motif « Autre » dans le message à l'entreprise.");
      return;
    }
    onConfirm({ reasons, message: message.trim(), note: note.trim() });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1700] flex items-center justify-center bg-slate-900/45 p-4"
      role="presentation"
      onClick={working ? undefined : onCancel}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="refus-demande-titre"
        onClick={(event) => event.stopPropagation()}
        onSubmit={handleSubmit}
        className="admin-facture-pop flex max-h-[90vh] w-full max-w-[560px] flex-col overflow-hidden bg-white"
      >
        <header className="flex items-start justify-between gap-3 bg-[#263746] px-5 py-4 text-white">
          <div>
            <h2 id="refus-demande-titre" className="m-0 text-[18px] font-extrabold">
              Refuser la demande
            </h2>
            <p className="m-0 mt-1 text-[13px] font-medium text-white/80">
              {companyName}
              {contactEmail ? ` · ${contactEmail}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={working}
            aria-label="Fermer"
            className="grid size-8 shrink-0 cursor-pointer place-items-center !rounded-lg !border !border-white/20 !bg-white/10 !p-0 !text-white"
          >
            <X size={16} aria-hidden />
          </button>
        </header>

        <div className="overflow-y-auto px-5 py-4">
          <p className="m-0 text-[13px] font-bold text-slate-700">Motifs du refus</p>
          <div className="mt-2 grid gap-2">
            {REJECTION_REASONS.map((reason) => {
              const coche = reasons.includes(reason.key);
              return (
                <button
                  key={reason.key}
                  type="button"
                  aria-pressed={coche}
                  disabled={working}
                  onClick={() => toggle(reason.key)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 !rounded-xl !px-3 !py-2.5 text-left text-[14px] font-semibold",
                    coche
                      ? "!border !border-rose-300 !bg-rose-50 !text-rose-900"
                      : "!border !border-slate-200 !bg-white !text-slate-700",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-4 shrink-0 place-items-center rounded border text-[11px]",
                      coche
                        ? "border-rose-700 bg-rose-600 text-white"
                        : "border-slate-300 bg-white text-transparent",
                    )}
                  >
                    ✓
                  </span>
                  {reason.label}
                </button>
              );
            })}
          </div>

          <label className="mt-4 flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-slate-700">
              Message à l'entreprise {otherSelected ? "(obligatoire)" : "(recommandé)"}
            </span>
            <textarea
              rows={4}
              maxLength={1500}
              value={message}
              disabled={working}
              onChange={(event) => {
                setMessage(event.target.value);
                setLocalError("");
              }}
              placeholder="Ce qui manque, ou ce qu'il faut corriger."
              className={CHAMP}
            />
          </label>

          <label className="mt-3 flex flex-col gap-1.5">
            <span className="text-[13px] font-bold text-slate-700">Note interne, non envoyée</span>
            <textarea
              rows={2}
              maxLength={500}
              value={note}
              disabled={working}
              onChange={(event) => setNote(event.target.value)}
              className={CHAMP}
            />
          </label>

          {localError || error ? (
            <p className="mt-3 mb-0 rounded-lg bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-800">
              {localError || error}
            </p>
          ) : null}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <button
            type="button"
            onClick={onCancel}
            disabled={working}
            className="inline-flex h-10 cursor-pointer items-center !rounded-lg !border !border-slate-200 !bg-white px-3 text-[14px] font-bold !text-slate-700"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={working}
            className="inline-flex h-10 cursor-pointer items-center !rounded-lg !border !border-rose-700 !bg-rose-600 px-3 text-[14px] font-bold !text-white disabled:opacity-60"
          >
            {working ? "Envoi…" : "Refuser"}
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
