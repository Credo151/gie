import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Check,
  CircleCheck,
  Coins,
  GitBranch,
  Landmark,
  LayoutDashboard,
  Layers,
  Lock,
  Mail,
  Plus,
  UserRound,
  X,
} from "lucide-react";
import BrandLogo from "../components/navigation/BrandLogo";
import AppWindow from "../components/features/accueil/AppWindow";
import ModulePicker from "../components/features/accueil/ModulePicker";
import ProductTour from "../components/features/accueil/ProductTour";
import {
  DashboardScreen,
  EmployeePortalScreen,
  GroupScreen,
} from "../components/features/accueil/tourScreens";
import useCountUp from "../hooks/useCountUp";
import LanguageSwitcher from "../components/ui/LanguageSwitcher";
import { useLanguage } from "../i18n/LanguageContext";
import { LOGIN_ENTRY, REGISTER } from "../constants/routes";
import { submitCompanyApplication } from "../services/applicationsService";
import PricingSection from "../components/features/pricing/PricingSection";
import "../styles/accueil.css";

const NAV_LINKS = [
  { href: "#produit", label: "Produit" },
  { href: "#modules", label: "Modules" },
  { href: "#groupes", label: "Groupes" },
  { href: "#faq", label: "FAQ" },
  { href: "#contact", label: "Contact" },
];

const PERSONAS = [
  {
    id: "entreprise",
    label: "Entreprise",
    Icon: Building2,
    title: "Toute la gestion de votre entreprise, enfin réunie.",
    lead: "RH, paie, facturation, CRM et stocks sur une seule plateforme. Moins d’outils, moins de ressaisies, plus de temps pour piloter.",
    path: "",
    Screen: DashboardScreen,
  },
  {
    id: "groupe",
    label: "Groupe & filiales",
    Icon: Landmark,
    title: "Pilotez votre groupe et toutes vos filiales.",
    lead: "Basculez d’une entité à l’autre, consolidez la vue RH du groupe et gérez chaque filiale dans sa propre devise.",
    path: "groupe",
    Screen: GroupScreen,
  },
  {
    id: "collaborateurs",
    label: "Collaborateurs",
    Icon: UserRound,
    title: "Un espace simple pour chaque collaborateur.",
    lead: "Congés, bulletins de paie et profil accessibles en autonomie, sans solliciter le service RH à chaque demande.",
    path: "mon-espace",
    Screen: EmployeePortalScreen,
  },
];

const MARQUEE = [
  "Paie multi-devises",
  "Organigramme",
  "Congés & absences",
  "Facturation",
  "CRM",
  "Produits & stocks",
  "Projets",
  "Trésorerie",
  "Statistiques",
  "Contrats",
  "Recrutement",
  "Portail employé",
  "Vue groupe",
];

const SPACES = [
  {
    Icon: LayoutDashboard,
    kicker: "Direction & RH",
    title: "Back-office entreprise",
    text: "Un espace métier unique pour la RH, la facturation, le CRM, les stocks et les projets.",
    points: ["Tableau de bord", "Paramètres entreprise", "Contexte siège / filiale"],
  },
  {
    Icon: UserRound,
    kicker: "Collaborateurs",
    title: "Portail employé",
    text: "Chaque salarié consulte son profil, ses congés et ses bulletins, sans accès au back-office.",
    points: ["Demandes de congé", "Bulletins de paie", "Profil personnel"],
  },
];

const COUNTERS = [
  { value: 2, label: "espaces dédiés : back-office et portail collaborateur" },
  { value: 8, label: "modules métier activables à la carte" },
  { value: 3, label: "types d’entreprise : autonome, siège et filiale" },
  { symbol: "€", label: "multi-devises : euro, FCFA, dollar et plus" },
];

const PILLARS = [
  { Icon: Building2, title: "Multi-entreprises", text: "Chaque société dispose de son périmètre, de ses données et de ses accès." },
  { Icon: Coins, title: "Multi-devises", text: "Paie et facturation en euro, en FCFA ou dans la devise de chaque entité." },
  { Icon: Lock, title: "Accès par rôle", text: "Direction, RH et collaborateurs ne voient que ce qui les concerne." },
  { Icon: Layers, title: "Modules à la carte", text: "Activez les métiers dont vous avez besoin, quand vous en avez besoin." },
];

