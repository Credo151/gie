import React, { useState, useMemo } from "react";

export function ClientSearch({
  label,
  placeholder,
  value,
  onChange,
  suggestions = [], // [{ id, nom, ... }]
  /** @deprecated préférer onSelectClient */
  onSelectSuggestion,
  /** Appelé avec l’enregistrement client (liste BDD) ; le parent hydrate souvent via getClientById */
  onSelectClient,
}) {
  const [open, setOpen] = useState(false);

  const filtered = useMemo(() => {
    const compact = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");
    const needle = value.trim().toLowerCase();
    const needleC = compact(value);
    const match = (c) => {
      if (!needle) return true;
      const nom = (c.nom || "").toLowerCase();
      const mail = (c.email || "").toLowerCase();
      const tel = compact(c.telephone);
      return (
        nom.includes(needle) ||
        mail.includes(needle) ||
        (needleC.length >= 3 && tel.includes(needleC))
      );
    };
    const pool = needle ? suggestions.filter(match) : suggestions;
    return pool.slice(0, needle ? 12 : 6);
  }, [suggestions, value]);

  const handleChange = (e) => {
    onChange(e.target.value);
    setOpen(true);
  };

  const handleSelect = (client) => {
    const name = client.nom || "";
    onChange(name);
    if (onSelectClient) {
      onSelectClient(client);
    } else if (onSelectSuggestion) {
      onSelectSuggestion(name);
    }
    setOpen(false);
  };

  const handleBlur = () => {
    // Laisse le temps de cliquer sur une suggestion
    setTimeout(() => setOpen(false), 120);
  };

  return (
    <div className="nouvelle-facture-client" style={{ position: "relative" }}>
      {label && (
        <label className="nouvelle-facture-client-label">
          {label}
        </label>
      )}

      <div className="nouvelle-facture-client-input-wrap">
        <input
          type="text"
          className="nouvelle-facture-client-input"
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          onFocus={() => setOpen(true)}
          onBlur={handleBlur}
        />

        {open && filtered.length > 0 && (
          <div
            style={{
              position: "absolute",
              zIndex: 40,
              marginTop: 4,
              width: "100%",
              maxHeight: 180,
              overflowY: "auto",
              background: "#fff",
              borderRadius: 8,
              border: "1px solid rgba(107,68,55,0.2)",
              boxShadow: "none",
            }}
          >
            {filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(c)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  padding: "10px 14px",
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  fontSize: 14,
                  color: "var(--Couleurs-Primaire-950, #1E3A8A)",
                }}
              >
                <span style={{ display: "block", fontWeight: 600 }}>{c.nom}</span>
                {(c.email || c.telephone) && (
                  <span style={{ display: "block", fontSize: 12, color: "#6b5348", marginTop: 2 }}>
                    {[c.email, c.telephone].filter(Boolean).join(" · ")}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}