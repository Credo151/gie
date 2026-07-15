import React, { useId, useRef } from "react";
import { IconRhDocUpload } from "./RhWizardIcons";

export default function RhFileUploadField({
  id: idProp,
  label,
  hint,
  accept,
  value,
  onChange,
}) {
  const autoId = useId();
  const id = idProp || autoId;
  const inputRef = useRef(null);

  return (
    <div className="rh-field rh-file-upload">
      <label htmlFor={id}>{label}</label>
      <button
        type="button"
        className="rh-file-upload__zone"
        onClick={() => inputRef.current?.click()}
      >
        <IconRhDocUpload />
        <span className="rh-file-upload__hint">{value?.name || hint}</span>
      </button>
      <input
        ref={inputRef}
        id={id}
        type="file"
        className="rh-file-upload__input"
        accept={accept}
        onChange={(e) => onChange(e.target.files?.[0] || null)}
      />
    </div>
  );
}