const COMPANY_TYPES = [
  {
    Icon: Building2,
    title: "Entreprise autonome",
    text: "Un périmètre unique pour centraliser toute la gestion d’une société indépendante.",
  },
  {
    Icon: Landmark,
    title: "Siège / groupe",
    text: "Créez vos filiales, basculez de contexte et consolidez la vue RH du groupe.",
  },
  {
    Icon: GitBranch,
    title: "Filiale",
    text: "Chaque entité gère son quotidien et sa devise, rattachée à un siège qui supervise.",
  },
];

const STEPS = [
  { n: "01", title: "Enregistrement", text: "Vous présentez votre entreprise et son organisation." },
  { n: "02", title: "Validation", text: "L’équipe GIE vérifie le dossier et active vos modules." },
  { n: "03", title: "Démarrage", text: "Vous recevez votre accès administrateur et invitez vos équipes." },
];

const FAQ = [
  {
    q: "Quels modules sont disponibles ?",
    a: "Ressources humaines, CRM, facturation, produits & stocks, projets, gestion financière, statistiques et administrations. Vous activez uniquement ceux dont vous avez besoin.",
  },
  {
    q: "GIE gère-t-il plusieurs devises ?",
    a: "Oui. Chaque entité travaille dans sa devise (euro, FCFA, dollar ou autre), pour la paie comme pour la facturation.",
  },
  {
    q: "Puis-je gérer un groupe et ses filiales ?",
    a: "Oui. Un siège crée ses filiales, bascule de l’une à l’autre et dispose d’une vue RH consolidée de l’ensemble du groupe.",
  },
  {
    q: "Mes collaborateurs ont-ils leur propre accès ?",
    a: "Chaque salarié dispose d’un portail personnel pour ses congés, ses bulletins de paie et son profil, sans accès au back-office.",
  },
  {
    q: "Comment se passe l’ouverture d’un compte ?",
    a: "Vous enregistrez votre entreprise en quelques minutes. Notre équipe valide le dossier, active vos modules et vous transmet votre accès administrateur.",
  },
];

function SectionHead({ kicker, title, text, align = "center", tone }) {
  return (
    <header
      className={`lp-head lp-head--${align}${tone === "dark" ? " lp-head--dark" : ""}`}
      data-reveal
    >
      <p className="lp-kicker">{kicker}</p>
      <h2>{title}</h2>
      {text ? <p className="lp-head__text">{text}</p> : null}
    </header>
  );
}

function Counter({ value, symbol, label, start }) {
  const current = useCountUp(start && value ? value : 0, 1400);
  return (
    <div className="lp-counter">
      <strong>{symbol || Math.round(current)}</strong>
      <span>{label}</span>
    </div>
  );
}

function useReveal() {
  useEffect(() => {
    const nodes = document.querySelectorAll(".accueil-page [data-reveal]");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || !("IntersectionObserver" in window)) {
      nodes.forEach((node) => node.classList.add("is-visible"));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);
}

function useSeenOnce(ref) {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || seen) return undefined;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setSeen(true);
      },
      { threshold: 0.3 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, seen]);
  return seen;
}

const EMPTY_FORM = {
  name: "",
  company: "",
  email: "",
  role: "Direction",
  message: "",
};

