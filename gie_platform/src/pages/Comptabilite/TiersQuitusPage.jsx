/**
 * Clients ou fournisseurs Quitus (lecture seule via resume-gie-tiers).
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import {
  formatMontantQuitus,
  getResumeGieTiers,
  listQuitusSocietes,
} from "../../services/quitusService";
import { getSocieteIdLiee } from "../../services/quitusLinkService";
import {
  optionsSocietesCompta,
  perimetreSocietesQuitus,
  societeIdPourContexteCompta,
  societeSiegePourResume,
} from "../../services/quitusComptaScope";
import {
  SUBSIDIARY_CONTEXT_EVENT,
} from "../../services/subsidiaryContext";
import "../../styles/ressources-humaines.css";
import "../../styles/comptabilite.css";

const STORAGE_KEY = "gie_quitus_societe_id";

function lireSocieteInitiale() {
  return localStorage.getItem(STORAGE_KEY) || getSocieteIdLiee() || "";
}
const PAGE_SIZES = [10, 25, 50];
const DEFAULT_PAGE_SIZE = 10;

function societeLabel(s) {
  return s?.legal_name || s?.nom || s?.name || "Société";
}

function formatDateFr(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("fr-FR");
}

function soldeNet(ligne) {
  return (Number(ligne.nous_doit) || 0) - (Number(ligne.on_lui_doit) || 0);
}

function TiersSkeleton() {
  return (
    <div className="compta-skeleton" aria-hidden>
      <div className="compta-skeleton__banner">
        <div className="compta-skeleton__lines">
          <span className="compta-skeleton__chip" />
          <span className="compta-skeleton__chip" />
          <span className="compta-skeleton__title" />
          <span className="compta-skeleton__text" />
        </div>
        <div className="compta-skeleton__tiles">
          <span />
          <span />
          <span />
        </div>
      </div>
      <div className="compta-tiers-skeleton-table">
        <span />
        <span />
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}

/**
 * @param {{
 *   kind: "clients" | "fournisseurs",
 *   societeIdFixe?: string,
 *   societeNom?: string,
 *   masquerSelecteur?: boolean,
 *   filAriane?: { label: string, to?: string, current?: boolean }[],
 * }} props
 */
