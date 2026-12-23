import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import SurfaceModal from "../../ui/SurfaceModal";
import { EFFECTIF_LABELS, formatEffectif } from "../../../constants/companyEffectifs";
import { requestEmployeeCountChange } from "../../../services/entrepriseService";

const labelClass = "mb-1 block text-xs font-semibold text-slate-600";
const inputClass =
  "box-border w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#557C91] focus:ring-2 focus:ring-[#557C91]/20";

/**
 * Demande de changement d'effectif déclaré : l'équipe GIE est prévenue et l'accepte ou la refuse.
 * `onSent` reçoit l'état renvoyé par l'API (effectif déclaré + demande en attente).
 */
export default function EmployeeCountRequestModal({ open, onClose, currentValue, onSent }) {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setValue("");
    setMessage("");
    setError("");
  }, [open]);

  const options = Object.entries(EFFECTIF_LABELS).filter(([key]) => key !== currentValue);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!value || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await requestEmployeeCountChange(value, message.trim());
      onSent?.(result);
    } catch (err) {
      setError(err.message || "Impossible d'envoyer la demande.");
    } finally {
      setSending(false);
    }
  };

  return (
    <SurfaceModal
      open={open}
      onClose={() => !sending && onClose()}
      className="!w-[min(480px,calc(100vw-1.5rem))] !max-w-[480px] !p-0 !text-left"
      ariaLabel="Demander un changement d'effectif"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-2.5">
        <h3 className="m-0 text-base font-bold text-[#1A2630]">Changer l'effectif déclaré</h3>
        <button
          type="button"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-md !border-0 !bg-transparent !p-0 text-slate-500 hover:!bg-slate-100"
          onClick={onClose}
          aria-label="Fermer"
        >
          <X className="size-4" aria-hidden />
        </button>
      </div>
      <form className="space-y-3 px-4 py-3" onSubmit={handleSubmit}>
        <p className="m-0 text-[13px] leading-relaxed text-slate-600">
          L'effectif déclaré fait partie de votre contrat. Votre demande est transmise à
          l'équipe GIE, qui la valide ou vous recontacte. Effectif actuel :{" "}
          <strong className="text-slate-900">{formatEffectif(currentValue) || "non renseigné"}</strong>.
        </p>
        {error ? (
          <p className="m-0 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
            {error}
          </p>
        ) : null}
        <label className="block">
          <span className={labelClass}>Nouvel effectif</span>
          <select
            className={`${inputClass} app-native-select`}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            required
          >
            <option value="">— Sélectionner —</option>
            {options.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Motif (facultatif)</span>
          <textarea
            rows={3}
            maxLength={500}
            className={inputClass}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Ex. : réorganisation, départ d'une équipe…"
          />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className="pe-btn pe-btn--ghost px-3 py-1.5 text-sm" onClick={onClose}>
            Annuler
          </button>
          <button
            type="submit"
            className="pe-btn pe-btn--primary px-4 py-1.5 text-sm font-bold"
            disabled={!value || sending}
          >
            {sending ? "Envoi…" : "Envoyer la demande"}
          </button>
        </div>
      </form>
    </SurfaceModal>
  );
}