export default function Accueil() {
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [announce, setAnnounce] = useState(true);
  const [persona, setPersona] = useState(0);
  const [form, setForm] = useState(EMPTY_FORM);
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [formError, setFormError] = useState("");
  const countersRef = useRef(null);
  const countersSeen = useSeenOnce(countersRef);
  const nameInputRef = useRef(null);
  const [hasPricing, setHasPricing] = useState(false);
  const handlePricingLoaded = useCallback((plans) => setHasPricing(plans.length > 0), []);
  const navLinks = hasPricing
    ? [...NAV_LINKS.slice(0, -2), { href: "#tarifs", label: "Tarifs" }, ...NAV_LINKS.slice(-2)]
    : NAV_LINKS;

  useReveal();

  useEffect(() => {
    const previousLang = document.documentElement.lang;
    document.title = "GIE — Gestion intégrée des entreprises";
    document.documentElement.lang = "fr";
    return () => {
      document.documentElement.lang = previousLang;
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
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

  const requestDemo = (modules) => {
    setSent(false);
    setForm((current) => {
      const rest = current.message.startsWith("Modules souhaités")
        ? current.message.split("\n").slice(1).join("\n")
        : current.message;
      return {
        ...current,
        message: [`Modules souhaités : ${modules.join(", ")}.`, rest].filter(Boolean).join("\n"),
      };
    });
    document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => nameInputRef.current?.focus({ preventScroll: true }), 700);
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

  const activePersona = PERSONAS[persona];

  return (
    <div className="accueil-page accueil-page--landing">
      <a className="accueil-skip" href="#contenu">
        Aller au contenu
      </a>

      {announce ? (
        <div className="lp-announce">
          <div className="accueil-shell lp-announce__inner">
            <p>
              <span className="lp-announce__badge">Nouveau</span>
              <span>Paie et facturation multi-devises : euro, FCFA, dollar…</span>
              <a href="#produit">
                Découvrir <ArrowRight size={14} />
              </a>
            </p>
            <button type="button" aria-label="Masquer l’annonce" onClick={() => setAnnounce(false)}>
              <X size={16} />
            </button>
          </div>
        </div>
      ) : null}

      <header className={`accueil-header${scrolled || menuOpen ? " is-scrolled" : ""}`}>
        <div className="accueil-shell accueil-header__inner">
          <Link to="/accueil" className="accueil-header__brand" onClick={closeMenu}>
            <BrandLogo />
          </Link>

          <nav
            id="accueil-menu"
            className={`accueil-nav ${menuOpen ? "is-open" : ""}`}
            aria-label="Navigation principale"
          >
            <div className="accueil-nav__links">
              {navLinks.map((link) => (
                <a key={link.href} href={link.href} onClick={closeMenu}>
                  {link.label}
                </a>
              ))}
            </div>
            <div className="accueil-nav__actions">
              <LanguageSwitcher />
              <Link to={LOGIN_ENTRY} className="accueil-btn accueil-btn--ghost" onClick={closeMenu}>
                {t("common.login")}
              </Link>
              <Link to={REGISTER} className="accueil-btn accueil-btn--primary" onClick={closeMenu}>
                {t("home.start")}
              </Link>
            </div>
          </nav>

          <button
            type="button"
            className={`accueil-burger${menuOpen ? " is-open" : ""}`}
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
        <section className="lp-hero">
          <div className="lp-hero__backdrop" aria-hidden="true" />
          <div className="accueil-shell lp-hero__grid">
            <div className="lp-hero__copy">
              <div className="lp-personas" role="tablist" aria-label="Choisissez votre profil">
                {PERSONAS.map((item, index) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={index === persona}
                    className={`lp-personas__tab${index === persona ? " is-active" : ""}`}
                    onClick={() => setPersona(index)}
                  >
                    <item.Icon size={16} strokeWidth={2} />
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="lp-hero__text" key={activePersona.id}>
                <h1>{activePersona.title}</h1>
                <p className="lp-lead">{activePersona.lead}</p>
              </div>

              <div className="lp-hero__actions">
                <Link to={REGISTER} className="accueil-btn accueil-btn--primary accueil-btn--lg">
                  Démarrer maintenant
                  <ArrowRight size={18} />
                </Link>
                <a href="#produit" className="accueil-btn accueil-btn--outline accueil-btn--lg">
                  Voir la plateforme
                </a>
              </div>
              <ul className="lp-hero__facts">
                {["Multi-entreprises", "Multi-devises (€, FCFA…)", "8 modules disponibles"].map((fact) => (
                  <li key={fact}>
                    <Check size={16} strokeWidth={2.5} />
                    {fact}
                  </li>
                ))}
              </ul>
            </div>

            <div className="lp-hero__visual">
              <AppWindow path={activePersona.path} screenKey={activePersona.id}>
                <activePersona.Screen />
              </AppWindow>
            </div>
          </div>
        </section>

        <div className="lp-marquee" aria-label="Fonctionnalités">
          <div className="lp-marquee__track">
            {[0, 1].map((copy) => (
              <ul key={copy} aria-hidden={copy === 1 ? "true" : undefined}>
                {MARQUEE.map((item) => (
                  <li key={item}>
                    <span className="lp-marquee__dot" />
                    {item}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        <section id="produit" className="lp-section">
          <div className="accueil-shell">
            <SectionHead
              kicker="Produit"
              title="Découvrez la plateforme en action"
              text="Un seul outil pour la RH, la paie, la facturation et le pilotage. Cliquez sur une fonctionnalité pour la voir à l’écran."
            />
            <div data-reveal>
              <ProductTour />
            </div>
          </div>
        </section>

        <section id="espaces" className="lp-section lp-section--soft">
          <div className="accueil-shell">
            <SectionHead
              kicker="Espaces"
              title="Deux espaces, une seule plateforme"
              text="Chaque profil accède directement à l’espace qui lui est destiné : la direction et les équipes RH d’un côté, les collaborateurs de l’autre."
            />
            <div className="lp-grid lp-grid--2">
              {SPACES.map((space) => (
                <article key={space.title} className="lp-card" data-reveal>
                  <span className="lp-icon">
                    <space.Icon size={22} strokeWidth={1.8} />
                  </span>
                  <p className="lp-card__kicker">{space.kicker}</p>
                  <h3>{space.title}</h3>
                  <p>{space.text}</p>
                  <ul className="lp-checks">
                    {space.points.map((point) => (
                      <li key={point}>
                        <Check size={15} strokeWidth={2.5} />
                        {point}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-section--dark" aria-label="Pourquoi GIE">
          <div className="accueil-shell">
            <SectionHead
              tone="dark"
              kicker="Pourquoi GIE"
              title="Une plateforme pensée pour les entreprises qui grandissent"
            />
            <div className="lp-counters" ref={countersRef}>
              {COUNTERS.map((counter) => (
                <Counter key={counter.label} {...counter} start={countersSeen} />
              ))}
            </div>
            <div className="lp-pillars">
              {PILLARS.map((pillar) => (
                <div key={pillar.title} className="lp-pillar" data-reveal>
                  <span className="lp-icon">
                    <pillar.Icon size={20} strokeWidth={1.8} />
                  </span>
                  <div>
                    <h3>{pillar.title}</h3>
                    <p>{pillar.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="lp-dark-cta" data-reveal>
              <Link to={REGISTER} className="accueil-btn accueil-btn--light accueil-btn--lg">
                Démarrer maintenant
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </section>

        <section id="modules" className="lp-section">
          <div className="accueil-shell">
            <SectionHead
              kicker="Modules"
              title="Composez votre GIE en quelques clics"
            />
            <div data-reveal>
              <ModulePicker onRequestDemo={requestDemo} />
            </div>
          </div>
        </section>

        <section id="groupes" className="lp-section lp-section--soft">
          <div className="accueil-shell">
            <SectionHead
              kicker="Groupes"
              title="Pensé pour les structures simples comme pour les groupes"
              text="GIE distingue trois types d’entreprise. Un siège peut créer ses filiales, changer de contexte et superviser l’ensemble."
            />
            <div className="lp-grid lp-grid--3">
              {COMPANY_TYPES.map((type) => (
                <article key={type.title} className="lp-card lp-card--plain" data-reveal>
                  <span className="lp-icon">
                    <type.Icon size={22} strokeWidth={1.8} />
                  </span>
                  <h3>{type.title}</h3>
                  <p>{type.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section">
          <div className="accueil-shell">
            <SectionHead kicker="Mise en route" title="Opérationnel en trois étapes" />
            <ol className="lp-steps">
              {STEPS.map((step) => (
                <li key={step.n} data-reveal>
                  <span className="lp-steps__n">{step.n}</span>
                  <h3>{step.title}</h3>
                  <p>{step.text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="tarifs" className="lp-section" hidden={!hasPricing}>
          <div className="accueil-shell">
            <header className="lp-head lp-head--center is-visible">
              <p className="lp-kicker">Tarifs</p>
              <h2>Une offre adaptée à chaque entreprise</h2>
              <p className="lp-head__text">
                Des tarifs clairs, et la possibilité de changer d’offre à mesure que vous grandissez.
              </p>
            </header>
            <PricingSection onLoaded={handlePricingLoaded} />
          </div>
        </section>

        <section id="faq" className="lp-section lp-section--soft">
          <div className="accueil-shell lp-faq">
            <SectionHead
              align="left"
              kicker="FAQ"
              title="Les questions qu’on nous pose le plus"
              text="Vous ne trouvez pas votre réponse ? Écrivez-nous, nous vous répondons rapidement."
            />
            <div className="lp-faq__list" data-reveal>
              {FAQ.map((item, index) => (
                <details key={item.q} className="lp-faq__item" open={index === 0}>
                  <summary>
                    {item.q}
                    <Plus size={18} strokeWidth={2.2} aria-hidden="true" />
                  </summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section id="contact" className="lp-section">
          <div className="accueil-shell">
            <div className="lp-contact" data-reveal>
              <div className="lp-contact__intro">
                <p className="lp-kicker">Démonstration</p>
                <h2>Découvrez GIE sur votre propre périmètre</h2>
                <p>
                  Décrivez votre organisation : nous vous présentons le back-office,
                  le portail collaborateur et, le cas échéant, la vue groupe.
                </p>
                <ul className="lp-checks lp-checks--light">
                  <li>
                    <Check size={15} strokeWidth={2.5} />
                    Présentation adaptée à votre activité
                  </li>
                  <li>
                    <Check size={15} strokeWidth={2.5} />
                    Accompagnement à l’activation des modules
                  </li>
                </ul>
                <a href="mailto:contact@gie-platform.com" className="lp-contact__mail">
                  <Mail size={16} />
                  contact@gie-platform.com
                </a>
              </div>

              {sent ? (
                <div className="accueil-form accueil-form--done" role="status">
                  <span className="lp-icon">
                    <CircleCheck size={22} strokeWidth={1.8} />
                  </span>
                  <h3>Demande envoyée</h3>
                  <p>
                    Merci. Votre demande a bien été transmise à l’équipe GIE. Nous vous
                    recontactons pour planifier une démonstration.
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
                      ref={nameInputRef}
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
                    Email professionnel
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
                    className="accueil-btn accueil-btn--primary accueil-btn--lg accueil-form__full"
                    disabled={sending}
                  >
                    {sending ? "Envoi…" : "Envoyer la demande"}
                  </button>
                  <p className="accueil-form__note accueil-form__full">
                    Vous souhaitez ouvrir un compte directement ?{" "}
                    <Link to={REGISTER}>Enregistrez votre entreprise</Link>.
                  </p>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="accueil-footer">
        <div className="accueil-shell">
          <div className="accueil-footer__cta">
            <p>Équipez votre entreprise d’une plateforme de gestion complète, dès aujourd’hui.</p>
            <Link to={REGISTER} className="accueil-btn accueil-btn--light accueil-btn--lg">
              Démarrer maintenant
              <ArrowRight size={18} />
            </Link>
          </div>
          <div className="accueil-footer__top">
            <div className="accueil-footer__brand">
              <BrandLogo />
              <p>La plateforme de gestion intégrée pour les entreprises et les groupes.</p>
            </div>
            <nav aria-label="Produit">
              <p>Produit</p>
              <a href="#produit">Plateforme</a>
              <a href="#modules">Modules</a>
              <a href="#espaces">Espaces</a>
              <a href="#groupes">Groupes</a>
            </nav>
            <nav aria-label="Ressources">
              <p>Ressources</p>
              <a href="#faq">FAQ</a>
              <a href="#contact">Demander une démo</a>
              <a href="mailto:contact@gie-platform.com">Contact</a>
            </nav>
            <nav aria-label="Accès">
              <p>Accès</p>
              <Link to={REGISTER}>S'enregistrer</Link>
              <Link to={LOGIN_ENTRY}>Se connecter</Link>
            </nav>
          </div>
          <div className="accueil-footer__bottom">
            <p>© {new Date().getFullYear()} GIE — Gestion intégrée des entreprises.</p>
            <p>Plateforme multi-entreprises · multi-devises · siège et filiales.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
