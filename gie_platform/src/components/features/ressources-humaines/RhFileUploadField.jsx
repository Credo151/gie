import React, { useId, useRef, useState } from "react";
import { IconRhDocUpload } from "./RhWizardIcons";
import { documentFileProblem } from "../../../utils/documentUpload";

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
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    const problem = documentFileProblem(file);
    if (problem) {
      setError(problem);
      e.target.value = "";
      return;
    }
    setError("");
    onChange(file);
  };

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
        onChange={handleChange}
      />
      {error ? (
        <p className="rh-file-upload__error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