export default function TiersQuitusPage({
  kind,
  societeIdFixe = "",
  societeNom = "",
  masquerSelecteur = false,
  filAriane,
}) {
  const societeImposee = Boolean(societeIdFixe);
  const isClients = kind === "clients";
  const titre = isClients ? "Clients" : "Fournisseurs";
  const sousTitre = isClients
    ? "Qui vous doit, et à qui vous devez — lecture seule Quitus"
    : "Dettes fournisseurs et avances — lecture seule Quitus";
  const IconKind = isClients ? Users : Building2;

  const [societes, setSocietes] = useState([]);
  const [societeId, setSocieteId] = useState(() => societeIdFixe || lireSocieteInitiale());
  const [payload, setPayload] = useState(null);
  const [loadingList, setLoadingList] = useState(!societeIdFixe);
  const [loadingTiers, setLoadingTiers] = useState(false);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState("all");
  const [tri, setTri] = useState("net-desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const [scopeTick, setScopeTick] = useState(0);

  useEffect(() => {
    const refresh = () => setScopeTick((n) => n + 1);
    window.addEventListener(SUBSIDIARY_CONTEXT_EVENT, refresh);
    return () => window.removeEventListener(SUBSIDIARY_CONTEXT_EVENT, refresh);
  }, []);

  useEffect(() => {
    if (societeImposee) {
      setSocieteId(String(societeIdFixe));
      setLoadingList(false);
      setError("");
      return undefined;
    }

    let cancelled = false;
    setLoadingList(true);
    setError("");

    listQuitusSocietes()
      .then((list) => {
        if (cancelled) return;
        const liee = getSocieteIdLiee();
        const perimetre = liee ? perimetreSocietesQuitus(list, liee) : [];
        const options = optionsSocietesCompta(perimetre);
        setSocietes(options);
        if (!options.length) {
          setSocieteId("");
          setPayload(null);
          setError(
            liee
              ? "Aucune société comptable dans le périmètre lié à cette entreprise."
              : "Associez d’abord une société Quitus à cette entreprise.",
          );
          return;
        }
        const choisi =
          societeIdPourContexteCompta(options) ||
          societeSiegePourResume(options, liee);
        setSocieteId(choisi);
        if (choisi) localStorage.setItem(STORAGE_KEY, choisi);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err.message || "Erreur au chargement des sociétés Quitus");
        setSocietes([]);
        setPayload(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken, societeImposee, societeIdFixe, scopeTick]);

  useEffect(() => {
    if (societeImposee || !societes.length) return;
    const choisi = societeIdPourContexteCompta(societes);
    if (choisi && choisi !== societeId) {
      setSocieteId(choisi);
      localStorage.setItem(STORAGE_KEY, choisi);
    }
  }, [scopeTick, societes, societeId, societeImposee]);

  const loadTiers = useCallback(async (id) => {
    if (!id) {
      setPayload(null);
      return;
    }
    setLoadingTiers(true);
    setError("");
    try {
      setPayload(await getResumeGieTiers(id));
    } catch (err) {
      setPayload(null);
      setError(err.message || "Erreur au chargement des tiers Quitus");
    } finally {
      setLoadingTiers(false);
    }
  }, []);

  useEffect(() => {
    if (!societeId || loadingList) return undefined;
    loadTiers(societeId);
    return undefined;
  }, [societeId, loadingList, loadTiers]);

  const actualiser = () => {
    if (societeImposee) {
      if (societeId) loadTiers(societeId);
      return;
    }
    if (societes.length === 0 || error) {
      setReloadToken((n) => n + 1);
      return;
    }
    if (societeId) loadTiers(societeId);
  };

  const busy = loadingList || loadingTiers;
  const devise = payload?.devise || "XAF";
  const lignesBrutes = useMemo(() => {
    const raw = isClients ? payload?.clients : payload?.fournisseurs;
    return Array.isArray(raw) ? raw : [];
  }, [payload, isClients]);

  const filtreActif = filtre !== "all" || Boolean(recherche.trim());

  const choisirFiltre = useCallback((valeur) => {
    setFiltre(valeur);
    setPage(1);
  }, []);

  useEffect(() => {
    setPage(1);
  }, [recherche, tri, pageSize, kind, societeId]);

  const basculerTri = (cle) => {
    setTri((courant) => {
      if (courant === `${cle}-desc`) return `${cle}-asc`;
      if (courant === `${cle}-asc`) return `${cle}-desc`;
      return `${cle}-desc`;
    });
  };

  const lignes = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    const filtered = lignesBrutes.filter((ligne) => {
      const nous = Number(ligne.nous_doit) || 0;
      const eux = Number(ligne.on_lui_doit) || 0;
      if (filtre === "nous" && nous <= 0) return false;
      if (filtre === "eux" && eux <= 0) return false;
      if (!q) return true;
      const code = String(ligne.code || "").toLowerCase();
      const nom = String(ligne.nom || "").toLowerCase();
      return code.includes(q) || nom.includes(q);
    });
    const sorted = [...filtered];
    const sens = tri.endsWith("-asc") ? 1 : -1;
    const cle = tri.replace(/-asc$|-desc$/, "");
    sorted.sort((a, b) => {
      if (cle === "nom") {
        return (
          sens *
          String(a.nom || a.code || "").localeCompare(
            String(b.nom || b.code || ""),
            "fr",
            { sensitivity: "base" },
          )
        );
      }
      if (cle === "nous") {
        return sens * ((Number(a.nous_doit) || 0) - (Number(b.nous_doit) || 0));
      }
      if (cle === "eux") {
        return (
          sens * ((Number(a.on_lui_doit) || 0) - (Number(b.on_lui_doit) || 0))
        );
      }
      return sens * (Math.abs(soldeNet(a)) - Math.abs(soldeNet(b)));
    });
    return sorted;
  }, [lignesBrutes, recherche, filtre, tri]);

  const totaux = useMemo(() => {
    return lignesBrutes.reduce(
      (acc, ligne) => ({
        nous_doit: acc.nous_doit + (Number(ligne.nous_doit) || 0),
        on_lui_doit: acc.on_lui_doit + (Number(ligne.on_lui_doit) || 0),
      }),
      { nous_doit: 0, on_lui_doit: 0 },
    );
  }, [lignesBrutes]);

  const totauxAffiches = useMemo(() => {
    if (!filtreActif) return totaux;
    return lignes.reduce(
      (acc, ligne) => ({
        nous_doit: acc.nous_doit + (Number(ligne.nous_doit) || 0),
        on_lui_doit: acc.on_lui_doit + (Number(ligne.on_lui_doit) || 0),
      }),
      { nous_doit: 0, on_lui_doit: 0 },
    );
  }, [lignes, filtreActif, totaux]);

  const ecart = totaux.nous_doit - totaux.on_lui_doit;
  const ecartAffiche =
    totauxAffiches.nous_doit - totauxAffiches.on_lui_doit;

  const totalPages = Math.max(1, Math.ceil(lignes.length / pageSize));
  const pageCourante = Math.min(page, totalPages);
  const indexDebut = (pageCourante - 1) * pageSize;
  const lignesPage = useMemo(
    () => lignes.slice(indexDebut, indexDebut + pageSize),
    [lignes, indexDebut, pageSize],
  );
  const indexFin = indexDebut + lignesPage.length;

  return (
    <div className="rh-dashboard compta-dashboard">
      <BreadcrumbTrail
        items={
          filAriane || [
            { label: "Finance", to: "/admin/comptabilite/tableau-de-bord" },
            { label: titre, current: true },
          ]
        }
      />

      <header className="compta-dashboard__header">
        <div className="compta-dashboard__intro">
          <h1 className="compta-dashboard__title">{titre}</h1>
          <p className="compta-dashboard__meta">{sousTitre}</p>
        </div>

        <div className="compta-dashboard__toolbar">
          <span className="compta-chip" title="Pilotée via Entreprise / Filiale en haut">
            {masquerSelecteur
              ? societeNom || "Société du périmètre"
              : societes.find((s) => String(s.id) === String(societeId))
                ? societeLabel(
                    societes.find((s) => String(s.id) === String(societeId)),
                  )
                : societeNom || "Société du périmètre"}
          </span>

          <button
            type="button"
            className="compta-dashboard__btn"
            onClick={actualiser}
            disabled={busy}
          >
            <RefreshCw size={15} aria-hidden />
            Actualiser
          </button>
        </div>
      </header>

      {error ? (
        <div className="compta-dashboard__error" role="alert">
          <AlertTriangle className="compta-dashboard__error-icon" aria-hidden />
          <div className="compta-dashboard__error-copy">
            <p className="compta-dashboard__error-title">
              Données Quitus indisponibles
            </p>
            <p className="compta-dashboard__error-text">{error}</p>
          </div>
          <button
            type="button"
            className="compta-dashboard__btn"
            onClick={actualiser}
            disabled={busy}
          >
            Réessayer
          </button>
        </div>
      ) : null}

      {busy ? (
        <div role="status" aria-live="polite" aria-busy="true">
          <p className="compta-skeleton__sr">
            Chargement des {titre.toLowerCase()}…
          </p>
          <TiersSkeleton />
        </div>
      ) : null}

      {payload && !busy ? (
        <>
          <section className="compta-tiers-hero" aria-label="Contexte">
            <div className="compta-tiers-hero__main">
              <div className="compta-tiers-hero__icon" aria-hidden>
                <IconKind size={22} />
              </div>
              <div>
                <div className="compta-context__badges">
                  <span className="compta-chip">
                    Exercice {payload.exercice || "—"}
                  </span>
                  <span className="compta-chip compta-chip--soft">
                    {devise}
                  </span>
                  <span className="compta-chip compta-chip--soft">
                    Lecture seule
                  </span>
                </div>
                <h2 className="compta-tiers-hero__name">
                  {payload.societe || "Société"}
                </h2>
                <p className="compta-tiers-hero__period">
                  {payload.periode?.debut && payload.periode?.fin
                    ? `Période du ${formatDateFr(payload.periode.debut)} au ${formatDateFr(payload.periode.fin)}`
                    : "Période non renseignée"}
                </p>
              </div>
            </div>
            <p className="compta-tiers-hero__note">
              {isClients
                ? "Les montants viennent des écritures validées Quitus. Un client apparaît seulement s’il a un solde."
                : "Les montants viennent des écritures validées Quitus. Un fournisseur apparaît seulement s’il a un solde."}
            </p>
          </section>

          <section className="compta-tiers-kpis" aria-label="Totaux">
            <article className="compta-tiers-kpi compta-tiers-kpi--in">
              <div className="compta-tiers-kpi__head">
                <span>Ils nous doivent</span>
                <ArrowDownLeft size={16} aria-hidden />
              </div>
              <strong>{formatMontantQuitus(totaux.nous_doit, devise)}</strong>
              <p>
                {isClients
                  ? "Créances clients à encaisser"
                  : "Soldes débiteurs / avances fournisseurs"}
              </p>
            </article>
            <article className="compta-tiers-kpi compta-tiers-kpi--out">
              <div className="compta-tiers-kpi__head">
                <span>On leur doit</span>
                <ArrowUpRight size={16} aria-hidden />
              </div>
              <strong>{formatMontantQuitus(totaux.on_lui_doit, devise)}</strong>
              <p>
                {isClients
                  ? "Avoirs ou avances reçues des clients"
                  : "Dettes fournisseurs à régler"}
              </p>
            </article>
            <article
              className={`compta-tiers-kpi compta-tiers-kpi--net${
                ecart > 0 ? " is-positive" : ecart < 0 ? " is-negative" : ""
              }`}
            >
              <div className="compta-tiers-kpi__head">
                <span>Solde net</span>
                <IconKind size={16} aria-hidden />
              </div>
              <strong>{formatMontantQuitus(ecart, devise)}</strong>
              <p>
                {lignesBrutes.length}{" "}
                {lignesBrutes.length > 1 ? "fiches" : "fiche"} ·{" "}
                {ecart > 0
                  ? "position favorable"
                  : ecart < 0
                    ? "position défavorable"
                    : "à l’équilibre"}
              </p>
            </article>
          </section>

          <section className="compta-tiers-panel">
            <div className="compta-tiers-panel__toolbar">
              <label className="compta-tiers-search">
                <Search size={15} aria-hidden />
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder={`Nom ou code…`}
                  aria-label={`Rechercher un ${isClients ? "client" : "fournisseur"}`}
                />
              </label>
              <div
                className="compta-tiers-filters"
                role="group"
                aria-label="Filtrer les soldes"
              >
                <span className="compta-tiers-filters__legend">Afficher</span>
                <label className="compta-tiers-check">
                  <input
                    type="checkbox"
                    checked={filtre === "all"}
                    onChange={() => choisirFiltre("all")}
                  />
                  Tous
                </label>
                <label className="compta-tiers-check">
                  <input
                    type="checkbox"
                    checked={filtre === "nous"}
                    onChange={() => choisirFiltre("nous")}
                  />
                  Ils nous doivent
                </label>
                <label className="compta-tiers-check">
                  <input
                    type="checkbox"
                    checked={filtre === "eux"}
                    onChange={() => choisirFiltre("eux")}
                  />
                  On leur doit
                </label>
              </div>
            </div>

            {lignes.length === 0 ? (
              <div className="compta-tiers-empty compta-tiers-reveal">
                <IconKind size={28} aria-hidden />
                <p>
                  {recherche.trim()
                    ? `Aucun résultat pour « ${recherche} ».`
                    : filtre !== "all"
                      ? "Aucun tiers pour ce filtre."
                      : `Aucun ${isClients ? "client" : "fournisseur"} avec un solde non nul.`}
                </p>
              </div>
            ) : (
              <>
                <div
                  key={`table-${filtre}-${recherche.trim()}-${tri}-${pageCourante}-${pageSize}`}
                  className="compta-tiers-table-wrap compta-tiers-reveal"
                >
                  <table className="compta-tiers-table">
                    <thead>
                      <tr>
                        <th>
                          <button
                            type="button"
                            className="compta-tiers-th-btn"
                            onClick={() => basculerTri("nom")}
                          >
                            {isClients ? "Client" : "Fournisseur"}
                            {tri.startsWith("nom")
                              ? tri.endsWith("-asc")
                                ? " ↑"
                                : " ↓"
                              : ""}
                          </button>
                        </th>
                        <th>Situation</th>
                        <th className="is-num">
                          <button
                            type="button"
                            className="compta-tiers-th-btn is-num"
                            onClick={() => basculerTri("nous")}
                          >
                            Nous doit
                            {tri.startsWith("nous")
                              ? tri.endsWith("-asc")
                                ? " ↑"
                                : " ↓"
                              : ""}
                          </button>
                        </th>
                        <th className="is-num">
                          <button
                            type="button"
                            className="compta-tiers-th-btn is-num"
                            onClick={() => basculerTri("eux")}
                          >
                            On lui doit
                            {tri.startsWith("eux")
                              ? tri.endsWith("-asc")
                                ? " ↑"
                                : " ↓"
                              : ""}
                          </button>
                        </th>
                        <th className="is-num">
                          <button
                            type="button"
                            className="compta-tiers-th-btn is-num"
                            onClick={() => basculerTri("net")}
                          >
                            Net
                            {tri.startsWith("net")
                              ? tri.endsWith("-asc")
                                ? " ↑"
                                : " ↓"
                              : ""}
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {lignesPage.map((ligne) => {
                        const net = soldeNet(ligne);
                        const nous = Number(ligne.nous_doit) || 0;
                        const eux = Number(ligne.on_lui_doit) || 0;
                        let situation = "Équilibré";
                        let situationClass = "is-neutral";
                        if (nous > 0 && eux === 0) {
                          situation = isClients ? "Créance" : "Avance";
                          situationClass = "is-in";
                        } else if (eux > 0 && nous === 0) {
                          situation = isClients ? "Avoir" : "Dette";
                          situationClass = "is-out";
                        } else if (nous > 0 && eux > 0) {
                          situation = "Mixte";
                          situationClass = "is-mix";
                        }
                        return (
                          <tr key={ligne.code}>
                            <td>
                              <div className="compta-tiers-identity">
                                <strong>{ligne.nom || "—"}</strong>
                                <span>{ligne.code}</span>
                              </div>
                            </td>
                            <td>
                              <span
                                className={`compta-tiers-badge ${situationClass}`}
                              >
                                {situation}
                              </span>
                            </td>
                            <td className="is-num">
                              {nous > 0
                                ? formatMontantQuitus(nous, devise)
                                : "—"}
                            </td>
                            <td className="is-num">
                              {eux > 0
                                ? formatMontantQuitus(eux, devise)
                                : "—"}
                            </td>
                            <td
                              className={`is-num${
                                net > 0
                                  ? " is-positive"
                                  : net < 0
                                    ? " is-negative"
                                    : ""
                              }`}
                            >
                              {formatMontantQuitus(net, devise)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={2}>
                          {filtreActif
                            ? `Sous-total · ${lignes.length} sur ${lignesBrutes.length}`
                            : `Totaux · ${lignesBrutes.length}`}
                        </td>
                        <td className="is-num">
                          {formatMontantQuitus(
                            totauxAffiches.nous_doit,
                            devise,
                          )}
                        </td>
                        <td className="is-num">
                          {formatMontantQuitus(
                            totauxAffiches.on_lui_doit,
                            devise,
                          )}
                        </td>
                        <td
                          className={`is-num${
                            ecartAffiche > 0
                              ? " is-positive"
                              : ecartAffiche < 0
                                ? " is-negative"
                                : ""
                          }`}
                        >
                          {formatMontantQuitus(ecartAffiche, devise)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="compta-tiers-pagination">
                  <p className="compta-tiers-pagination__meta">
                    {indexDebut + 1}–{indexFin} sur {lignes.length}
                  </p>
                  <label className="compta-tiers-pagination__size">
                    Par page
                    <select
                      value={pageSize}
                      onChange={(e) => setPageSize(Number(e.target.value))}
                    >
                      {PAGE_SIZES.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="compta-tiers-pagination__nav">
                    <button
                      type="button"
                      className="compta-tiers-pagination__btn"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      disabled={pageCourante <= 1}
                      aria-label="Page précédente"
                    >
                      <ChevronLeft size={16} aria-hidden />
                    </button>
                    <span className="compta-tiers-pagination__page">
                      {pageCourante} / {totalPages}
                    </span>
                    <button
                      type="button"
                      className="compta-tiers-pagination__btn"
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      disabled={pageCourante >= totalPages}
                      aria-label="Page suivante"
                    >
                      <ChevronRight size={16} aria-hidden />
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
