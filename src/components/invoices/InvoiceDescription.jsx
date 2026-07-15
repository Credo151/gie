import React from "react";

export function InvoiceDescription({ placeholder, value, onChange }) {
  return (
    <div className="nouvelle-facture-description-wrap">
      <textarea
        className="nouvelle-facture-description"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
