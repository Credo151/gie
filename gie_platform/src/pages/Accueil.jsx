import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "../components/navigation/BrandLogo";
import {
  IconRhAccounts,
  IconRhEmployees,
  IconRhGroup,
  IconRhLeave,
  IconRhPayroll,
} from "../components/features/ressources-humaines/RhDashboardIcons";
import { LOGIN_ENTRY, REGISTER } from "../constants/routes";
import { submitCompanyApplication } from "../services/applicationsService";
import "../styles/accueil.css";

const NAV_LINKS = [
  { href: "#portails", label: "Espaces" },
  { href: "#modules", label: "Modules" },
  { href: "#rh", label: "RH" },
  { href: "#groupes", label: "Groupes" },
  { href: "#contact", label: "Démo" },
];

const PORTALS = [
  {
    kicker: "Staff GIE",
    title: "Administration plateforme",
    text: "Pilotez les entreprises clientes, activez les modules, gérez les comptes et suivez l’activité de la plateforme.",
    points: ["Entreprises multi-tenant", "Catalogue de modules", "Journal d’activité"],
  },
  {
    kicker: "Direction & RH",
    title: "Back-office entreprise",
    text: "Un espace métier pour administrer RH, facturation, CRM, stocks et projets selon les modules activés.",
    points: ["Tableau de bord", "Paramètres entreprise", "Contexte holding / filiale"],
  },
  {
    kicker: "Collaborateurs",
    title: "Portail employé",
    text: "Chaque salarié accède à son profil, ses congés et ses bulletins de paie, sans le back-office.",
    points: ["Demandes de congé", "Bulletins", "Profil"],
  },
];

const MODULES = [
  {
    key: "rh",
    title: "Ressources humaines",
    text: "Cœur de la plateforme : employés, organigramme, congés, paie, présences, recrutement et documents.",
    badge: "Complet",
    Icon: IconRhEmployees,
  },
  {
    key: "crm",
    title: "CRM",
    text: "Clients, groupes et tickets d’assistance. Déploiement progressif sur le même socle.",
    badge: "Progressif",
    Icon: IconCrm,
  },
  {
    key: "factures",
    title: "Facturation",
    text: "Factures, avoirs, codes promo et abonnements. Module en cours de déploiement.",
    badge: "Progressif",
    Icon: IconInvoice,
  },
  {
    key: "produits",
    title: "Produits & stocks",
    text: "Catalogue, entrepôts, fournisseurs, transferts et bons de commande.",
    badge: "Progressif",
    Icon: IconStock,
  },
  {
    key: "projets",
    title: "Projets",
    text: "Tableaux de suivi, tâches et collaboration d’équipe sur les dossiers en cours.",
    badge: "Progressif",
    Icon: IconProjects,
  },
  {
    key: "finances",
    title: "Gestion financière",
    text: "Comptabilité, trésorerie et suivi des flux financiers de l’entreprise.",
    badge: "Progressif",
    Icon: IconFinance,
  },
  {
    key: "statistiques",
    title: "Statistiques",
    text: "Indicateurs d’activité et tableaux de bord pour piloter la performance.",
    badge: "Progressif",
    Icon: IconStats,
  },
  {
    key: "administrations",
    title: "Administrations",
    text: "Contrats, agendas, documents internes et partenaires administratifs.",
    badge: "Progressif",
    Icon: IconAdmin,
  },
];

const RH_FEATURES = [
  { title: "Employés & comptes", text: "Fiches, matricules et création automatique du compte collaborateur.", Icon: IconRhAccounts },
  { title: "Départements", text: "Hiérarchie, organigramme et association des équipes.", Icon: IconRhGroup },
  { title: "Congés", text: "Demandes, soldes et validation par le service RH.", Icon: IconRhLeave },
  { title: "Paie", text: "Bulletins, génération manuelle ou automatique, montants en FCFA.", Icon: IconRhPayroll },
];

