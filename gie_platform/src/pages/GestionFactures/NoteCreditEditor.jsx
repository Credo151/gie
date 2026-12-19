import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Breadcrumb from "../../components/navigation/Breadcrumb";
import { getClients } from "../../services/clientService";
import { getEntrepriseSettings } from "../../services/entrepriseService";
import { getFactureById, getFactures } from "../../services/factureService";
import { getDefaultTaxRate, getFiscalConfig } from "../../services/fiscalConfigService";
import {
  createNoteCredit,
  getNoteCredit,
  getProchainNumeroNote,
  updateNoteCredit,
} from "../../services/noteCreditService";
import {
  computeInvoiceTotals,
  formatAmountFr,
  formatDecimalFr,
  parseAmountFr,
} from "../../utils/invoiceAmounts";
import "../../styles/note-credit.css";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function newLine() {
  return {
    key: `l-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    nom: "",
    quantite: "1",
    prixUnitaire: "",
    tva: getDefaultTaxRate(),
  };
}

function isBlank(rows) {
  return (rows || []).every(
    (row) => !String(row.nom || "").trim() && !String(row.prixUnitaire || "").trim(),
  );
}

function formatLong(iso) {
  if (!iso) return "…";
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

function money(amount, devise) {
  const label = Number.isInteger(amount) ? formatAmountFr(amount) : formatDecimalFr(amount);
  return `${label} ${devise || ""}`.trim();
}

export default function NoteCreditEditor() {
  const { noteId } = useParams();
  const navigate = useNavigate();
  const editing = Boolean(noteId);
  const [preview, setPreview] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [entreprise, setEntreprise] = useState(null);
  const [clients, setClients] = useState([]);
  const [factures, setFactures] = useState([]);
  const [original, setOriginal] = useState(null);
  const [numero, setNumero] = useState("");
  const [date, setDate] = useState(todayIso);
  const [clientName, setClientName] = useState("");
  const [clientId, setClientId] = useState(null);
  const [clientQuery, setClientQuery] = useState("");
  const [clientOpen, setClientOpen] = useState(false);
  const [factureId, setFactureId] = useState("");
  const [motif, setMotif] = useState("");
  const [lignes, setLignes] = useState([newLine()]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      getEntrepriseSettings().catch(() => null),
      getClients().catch(() => []),
      getFactures().catch(() => []),
      editing ? getNoteCredit(noteId) : Promise.resolve(null),
      editing ? Promise.resolve("") : getProchainNumeroNote().catch(() => ""),
    ])
      .then(([settings, clientList, factureList, note, prochain]) => {
        if (cancelled) return;
        setEntreprise(settings);
        setClients(Array.isArray(clientList) ? clientList : []);
        setFactures(Array.isArray(factureList) ? factureList : []);
        if (editing && !note) {
          setError("Cette note de crédit est introuvable.");
          return;
        }
        if (note) {
          setOriginal(note);
          setNumero(note.numero || "");
          setDate(note.date || todayIso());
          setClientName(note.client || "");
          setClientQuery(note.client || "");
          setClientId(note.clientId ?? null);
          setFactureId(note.factureId != null ? String(note.factureId) : "");
          setMotif(note.motif || "");
          setLignes(
            Array.isArray(note.lignes) && note.lignes.length
              ? note.lignes.map((row) => ({ ...newLine(), ...row, key: `l-${row.id || Math.random()}` }))
              : [newLine()],
          );
        } else {
          setNumero(prochain || "");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err?.message || "Chargement impossible.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editing, noteId]);

  const facture = factures.find((item) => String(item.id) === String(factureId)) || null;
  const devise =
    facture?.devise ||
    (String(facture?.total || "").includes("FCFA") ? "FCFA" : "") ||
    getFiscalConfig().general.devise ||
    "XOF";

  const factureOptions = useMemo(() => {
    return factures.filter((item) => {
      if (item.statut === "Brouillon" || item.statut === "Refusée") return false;
      if (String(item.id) === String(factureId)) return true;
      const solde = Number(item.solde);
      return !Number.isFinite(solde) || solde > 0.009;
    });
  }, [factures, factureId]);

  const suggestions = useMemo(() => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return clients.slice(0, 6);
    return clients
      .filter((client) => String(client.nom || "").toLowerCase().includes(q))
      .slice(0, 6);
  }, [clients, clientQuery]);

  const totals = useMemo(() => computeInvoiceTotals(lignes, 0), [lignes]);
  const deja = original && String(original.factureId) === String(factureId)
    ? Number(original.montantTtc || 0)
    : 0;
  const soldeFacture = facture
    ? (Number.isFinite(Number(facture.solde)) ? Number(facture.solde) : parseAmountFr(facture.total))
    : 0;
  const disponible = soldeFacture + deja;
  const depasse = facture && totals.montantTTC > disponible + 0.01;

  const pickClient = (client) => {
    setClientName(client.nom || "");
    setClientQuery(client.nom || "");
    setClientId(client.id ?? null);
    setClientOpen(false);
  };

  const pickFacture = async (id) => {
    setFactureId(id);
    const selected = factures.find((item) => String(item.id) === String(id));
    if (selected?.client && !clientName.trim()) {
      setClientName(selected.client);
      setClientQuery(selected.client);
      setClientId(selected.clientId ?? null);
    }
    if (!id || !isBlank(lignes)) return;
    try {
      const detail = await getFactureById(id);
      const copied = (detail?.lignes || [])
        .filter((row) => row.nom || row.prixUnitaire)
        .map((row) => ({
          ...newLine(),
          nom: row.nom || "",
          quantite: row.quantite || "1",
          prixUnitaire: row.prixUnitaire || "",
          tva: row.tva || getDefaultTaxRate(),
        }));
      if (copied.length) {
        setLignes((current) => (isBlank(current) ? copied : current));
      }
    } catch {
      /* la facture reste sélectionnée, les lignes se saisissent à la main */
    }
  };

  const updateLigne = (key, patch) => {
    setLignes((rows) => rows.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const validate = () => {
    if (!clientName.trim()) return "Indiquez le client dans le texte de la note.";
    if (!factureId) return "Choisissez la facture d'origine.";
    if (!motif.trim()) return "Écrivez le motif de l'avoir.";
    if (!lignes.some((row) => row.nom.trim() && parseAmountFr(row.prixUnitaire) > 0)) {
      return "Ajoutez au moins une ligne avec une désignation et un prix.";
    }
    if (depasse) return "Le montant de l'avoir dépasse le solde de la facture.";
    return "";
  };

  const openPreview = () => {
    const message = validate();
    setError(message);
    if (!message) setPreview(true);
  };

  const save = async () => {
    const message = validate();
    if (message) {
      setError(message);
      setPreview(false);
      return;
    }
    setSaving(true);
    setError("");
    const payload = {
      numero,
      date,
      client: clientName.trim(),
      clientId,
      factureId: Number(factureId),
      motif: motif.trim(),
      lignes: lignes
        .filter((row) => row.nom.trim() || row.prixUnitaire)
        .map((row) => ({
          nom: row.nom.trim(),
          quantite: row.quantite,
          prixUnitaire: row.prixUnitaire,
          tva: row.tva,
        })),
    };
    try {
      if (editing) await updateNoteCredit(noteId, payload);
      else await createNoteCredit(payload);
      navigate("/admin/gestion-factures/note-credit");
    } catch (err) {
      setError(err?.message || "Enregistrement impossible.");
    } finally {
      setSaving(false);
    }
  };

  const clientAdresse = clients.find((client) => String(client.id) === String(clientId))?.adresse || "";

  return (
    <div className="nc-page">
      <div className="nc-toolbar">
        <div>
          <Breadcrumb
            items={[
              { label: "Gestions factures", href: "/admin/gestion-factures/factures/gerer" },
              { label: "Note de crédit", href: "/admin/gestion-factures/note-credit" },
              { label: preview ? "Aperçu" : editing ? "Modifier" : "Nouvelle note", active: true },
            ]}
          />
          <h1>{preview ? "Aperçu de la note" : editing ? "Modifier la note" : "Nouvelle note"}</h1>
        </div>
        <div className="nc-toolbar__actions">
          {preview ? (
            <>
              <button type="button" className="btn-outline" onClick={() => setPreview(false)}>
                Retour à la rédaction
              </button>
              <button type="button" className="btn-primary" onClick={save} disabled={saving}>
                {saving ? "Enregistrement…" : "Enregistrer la note"}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn-outline"
                onClick={() => navigate("/admin/gestion-factures/note-credit")}
              >
                Annuler
              </button>
              <button type="button" className="btn-primary" onClick={openPreview} disabled={loading}>
                Aperçu
              </button>
            </>
          )}
        </div>
      </div>

      {error ? <p className="nc-error">{error}</p> : null}
      {loading ? <p className="nc-error">Chargement…</p> : null}

      {!loading ? (
        <article className={`nc-sheet${preview ? " is-preview" : ""}`}>
          <header className="nc-sheet__issuer">
            <div>
              <strong>{entreprise?.companyName || "Votre entreprise"}</strong>
              <p>
                {[entreprise?.address, entreprise?.city, entreprise?.country].filter(Boolean).join(", ") || " "}
              </p>
              <p>{[entreprise?.email, entreprise?.phone].filter(Boolean).join(" · ")}</p>
            </div>
            <div>
              <p className="nc-kicker">Avoir</p>
              <h2>Note de crédit</h2>
              <p className="nc-muted" style={{ textAlign: "right" }}>
                {numero || "Numéro attribué à l'enregistrement"}
              </p>
            </div>
          </header>

          <p className="nc-letter">
            Nous émettons la présente note de crédit n° <strong>{numero || "…"}</strong> en date du{" "}
            {preview ? (
              formatLong(date)
            ) : (
              <input
                className="nc-field nc-field--date"
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            )}{" "}
            au profit de{" "}
            {preview ? (
              <strong>{clientName || "…"}</strong>
            ) : (
              <span className="nc-client">
                <input
                  className="nc-field nc-field--client"
                  value={clientQuery}
                  placeholder="nom du client"
                  onChange={(event) => {
                    setClientQuery(event.target.value);
                    setClientName(event.target.value);
                    setClientId(null);
                    setClientOpen(true);
                  }}
                  onFocus={() => setClientOpen(true)}
                  onBlur={() => {
                    window.setTimeout(() => setClientOpen(false), 120);
                  }}
                />
                {clientOpen && suggestions.length ? (
                  <ul className="nc-suggest">
                    {suggestions.map((client) => (
                      <li key={client.id}>
                        <button type="button" onMouseDown={() => pickClient(client)}>
                          {client.nom}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </span>
            )}
            , en déduction de la facture n°{" "}
            {preview ? (
              <strong>{facture?.facture || original?.factureNumero || "…"}</strong>
            ) : (
              <select
                className="nc-field nc-field--facture"
                value={factureId}
                onChange={(event) => pickFacture(event.target.value)}
              >
                <option value="">choisir</option>
                {factureOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.facture} — solde {item.soldeAffiche || item.total}
                  </option>
                ))}
              </select>
            )}
            .
          </p>
          {clientAdresse ? <p className="nc-muted">{clientAdresse}</p> : null}
          {facture && !preview ? (
            <p className="nc-muted">
              Solde encore ouvert sur cette facture : {money(disponible, devise)}.
            </p>
          ) : null}

          <p className="nc-motif-label">Motif</p>
          {preview ? (
            <p className="nc-readonly">{motif}</p>
          ) : (
            <textarea
              className="nc-field nc-motif"
              value={motif}
              placeholder="Écrivez ici la raison de cet avoir : retour, erreur de facturation, remise accordée…"
              onChange={(event) => setMotif(event.target.value)}
            />
          )}

          <table className="nc-lines">
            <thead>
              <tr>
                <th>Désignation</th>
                <th>Qté</th>
                <th>Prix</th>
                <th>TVA</th>
                <th>Montant</th>
                {preview ? null : <th />}
              </tr>
            </thead>
            <tbody>
              {lignes.map((row) => {
                const ht = parseAmountFr(row.quantite) * parseAmountFr(row.prixUnitaire);
                return (
                  <tr key={row.key}>
                    <td>
                      {preview ? row.nom : (
                        <input
                          className="nc-field"
                          value={row.nom}
                          placeholder="Désignation"
                          onChange={(event) => updateLigne(row.key, { nom: event.target.value })}
                        />
                      )}
                    </td>
                    <td>
                      {preview ? row.quantite : (
                        <input
                          className="nc-field"
                          value={row.quantite}
                          onChange={(event) => updateLigne(row.key, { quantite: event.target.value })}
                        />
                      )}
                    </td>
                    <td>
                      {preview ? row.prixUnitaire : (
                        <input
                          className="nc-field"
                          value={row.prixUnitaire}
                          onChange={(event) => updateLigne(row.key, { prixUnitaire: event.target.value })}
                        />
                      )}
                    </td>
                    <td>
                      {preview ? `${row.tva} %` : (
                        <input
                          className="nc-field"
                          value={row.tva}
                          onChange={(event) => updateLigne(row.key, { tva: event.target.value })}
                        />
                      )}
                    </td>
                    <td className="nc-num">{ht ? money(ht, "") : ""}</td>
                    {preview ? null : (
                      <td>
                        {lignes.length > 1 ? (
                          <button
                            type="button"
                            className="nc-line-remove"
                            onClick={() => setLignes((rows) => rows.filter((item) => item.key !== row.key))}
                            aria-label="Retirer la ligne"
                          >
                            ×
                          </button>
                        ) : null}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {preview ? null : (
            <button type="button" className="nc-add-line" onClick={() => setLignes((rows) => [...rows, newLine()])}>
              + Ajouter une ligne
            </button>
          )}

          <table className="nc-totals">
            <tbody>
              <tr>
                <td>Total HT</td>
                <td>{money(totals.totalHT, devise)}</td>
              </tr>
              <tr>
                <td>TVA</td>
                <td>{money(totals.montantTVA, devise)}</td>
              </tr>
              <tr>
                <td>Avoir TTC</td>
                <td>{money(totals.montantTTC, devise)}</td>
              </tr>
            </tbody>
          </table>
          {depasse ? (
            <p className="nc-over">Cet avoir dépasse le solde ouvert de la facture.</p>
          ) : null}
          <p className="nc-foot">
            Cette note vient en déduction de la facture indiquée. Elle ne vaut qu’une fois enregistrée.
          </p>
        </article>
      ) : null}
    </div>
  );
}
