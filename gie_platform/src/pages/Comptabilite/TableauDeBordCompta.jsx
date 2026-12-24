/**
 * Tableau de bord Comptabilité — résumé Quitus (lecture seule).
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import BreadcrumbTrail from "../../components/ui/BreadcrumbTrail";
import RhStatCard from "../../components/features/ressources-humaines/RhStatCard";
import {
  IconCreances,
  IconDettes,
  IconTresorerie,
} from "../../components/features/comptabilite/ComptaDashboardIcons";
import { formatMontantQuitus, getResumeGie } from "../../services/quitusService";
import useSocieteQuitusLiee, {
  MESSAGE_SANS_DOSSIER,
} from "../../hooks/useSocieteQuitusLiee";
import useExercicesQuitus from "../../hooks/useExercicesQuitus";
import ExerciceQuitusSelect from "../../components/features/comptabilite/ExerciceQuitusSelect";
import "../../styles/ressources-humaines.css";
import "../../styles/comptabilite.css";

function ComptaSkeleton() {
  return (
    <div className="compta-skeleton" aria-hidden>
      <div className="compta-skeleton__banner">
        <div className="compta-skeleton__lines">
          <span className="compta-skeleton__chip" />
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
      <div className="compta-skeleton__stats">
        <span />
        <span />
        <span />
      </div>
      <div className="compta-skeleton__perf">
        <span className="compta-skeleton__chart" />
        <span className="compta-skeleton__side" />
      </div>
      <div className="compta-skeleton__compare">
        <span />
        <span />
      </div>
    </div>
  );
}

function formatCompact(value) {
  return new Intl.NumberFormat("fr-FR", {
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits: 1,
  }).format(Number(value) || 0);
}

function PerfTooltip({ active, payload, label, devise, series }) {
  if (!active || !payload?.length) return null;
  const actif = payload[0]?.payload;
  const lignes = Array.isArray(series) && series.length ? series : [actif].filter(Boolean);
  return (
    <div className="compta-chart-tooltip compta-chart-tooltip--list">
      <p className="compta-chart-tooltip__title">
        Point actif : <strong>{label || actif?.label}</strong>
      </p>
      <ul>
        {lignes.map((item) => {
          const estActif = item.label === (label || actif?.label);
          return (
            <li key={item.key || item.label} className={estActif ? "is-active" : ""}>
              <span>{item.label}</span>
              <strong className={toneClass(item.montant).trim()}>
                {formatMontantQuitus(item.montant, devise)}
              </strong>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function societeLabel(s) {
  return s?.legal_name || s?.nom || s?.name || "Société";
}

function formatDateFr(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("fr-FR");
}

function formatDateTimeFr(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("fr-FR");
}

function toneClass(value) {
  if (!Number.isFinite(value) || value === 0) return "";
  return value > 0 ? " is-positive" : " is-negative";
}

/** Indicateurs calculés uniquement à partir du JSON resume-gie. */
function buildDerived(resume) {
  const treso = Number(resume.solde_tresorerie) || 0;
  const creances = Number(resume.creances_clients) || 0;
  const dettes = Number(resume.dettes_fournisseurs) || 0;
  const ca = Number(resume.ca_ht) || 0;
  const resultat = Number(resume.resultat) || 0;
  const positionNette = treso + creances - dettes;
  const margePct = ca !== 0 ? Math.round((resultat / ca) * 1000) / 10 : null;

  return { treso, creances, dettes, ca, resultat, positionNette, margePct };
}