const COMPANY_TYPES = [
  {
    title: "Entreprise autonome",
    text: "Un seul périmètre. Idéal pour une société indépendante qui veut tout centraliser.",
  },
  {
    title: "Siège / groupe",
    text: "Créez des filiales, basculez de contexte et consolidez la vue RH du groupe.",
  },
  {
    title: "Filiale",
    text: "Chaque entité gère son quotidien, rattachée à un siège qui supervise.",
  },
];

const STEPS = [
  {
    n: "01",
    title: "Dossier",
    text: "Vous enregistrez votre entreprise et décrivez votre organisation.",
  },
  {
    n: "02",
    title: "Examen",
    text: "L’équipe GIE vérifie le dossier, active les modules et prépare les accès.",
  },
  {
    n: "03",
    title: "Accès",
    text: "Après validation, vous recevez le compte administrateur et démarrez.",
  },
];

function IconCrm() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="8" y="10" width="32" height="28" rx="4" fill="var(--primary-200, #BFDBFE)" />
      <circle cx="18" cy="22" r="5" fill="var(--brand-primary, #2563EB)" />
      <path d="M12 34c1.4-4 3.8-6 6-6s4.6 2 6 6" fill="var(--brand-primary, #2563EB)" opacity="0.35" />
      <rect x="26" y="18" width="10" height="2.5" rx="1" fill="var(--brand-primary, #2563EB)" opacity="0.45" />
      <rect x="26" y="24" width="8" height="2.5" rx="1" fill="var(--brand-primary, #2563EB)" opacity="0.28" />
    </svg>
  );
}

function IconInvoice() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="12" y="6" width="24" height="36" rx="3" fill="var(--brand-primary, #2563EB)" />
      <rect x="16" y="12" width="16" height="2.5" rx="1" fill="var(--primary-50, #EFF6FF)" />
      <rect x="16" y="18" width="12" height="2" rx="1" fill="var(--primary-50, #EFF6FF)" opacity="0.75" />
      <rect x="16" y="23" width="14" height="2" rx="1" fill="var(--primary-50, #EFF6FF)" opacity="0.55" />
      <rect x="16" y="32" width="10" height="4" rx="1" fill="var(--primary-300, #93C5FD)" />
    </svg>
  );
}

function IconStock() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="6" y="22" width="16" height="16" rx="2" fill="var(--primary-200, #BFDBFE)" />
      <rect x="26" y="14" width="16" height="24" rx="2" fill="var(--brand-primary, #2563EB)" />
      <rect x="16" y="18" width="16" height="20" rx="2" fill="var(--primary-300, #93C5FD)" />
      <path d="M24 24v8M20 28h8" stroke="var(--brand-primary, #2563EB)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function IconProjects() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="8" y="10" width="10" height="28" rx="2" fill="var(--primary-200, #BFDBFE)" />
      <rect x="20" y="10" width="10" height="28" rx="2" fill="var(--primary-300, #93C5FD)" />
      <rect x="32" y="10" width="8" height="28" rx="2" fill="var(--brand-primary, #2563EB)" />
      <rect x="11" y="16" width="4" height="8" rx="1" fill="var(--brand-primary, #2563EB)" opacity="0.25" />
      <rect x="23" y="14" width="4" height="12" rx="1" fill="var(--brand-primary, #2563EB)" opacity="0.25" />
    </svg>
  );
}

function IconFinance() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="8" y="8" width="32" height="32" rx="6" fill="var(--brand-secondary, #1E3A8A)" />
      <path d="M16 30V22M24 30V18M32 30V14" stroke="var(--primary-50, #EFF6FF)" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function IconStats() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="8" y="8" width="32" height="32" rx="6" fill="var(--primary-200, #BFDBFE)" />
      <path d="M14 30l7-8 6 4 8-10" stroke="var(--brand-primary, #2563EB)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="35" cy="16" r="2.2" fill="var(--brand-primary, #2563EB)" />
    </svg>
  );
}

