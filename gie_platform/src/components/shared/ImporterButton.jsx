import React, { useRef } from 'react';

// ImporterButton: bouton réutilisable pour importer un fichier.
// Props:
// - onImport: function(parsedRowsArray) ou, si readFile est fourni, function(resultat)
// - readFile: lecture personnalisée (Excel, CSV…) : (file) => result
// - accept: file accept string (default '.csv')
// - className: CSS class for button
// - children: label
export default function ImporterButton({ onImport = (rows) => console.log(rows), accept = '.csv', className = '', children, readFile = null }) {
  const inputRef = useRef(null);

  const handleFile = (file) => {
    if (typeof readFile === "function") {
      Promise.resolve(readFile(file))
        .then((result) => onImport(result))
        .catch((err) => onImport({ rows: [], error: err?.message || "Lecture du fichier impossible." }));
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      // Very small CSV parser: split lines, split by commas. For robust parsing use a CSV lib.
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (!lines.length) return onImport([]);
      const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
      const rows = lines.slice(1).map((ln) => {
        // naive split; handles simple quoted values
        const values = ln.match(/(?:\".*?\"|[^,])+/g) || [];
        // remove surrounding quotes
        const cleaned = values.map((v) => v.replace(/^"|"$/g, '').trim());
        const obj = {};
        headers.forEach((h, i) => (obj[h] = cleaned[i] || ''));
        return obj;
      });
      onImport(rows);
    };
    reader.readAsText(file);
  };

  const onChange = (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleFile(f);
    // reset so same file can be selected again
    e.target.value = '';
  };

  return (
    <>
      <input ref={inputRef} type="file" accept={accept} onChange={onChange} style={{ display: 'none' }} />
      <button
        type="button"
        className={className}
        onClick={() => inputRef.current && inputRef.current.click()}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          {/* importer svg provided */}
          <svg className="importer-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" fill="none">
            <path d="M17.5 10C17.5 10.1658 17.4342 10.3247 17.3169 10.4419C17.1997 10.5592 17.0408 10.625 16.875 10.625H10.625V16.875C10.625 17.0408 10.5592 17.1997 10.4419 17.3169C10.3247 17.4342 10.1658 17.5 10 17.5C9.83424 17.5 9.67527 17.4342 9.55806 17.3169C9.44085 17.1997 9.375 17.0408 9.375 16.875V10.625H3.125C2.95924 10.625 2.80027 10.5592 2.68306 10.4419C2.56585 10.3247 2.5 10.1658 2.5 10C2.5 9.83424 2.56585 9.67527 2.68306 9.55806C2.80027 9.44085 2.95924 9.375 3.125 9.375H9.375V3.125C9.375 2.95924 9.44085 2.80027 9.55806 2.68306C9.67527 2.56585 9.83424 2.5 10 2.5C10.1658 2.5 10.3247 2.56585 10.4419 2.68306C10.5592 2.80027 10.625 2.95924 10.625 3.125V9.375H16.875C17.0408 9.375 17.1997 9.44085 17.3169 9.55806C17.4342 9.67527 17.5 9.83424 17.5 10Z" fill="var(--Couleurs-Primaire-950, #1E3A8A)"/>
          </svg>
          <span style={{ color: 'var(--Couleurs-Primaire-950, #1E3A8A)', textAlign: 'center', fontFamily: 'DM Sans', fontSize: 14, fontWeight: 400, lineHeight: '16px' }}>{children || 'Importer'}</span>
        </span>
      </button>
    </>
  );
}
