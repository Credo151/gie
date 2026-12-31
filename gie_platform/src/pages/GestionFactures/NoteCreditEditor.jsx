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
import { montantEnLettres } from "../../utils/montantEnLettres";
import { countryDisplayLabel } from "../../utils/countryFlag";
import { ListSkeleton } from "../../components/ui/EmptyState";
import "../../styles/note-credit.css";

const MOTIFS_COURANTS = [
  "Retour de marchandise",
  "Erreur de facturation",
  "Remise commerciale",
  "Prestation annulée",
  "Produit défectueux",
];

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
    if (!clientName.trim()) return "Indiquez le client bénéficiaire de l'avoir.";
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

  const clientFiche = clients.find((client) => String(client.id) === String(clientId)) || null;
  const factureNumero = facture?.facture || original?.factureNumero || "";
  const soldeApres = Math.max(0, disponible - totals.montantTTC);
  const emetteurAdresse = [
    entreprise?.address,
    entreprise?.city,
    countryDisplayLabel(entreprise?.country) || entreprise?.country,
  ]
    .filter(Boolean)
    .join(", ");
  const emetteurContact = [entreprise?.email, entreprise?.phone || entreprise?.companyPhone]
    .filter(Boolean)
    .join(" · ");
  const field = (extra = "") => `nc-input${extra ? ` ${extra}` : ""}`;

  const appendMotif = (label) => {
    setMotif((current) => {
      const text = current.trim();
      if (!text) return label;
      if (text.toLowerCase().includes(label.toLowerCase())) return current;
      return `${text}\n${label}`;
    });
  };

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

      {error ? (
        <p className="nc-alert" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="nc-sheet nc-sheet--loading" aria-busy="true">
          <ListSkeleton rows={4} label="Chargement de la note…" />
        </div>
      ) : (
        <article className={`nc-sheet${preview ? " is-preview" : ""}`} aria-label="Note de crédit">
          <div className="nc-band" aria-hidden />

          <header className="nc-head">
            <div className="nc-issuer">
              {entreprise?.logoUrl ? (
                <img
                  className="nc-issuer__logo"
                  src={entreprise.logoUrl}
                  alt={entreprise?.companyName || "Logo de l'entreprise"}
                />
              ) : (
                <p className="nc-issuer__name">{entreprise?.companyName || "Votre entreprise"}</p>
              )}
            </div>

            <div className="nc-title">
              <p className="nc-title__kicker">Avoir</p>
              <h2>Note de crédit</h2>
              <dl className="nc-meta">
                <div>
                  <dt>Numéro</dt>
                  <dd className="nc-meta__strong">{numero || "Attribué à l'enregistrement"}</dd>
                </div>
                <div>
                  <dt>Date</dt>
                  <dd>
                    {preview ? (
                      formatLong(date)
                    ) : (
                      <input
                        className={field("nc-input--date")}
                        type="date"
                        value={date}
                        onChange={(event) => setDate(event.target.value)}
                        aria-label="Date de la note"
                      />
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Facture d'origine</dt>
                  <dd>
                    {preview ? (
                      <span className="nc-meta__strong">{factureNumero || "—"}</span>
                    ) : (
                      <select
                        className={field("nc-input--select")}
                        value={factureId}
                        onChange={(event) => pickFacture(event.target.value)}
                        aria-label="Facture d'origine"
                      >
                        <option value="">Choisir une facture…</option>
                        {factureOptions.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.facture} · {item.client || "client"} · solde {item.soldeAffiche || item.total}
                          </option>
                        ))}
                      </select>
                    )}
                  </dd>
                </div>
              </dl>
            </div>
          </header>

          <section className="nc-parties">
            <div className="nc-party">
              <p className="nc-label">Émise par</p>
              <p className="nc-party__name">{entreprise?.companyName || "Votre entreprise"}</p>
              {emetteurAdresse ? <p className="nc-party__line">{emetteurAdresse}</p> : null}
              {emetteurContact ? <p className="nc-party__line">{emetteurContact}</p> : null}
              {entreprise?.taxId ? <p className="nc-party__line">N° fiscal : {entreprise.taxId}</p> : null}
            </div>
            <div className="nc-party nc-party--client">
              <p className="nc-label">Au profit de</p>
              {preview ? (
                <p className="nc-party__name">{clientName || "—"}</p>
              ) : (
                <div className="nc-client">
                  <input
                    className={field("nc-input--client")}
                    value={clientQuery}
                    placeholder="Rechercher ou saisir le client…"
                    aria-label="Client bénéficiaire"
                    autoComplete="off"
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
                    <ul className="nc-suggest" role="listbox">
                      {suggestions.map((client) => (
                        <li key={client.id}>
                          <button type="button" onMouseDown={() => pickClient(client)}>
                            <span>{client.nom}</span>
                            {client.email || client.telephone ? (
                              <small>{client.email || client.telephone}</small>
                            ) : null}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}
              {clientFiche?.adresse ? <p className="nc-party__line">{clientFiche.adresse}</p> : null}
              {clientFiche?.email || clientFiche?.telephone ? (
                <p className="nc-party__line">
                  {[clientFiche.email, clientFiche.telephone].filter(Boolean).join(" · ")}
                </p>
              ) : null}
            </div>
          </section>

          {facture ? (
            <section className="nc-ref">
              <div>
                <span className="nc-label">Facture concernée</span>
                <strong>{facture.facture}</strong>
                {facture.date ? <span> du {facture.date}</span> : null}
              </div>
              <div>
                <span className="nc-label">Montant facturé</span>
                <strong>{facture.total}</strong>
              </div>
              <div>
                <span className="nc-label">Solde ouvert</span>
                <strong>{money(disponible, devise)}</strong>
              </div>
            </section>
          ) : !preview ? (
            <p className="nc-hint">
              Choisissez la facture d'origine en haut à droite : son client et ses lignes seront repris
              automatiquement.
            </p>
          ) : null}

          <section className="nc-block">
            <p className="nc-label">Motif de l'avoir</p>
            {preview ? (
              <p className="nc-motif-text">{motif}</p>
            ) : (
              <>
                <div className="nc-chips">
                  {MOTIFS_COURANTS.map((label) => (
                    <button key={label} type="button" className="nc-chip" onClick={() => appendMotif(label)}>
                      {label}
                    </button>
                  ))}
                </div>
                <textarea
                  className={field("nc-input--motif")}
                  value={motif}
                  rows={3}
                  placeholder="Précisez la raison de cet avoir (ex. : retour de 2 articles défectueux livrés le 12/12)."
                  onChange={(event) => setMotif(event.target.value)}
                />
              </>
            )}
          </section>

          <section className="nc-block">
            <p className="nc-label">Détail de l'avoir</p>
            <div className="nc-table-wrap">
              <table className="nc-lines">
                <colgroup>
                  <col className="nc-col-desc" />
                  <col className="nc-col-qty" />
                  <col className="nc-col-price" />
                  <col className="nc-col-tva" />
                  <col className="nc-col-amount" />
                  {preview ? null : <col className="nc-col-remove" />}
                </colgroup>
                <thead>
                  <tr>
                    <th>Désignation</th>
                    <th className="is-num">Qté</th>
                    <th className="is-num">Prix unit. HT</th>
                    <th className="is-num">TVA</th>
                    <th className="is-num">Montant HT</th>
                    {preview ? null : <th aria-label="Actions" />}
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((row) => {
                    const ht = parseAmountFr(row.quantite) * parseAmountFr(row.prixUnitaire);
                    return (
                      <tr key={row.key}>
                        <td>
                          {preview ? (
                            row.nom
                          ) : (
                            <input
                              className={field()}
                              value={row.nom}
                              placeholder="Article ou prestation"
                              aria-label="Désignation"
                              onChange={(event) => updateLigne(row.key, { nom: event.target.value })}
                            />
                          )}
                        </td>
                        <td className="is-num">
                          {preview ? (
                            row.quantite
                          ) : (
                            <input
                              className={field("is-num")}
                              value={row.quantite}
                              inputMode="decimal"
                              aria-label="Quantité"
                              onChange={(event) => updateLigne(row.key, { quantite: event.target.value })}
                            />
                          )}
                        </td>
                        <td className="is-num">
                          {preview ? (
                            money(parseAmountFr(row.prixUnitaire), "")
                          ) : (
                            <input
                              className={field("is-num")}
                              value={row.prixUnitaire}
                              inputMode="decimal"
                              placeholder="0"
                              aria-label="Prix unitaire HT"
                              onChange={(event) => updateLigne(row.key, { prixUnitaire: event.target.value })}
                            />
                          )}
                        </td>
                        <td className="is-num">
                          {preview ? (
                            `${row.tva || 0} %`
                          ) : (
                            <span className="nc-suffix">
                              <input
                                className={field("is-num")}
                                value={row.tva}
                                inputMode="decimal"
                                aria-label="Taux de TVA"
                                onChange={(event) => updateLigne(row.key, { tva: event.target.value })}
                              />
                              <span aria-hidden>%</span>
                            </span>
                          )}
                        </td>
                        <td className="is-num nc-amount">{money(ht, "")}</td>
                        {preview ? null : (
                          <td className="nc-remove-cell">
                            {lignes.length > 1 ? (
                              <button
                                type="button"
                                className="nc-line-remove"
                                onClick={() => setLignes((rows) => rows.filter((item) => item.key !== row.key))}
                                aria-label="Retirer la ligne"
                                title="Retirer la ligne"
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
            </div>
            {preview ? null : (
              <button type="button" className="nc-add-line" onClick={() => setLignes((rows) => [...rows, newLine()])}>
                + Ajouter une ligne
              </button>
            )}
          </section>

          <section className="nc-summary">
            <div className="nc-words">
              <p className="nc-label">Arrêtée la présente note de crédit à la somme de</p>
              <p className="nc-words__text">{montantEnLettres(totals.montantTTC, devise)}</p>
              {facture ? (
                <p className="nc-words__after">
                  Après imputation, le solde restant dû sur la facture {facture.facture} sera de{" "}
                  <strong>{money(soldeApres, devise)}</strong>.
                </p>
              ) : null}
            </div>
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
                <tr className="nc-totals__grand">
                  <td>Total de l'avoir TTC</td>
                  <td>{money(totals.montantTTC, devise)}</td>
                </tr>
              </tbody>
            </table>
          </section>
          {depasse ? (
            <p className="nc-over">
              Le montant de l'avoir dépasse le solde ouvert de la facture ({money(disponible, devise)}).
            </p>
          ) : null}

          <footer className="nc-foot">
            <p>
              La présente note de crédit vient en déduction de la facture{" "}
              {factureNumero ? <strong>{factureNumero}</strong> : "indiquée"}. Elle n'est valable qu'une
              fois enregistrée et ne peut faire l'objet d'un remboursement en espèces sauf accord écrit.
            </p>
            <div className="nc-sign">
              <span>Pour {entreprise?.companyName || "l'entreprise"}</span>
              <span className="nc-sign__line">Cachet et signature</span>
            </div>
          </footer>
        </article>
      )}
    </div>
  );
}