export default function TableauDeBordCompta() {
  const {
    societe,
    chargement: loadingList,
    erreur: erreurSociete,
    recharger,
  } = useSocieteQuitusLiee();
  const societeId = societe ? String(societe.id) : "";
  const {
    exercices,
    exerciceId,
    setExerciceId,
    pret: exercicesPrets,
  } = useExercicesQuitus(societeId);
  const [resume, setResume] = useState(null);
  const [loadingResume, setLoadingResume] = useState(false);
  const [erreurResume, setErreurResume] = useState("");

  const loadResume = useCallback(async (id, exercice) => {
    if (!id) {
      setResume(null);
      return;
    }
    setLoadingResume(true);
    setErreurResume("");
    try {
      setResume(await getResumeGie(id, exercice));
    } catch (err) {
      setResume(null);
      setErreurResume(err.message || "Erreur au chargement du résumé comptable");
    } finally {
      setLoadingResume(false);
    }
  }, []);

  useEffect(() => {
    if (loadingList || !exercicesPrets) return;
    loadResume(societeId, exerciceId);
  }, [societeId, exerciceId, loadingList, exercicesPrets, loadResume]);

  const error =
    erreurSociete ||
    (!loadingList && !societe ? MESSAGE_SANS_DOSSIER : "") ||
    erreurResume;

  const actualiser = () => {
    if (!societeId) {
      recharger();
      return;
    }
    loadResume(societeId, exerciceId);
  };

  const devise = resume?.devise || "XAF";
  const busy = loadingList || !exercicesPrets || loadingResume;
  const derived = useMemo(
    () => (resume ? buildDerived(resume) : null),
    [resume],
  );

  const maxFlux = derived
    ? Math.max(Math.abs(derived.creances), Math.abs(derived.dettes), 1)
    : 1;

  const perfChartData = useMemo(() => {
    if (!derived) return [];
    return [
      { key: "ca", label: "CA HT", montant: derived.ca },
      { key: "resultat", label: "Résultat", montant: derived.resultat },
      { key: "position", label: "Position nette", montant: derived.positionNette },
    ];
  }, [derived]);

  return (
    <div className="rh-dashboard compta-dashboard">
      <BreadcrumbTrail
        items={[
          { label: "Finance", to: "/admin/comptabilite/tableau-de-bord" },
          { label: "Tableau de bord", current: true },
        ]}
      />

      <header className="compta-dashboard__header">
        <div className="compta-dashboard__intro">
          <h1 className="compta-dashboard__title">Tableau de bord</h1>
          <p className="compta-dashboard__meta">
            Indicateurs comptables en lecture seule (Quitus)
          </p>
        </div>

        <div className="compta-dashboard__toolbar">
          <span className="compta-chip" title="Dossier Quitus de votre entreprise">
            {societe ? societeLabel(societe) : "Aucun dossier"}
          </span>

          <ExerciceQuitusSelect
            exercices={exercices}
            valeur={exerciceId}
            exerciceAffiche={resume?.exercice_id}
            onChange={setExerciceId}
            disabled={busy}
          />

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
            Chargement des indicateurs Quitus…
          </p>
          <ComptaSkeleton />
        </div>
      ) : null}

      {resume && !busy && derived ? (
        <>
          <section className="compta-context" aria-label="Contexte société">
            <div className="compta-context__main">
              <div className="compta-context__badges">
                <span className="compta-chip">Exercice {resume.exercice}</span>
                <span className="compta-chip compta-chip--soft">{devise}</span>
                <span className="compta-chip compta-chip--soft">
                  Lecture seule
                </span>
              </div>
              <h2 className="compta-context__name">{resume.societe}</h2>
              <p className="compta-context__period">
                {resume.periode?.debut && resume.periode?.fin
                  ? `Période du ${formatDateFr(resume.periode.debut)} au ${formatDateFr(resume.periode.fin)}`
                  : "Période non renseignée"}
              </p>
            </div>

            <div className="compta-context__highlights">
              <article className="compta-highlight">
                <p className="compta-highlight__label">CA HT</p>
                <p className="compta-highlight__value">
                  {formatMontantQuitus(resume.ca_ht, devise)}
                </p>
              </article>
              <article className={`compta-highlight${toneClass(derived.resultat)}`}>
                <p className="compta-highlight__label">Résultat</p>
                <p className="compta-highlight__value">
                  {formatMontantQuitus(resume.resultat, devise)}
                </p>
              </article>
              <article className="compta-highlight compta-highlight--muted">
                <p className="compta-highlight__label">Mis à jour</p>
                <p className="compta-highlight__value compta-highlight__value--sm">
                  {formatDateTimeFr(resume.maj_le)}
                </p>
              </article>
            </div>
          </section>

          <section className="compta-section">
            <div className="compta-section__head">
              <h2 className="compta-section__title">Liquidité</h2>
              <p className="compta-section__desc">
                Trésorerie et soldes clients / fournisseurs
              </p>
            </div>
            <div className="rh-dashboard__stats rh-dashboard__stats--group">
              <RhStatCard
                title="Trésorerie"
                value={formatMontantQuitus(resume.solde_tresorerie, devise)}
                subtitle="Solde disponible"
                Icon={IconTresorerie}
              />
              <RhStatCard
                title="Créances clients"
                value={formatMontantQuitus(resume.creances_clients, devise)}
                subtitle="Montants à encaisser"
                Icon={IconCreances}
              />
              <RhStatCard
                title="Dettes fournisseurs"
                value={formatMontantQuitus(resume.dettes_fournisseurs, devise)}
                subtitle="Montants à régler"
                Icon={IconDettes}
              />
            </div>
          </section>

          <section className="compta-section">
            <div className="compta-section__head">
              <h2 className="compta-section__title">Performance</h2>
              <p className="compta-section__desc">
                Activité et résultat sur la période
              </p>
            </div>

            <article className="compta-perf-board">
              <div className="compta-perf-board__split">
                <div className="compta-perf-board__chart">
                  <div className="compta-perf-board__chart-head">
                    <h3>Profil de performance</h3>
                    <span>Courbe des soldes clés · {devise}</span>
                  </div>
                  <div className="compta-perf-board__chart-body">
                    <ResponsiveContainer width="100%" height={280}>
                      <ComposedChart
                        data={perfChartData}
                        margin={{ top: 18, right: 20, left: 4, bottom: 10 }}
                      >
                        <defs>
                          <linearGradient id="comptaPerfFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="var(--brand-primary, #2563EB)" stopOpacity={0.26} />
                            <stop offset="100%" stopColor="var(--brand-primary, #2563EB)" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="4 6"
                          vertical={false}
                          stroke="color-mix(in srgb, var(--brand-secondary, #1E3A8A) 8%, transparent)"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fill: "var(--Couleurs-Primaire-950, #1E3A8A)", fontSize: 12, fontWeight: 600 }}
                          axisLine={{ stroke: "color-mix(in srgb, var(--brand-secondary, #1E3A8A) 18%, transparent)" }}
                          tickLine={false}
                          dy={8}
                        />
                        <YAxis
                          tick={{ fill: "var(--gray-500, #64748B)", fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                          width={64}
                          tickFormatter={formatCompact}
                        />
                        <ReferenceLine
                          y={0}
                          stroke="color-mix(in srgb, var(--brand-secondary, #1E3A8A) 28%, transparent)"
                          strokeDasharray="3 3"
                        />
                        <Tooltip
                          cursor={{ stroke: "color-mix(in srgb, var(--brand-primary, #2563EB) 25%, transparent)", strokeWidth: 1 }}
                          content={
                            <PerfTooltip devise={devise} series={perfChartData} />
                          }
                        />
                        <Area
                          type="monotone"
                          dataKey="montant"
                          name="montant"
                          stroke="none"
                          fill="url(#comptaPerfFill)"
                          isAnimationActive
                          activeDot={false}
                        />
                        <Line
                          type="monotone"
                          dataKey="montant"
                          name="montant"
                          stroke="var(--brand-primary, #2563EB)"
                          strokeWidth={2.75}
                          dot={{
                            r: 5,
                            fill: "#fff",
                            stroke: "var(--brand-primary, #2563EB)",
                            strokeWidth: 2.5,
                          }}
                          activeDot={{
                            r: 7,
                            fill: "var(--brand-primary, #2563EB)",
                            stroke: "#fff",
                            strokeWidth: 2,
                          }}
                          isAnimationActive
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <aside className="compta-perf-summary" aria-label="Résumé performance">
                  <header className="compta-perf-summary__head">
                    <h3>Résumé</h3>
                    <p>Lecture rapide de la courbe</p>
                  </header>

                  <ul className="compta-perf-summary__list">
                    <li>
                      <span className="compta-perf-summary__dot" style={{ background: "var(--brand-primary, #2563EB)" }} />
                      <div>
                        <p className="compta-perf-summary__label">CA HT</p>
                        <strong>{formatMontantQuitus(resume.ca_ht, devise)}</strong>
                        <p className="compta-perf-summary__hint">
                          Chiffre d’affaires hors taxes sur la période
                        </p>
                      </div>
                    </li>
                    <li>
                      <span
                        className="compta-perf-summary__dot"
                        style={{
                          background:
                            derived.resultat >= 0
                              ? "var(--success, #10B981)"
                              : "var(--error, #EF4444)",
                        }}
                      />
                      <div>
                        <p className="compta-perf-summary__label">Résultat</p>
                        <strong className={toneClass(derived.resultat).trim()}>
                          {formatMontantQuitus(resume.resultat, devise)}
                        </strong>
                        <p className="compta-perf-summary__hint">
                          {derived.resultat > 0
                            ? "Bénéfice sur la période"
                            : derived.resultat < 0
                              ? "Perte sur la période"
                              : "Résultat à l’équilibre"}
                          {derived.margePct == null
                            ? ""
                            : ` · marge ${derived.margePct} %`}
                        </p>
                      </div>
                    </li>
                    <li>
                      <span
                        className="compta-perf-summary__dot"
                        style={{
                          background:
                            derived.positionNette >= 0
                              ? "var(--success, #10B981)"
                              : "var(--error, #EF4444)",
                        }}
                      />
                      <div>
                        <p className="compta-perf-summary__label">Position nette</p>
                        <strong className={toneClass(derived.positionNette).trim()}>
                          {formatMontantQuitus(derived.positionNette, devise)}
                        </strong>
                        <p className="compta-perf-summary__hint">
                          Trésorerie + créances − dettes
                        </p>
                      </div>
                    </li>
                  </ul>

                  <p className="compta-perf-summary__verdict">
                    {derived.resultat < 0
                      ? "La courbe descend sur le résultat : l’activité génère une perte sur la période."
                      : derived.resultat > 0
                        ? "La courbe reste positive sur le résultat : l’activité dégage un bénéfice."
                        : "Le résultat est neutre sur la période."}
                  </p>
                </aside>
              </div>
            </article>
          </section>

          <section className="compta-panels" aria-label="Analyses">
            <article className="compta-panel compta-panel--wide">
              <div className="compta-panel__head">
                <h3 className="compta-panel__title">Créances vs dettes</h3>
                <p className="compta-panel__hint">
                  Comparaison clients à encaisser / fournisseurs à payer
                </p>
              </div>

              <div className="compta-compare">
                <div className="compta-compare__cols">
                  <div className="compta-compare__col">
                    <p className="compta-compare__label">
                      <i className="compta-dot compta-dot--creances" />
                      Créances clients
                    </p>
                    <strong>{formatMontantQuitus(resume.creances_clients, devise)}</strong>
                    <p className="compta-compare__hint">Ce que les clients vous doivent</p>
                    <div className="compta-bar__track" aria-hidden>
                      <span
                        className="compta-bar__fill compta-bar__fill--creances"
                        style={{
                          width: `${Math.min(
                            100,
                            (Math.abs(derived.creances) / maxFlux) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="compta-compare__pct">
                      {Math.round((Math.abs(derived.creances) / maxFlux) * 100)} % du plus
                      grand solde
                    </span>
                  </div>

                  <div className="compta-compare__col">
                    <p className="compta-compare__label">
                      <i className="compta-dot compta-dot--dettes" />
                      Dettes fournisseurs
                    </p>
                    <strong>
                      {formatMontantQuitus(resume.dettes_fournisseurs, devise)}
                    </strong>
                    <p className="compta-compare__hint">Ce que vous devez aux fournisseurs</p>
                    <div className="compta-bar__track" aria-hidden>
                      <span
                        className="compta-bar__fill compta-bar__fill--dettes"
                        style={{
                          width: `${Math.min(
                            100,
                            (Math.abs(derived.dettes) / maxFlux) * 100,
                          )}%`,
                        }}
                      />
                    </div>
                    <span className="compta-compare__pct">
                      {Math.round((Math.abs(derived.dettes) / maxFlux) * 100)} % du plus
                      grand solde
                    </span>
                  </div>
                </div>

                <p className="compta-compare__verdict">
                  {derived.creances === derived.dettes
                    ? "Créances et dettes sont à l’équilibre."
                    : derived.creances > derived.dettes
                      ? `Les créances dépassent les dettes de ${formatMontantQuitus(
                          Math.abs(derived.creances - derived.dettes),
                          devise,
                        )}.`
                      : `Les dettes dépassent les créances de ${formatMontantQuitus(
                          Math.abs(derived.dettes - derived.creances),
                          devise,
                        )}.`}
                </p>
              </div>
            </article>
          </section>
        </>
      ) : null}
    </div>
  );
}