function IconAdmin() {
  return (
    <svg width="40" height="40" viewBox="0 0 48 48" fill="none" aria-hidden>
      <rect x="10" y="8" width="28" height="32" rx="3" fill="var(--brand-primary, #2563EB)" />
      <rect x="16" y="14" width="16" height="2.5" rx="1" fill="var(--primary-50, #EFF6FF)" />
      <rect x="16" y="20" width="12" height="2" rx="1" fill="var(--primary-50, #EFF6FF)" opacity="0.8" />
      <rect x="16" y="26" width="14" height="2" rx="1" fill="var(--primary-50, #EFF6FF)" opacity="0.6" />
      <rect x="16" y="32" width="8" height="2" rx="1" fill="var(--primary-200, #BFDBFE)" />
    </svg>
  );
}

function ProductMockup() {
  return (
    <div className="accueil-mock" aria-hidden="true">
      <div className="accueil-mock__bar">
        <span />
        <span />
        <span />
        <p>GIE · Tableau de bord RH</p>
      </div>
      <div className="accueil-mock__body">
        <aside className="accueil-mock__side">
          <div className="accueil-mock__mark">G</div>
          <div className="accueil-mock__nav">
            <i className="is-on" />
            <i />
            <i />
            <i />
            <i />
          </div>
        </aside>
        <div className="accueil-mock__main">
          <div className="accueil-mock__stats">
            <article>
              <small>Masse salariale</small>
              <strong>12,4 M FCFA</strong>
            </article>
            <article>
              <small>Employés actifs</small>
              <strong>48</strong>
            </article>
            <article>
              <small>Congés en attente</small>
              <strong>6</strong>
            </article>
          </div>
          <div className="accueil-mock__list">
            <div>
              <b>Awa Diop</b>
              <span>RH · CDD</span>
            </div>
            <div>
              <b>Jean Koffi</b>
              <span>Finance · CDI</span>
            </div>
            <div>
              <b>Mariam Traoré</b>
              <span>Ops · Stage</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const EMPTY_FORM = {
  name: "",
  company: "",
  email: "",
  role: "Direction",
  message: "",
};

export default function Accueil() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const previousLang = document.documentElement.lang;
    document.title = "GIE — Gestion intégrée des entreprises";
    document.documentElement.lang = "fr";
    return () => {
      document.documentElement.lang = previousLang;
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");
    setSending(true);
    try {
      await submitCompanyApplication({
        source: "demo",
        companyName: form.company,
        contactName: form.name,
        contactEmail: form.email,
        contactRole: form.role,
        message: form.message,
      });
      setSent(true);
      setForm(EMPTY_FORM);
    } catch (err) {
      setFormError(err.message || "Impossible d'envoyer la demande");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="accueil-page">
      <a className="accueil-skip" href="#contenu">
        Aller au contenu
      </a>

      <header className="accueil-header">
        <div className="accueil-shell accueil-header__inner">
          <Link to="/accueil" className="accueil-header__brand" onClick={closeMenu}>
            <BrandLogo />
          </Link>

          <nav
            id="accueil-menu"
            className={`accueil-nav ${menuOpen ? "is-open" : ""}`}
            aria-label="Navigation principale"
          >
            {NAV_LINKS.map((link) => (
              <a key={link.href} href={link.href} onClick={closeMenu}>
                {link.label}
              </a>
            ))}
            <div className="accueil-nav__actions">
              <Link to={REGISTER} className="accueil-btn accueil-btn--primary" onClick={closeMenu}>
                S'enregistrer
              </Link>
              <Link to={LOGIN_ENTRY} className="accueil-btn accueil-btn--ghost" onClick={closeMenu}>
                Se connecter
              </Link>
            </div>
          </nav>

          <button
            type="button"
            className="accueil-burger"
            aria-expanded={menuOpen}
            aria-controls="accueil-menu"
            aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>
      </header>

      <main id="contenu">
        <section className="accueil-hero">
          <div className="accueil-shell accueil-hero__grid">
            <div className="accueil-hero__copy">
              <p className="accueil-kicker">SaaS multi-entreprises</p>
              <h1>Une plateforme pour piloter toute l’entreprise.</h1>
              <p className="accueil-lead">
                GIE rassemble d’abord la RH, puis facturation, CRM, stocks et
                projets selon les modules activés. Trois espaces distincts —
                administration, back-office et portail collaborateur — pour les
                groupes comme pour les sociétés autonomes.
              </p>
              <div className="accueil-hero__actions">
                <Link to={REGISTER} className="accueil-btn accueil-btn--primary">
                  S'enregistrer
                </Link>
                <a href="#contact" className="accueil-btn accueil-btn--outline">
                  Demander une démo
                </a>
              </div>
              <ul className="accueil-hero__facts">
                <li>Plusieurs entreprises</li>
                <li>Siège et filiales</li>
                <li>Modules activables</li>
              </ul>
            </div>
            <ProductMockup />
          </div>
        </section>

        <section className="accueil-strip" aria-label="Chiffres clés">
          <div className="accueil-shell accueil-strip__grid">
            <div>
              <strong>3</strong>
              <span>espaces utilisateurs</span>
            </div>
            <div>
              <strong>5</strong>
              <span>modules métier</span>
            </div>
            <div>
              <strong>1</strong>
              <span>socle multi-tenant</span>
            </div>
            <div>
              <strong>RH</strong>
              <span>cœur déjà opérationnel</span>
            </div>
          </div>
        </section>

        <section id="portails" className="accueil-section">
          <div className="accueil-shell">
            <header className="accueil-section__head">
              <p className="accueil-kicker">Architecture</p>
              <h2>Trois espaces, un même GIE</h2>
              <p>
                Chaque profil arrive au bon endroit : staff plateforme, équipes
                d’entreprise ou collaborateurs.
              </p>
            </header>
            <div className="accueil-cards accueil-cards--3">
              {PORTALS.map((portal) => (
                <article key={portal.title} className="accueil-card">
                  <p className="accueil-kicker">{portal.kicker}</p>
                  <h3>{portal.title}</h3>
                  <p>{portal.text}</p>
                  <ul>
                    {portal.points.map((point) => (
                      <li key={point}>{point}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="modules" className="accueil-section accueil-section--tint">
          <div className="accueil-shell">
            <header className="accueil-section__head">
              <p className="accueil-kicker">Catalogue</p>
              <h2>Activez uniquement ce dont vous avez besoin</h2>
              <p>
                Les modules s’ouvrent entreprise par entreprise. Le RH est
                opérationnel ; les autres métiers se déploient progressivement
                sur le même socle.
              </p>
            </header>
            <div className="accueil-cards accueil-cards--modules">
              {MODULES.map((module) => (
                <article key={module.key} className="accueil-card accueil-card--module">
                  <div className="accueil-card__icon">
                    <module.Icon />
                  </div>
                  <div>
                    <span className="accueil-badge">{module.badge}</span>
                    <h3>{module.title}</h3>
                    <p>{module.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="rh" className="accueil-section">
          <div className="accueil-shell">
            <header className="accueil-section__head">
              <p className="accueil-kicker">Cœur fonctionnel</p>
              <h2>Le RH, de la fiche employé au bulletin</h2>
              <p>
                Recrutement, organigramme, congés, présences, paie et documents :
                un cycle RH complet, y compris pour les groupes.
              </p>
            </header>
            <div className="accueil-cards accueil-cards--4">
              {RH_FEATURES.map((feature) => (
                <article key={feature.title} className="accueil-card accueil-card--feature">
                  <feature.Icon />
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="groupes" className="accueil-section accueil-section--tint">
          <div className="accueil-shell accueil-split">
            <header className="accueil-section__head accueil-section__head--left">
              <p className="accueil-kicker">Groupes</p>
              <h2>Autonome, siège ou filiale</h2>
              <p>
                GIE distingue trois types d’entreprise. Un holding peut créer des
                filiales, changer de contexte et superviser l’ensemble.
              </p>
            </header>
            <div className="accueil-cards accueil-cards--stack">
              {COMPANY_TYPES.map((type, index) => (
                <article key={type.title} className="accueil-card accueil-card--row">
                  <span className="accueil-index">{String(index + 1).padStart(2, "0")}</span>
                  <div>
                    <h3>{type.title}</h3>
                    <p>{type.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="accueil-section">
          <div className="accueil-shell">
            <header className="accueil-section__head">
              <p className="accueil-kicker">Mise en route</p>
              <h2>Trois étapes pour démarrer</h2>
            </header>
            <ol className="accueil-steps">
              {STEPS.map((step) => (
                <li key={step.n}>
                  <span>{step.n}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="contact" className="accueil-section accueil-cta">
          <div className="accueil-shell accueil-cta__grid">
            <div>
              <p className="accueil-kicker">Démonstration</p>
              <h2>Voyez GIE sur votre périmètre</h2>
              <p className="accueil-lead">
                Décrivez votre organisation. Nous vous montrons le back-office,
                le portail collaborateur et, le cas échéant, la vue groupe.
              </p>
              <p className="accueil-cta__mail">
                Pour ouvrir un compte,{" "}
                <Link to={REGISTER}>enregistrez votre entreprise</Link>.
                Ou écrivez-nous :{" "}
                <a href="mailto:contact@gie-platform.com">contact@gie-platform.com</a>
              </p>
            </div>

            {sent ? (
              <div className="accueil-form accueil-form--done" role="status">
                <h3>Demande envoyée</h3>
                <p>
                  Merci. Votre demande a bien été transmise à l’équipe GIE.
                  Nous vous recontactons pour planifier une démonstration.
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Link to={REGISTER} className="accueil-btn accueil-btn--primary">
                    S'enregistrer
                  </Link>
                  <button
                    type="button"
                    className="accueil-btn accueil-btn--outline"
                    onClick={() => setSent(false)}
                  >
                    Envoyer une autre demande
                  </button>
                </div>
              </div>
            ) : (
              <form className="accueil-form" onSubmit={handleSubmit}>
                <label>
                  Nom
                  <input
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    required
                    autoComplete="name"
                  />
                </label>
                <label>
                  Entreprise
                  <input
                    name="company"
                    value={form.company}
                    onChange={handleChange}
                    required
                    autoComplete="organization"
                  />
                </label>
                <label>
                  Email
                  <input
                    type="email"
                    name="email"
                    value={form.email}
                    onChange={handleChange}
                    required
                    autoComplete="email"
                  />
                </label>
                <label>
                  Profil
                  <select name="role" value={form.role} onChange={handleChange}>
                    <option>Direction</option>
                    <option>RH</option>
                    <option>Finance</option>
                    <option>Autre</option>
                  </select>
                </label>
                <label className="accueil-form__full">
                  Message
                  <textarea
                    name="message"
                    rows="4"
                    value={form.message}
                    onChange={handleChange}
                    placeholder="Taille de l’équipe, filiales, modules souhaités…"
                  />
                </label>
                {formError ? (
                  <p
                    className="accueil-form__full rounded-[10px] border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700"
                    role="alert"
                  >
                    {formError}
                  </p>
                ) : null}
                <button
                  type="submit"
                  className="accueil-btn accueil-btn--primary accueil-form__full"
                  disabled={sending}
                >
                  {sending ? "Envoi…" : "Envoyer la demande"}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>

      <footer className="accueil-footer">
        <div className="accueil-shell accueil-footer__inner">
          <BrandLogo />
          <nav aria-label="Pied de page">
            <a href="#portails">Espaces</a>
            <a href="#modules">Modules</a>
            <Link to={REGISTER}>S'enregistrer</Link>
            <Link to={LOGIN_ENTRY}>Connexion</Link>
            <a href="mailto:contact@gie-platform.com">Contact</a>
          </nav>
          <p>
            © {new Date().getFullYear()} GIE — Gestion intégrée des entreprises.
            Plateforme multi-entreprises, RH opérationnelle, autres modules en
            déploiement progressif.
          </p>
        </div>
      </footer>
    </div>
  );
}
