import React, { useEffect, useRef, useState } from "react";
import {
  Banknote,
  BriefcaseBusiness,
  CalendarCheck,
  ChartColumn,
  Receipt,
  Users,
} from "lucide-react";
import AppWindow from "./AppWindow";
import {
  CrmScreen,
  EmployeesScreen,
  InvoicesScreen,
  LeaveScreen,
  PayrollScreen,
  StatsScreen,
} from "./tourScreens";

const TABS = [
  {
    id: "employes",
    path: "rh/employes",
    Icon: Users,
    title: "Employés & organigramme",
    text: "Fiches, contrats et départements, avec création automatique du compte collaborateur.",
    Screen: EmployeesScreen,
  },
  {
    id: "conges",
    path: "rh/conges",
    Icon: CalendarCheck,
    title: "Congés & absences",
    text: "Demandes en ligne, soldes toujours à jour et validation en un clic.",
    Screen: LeaveScreen,
  },
  {
    id: "paie",
    path: "rh/paie",
    Icon: Banknote,
    title: "Paie multi-devises",
    text: "Bulletins générés automatiquement en euro, en FCFA ou dans la devise de chaque entité.",
    Screen: PayrollScreen,
  },
  {
    id: "factures",
    path: "factures",
    Icon: Receipt,
    title: "Facturation",
    text: "Factures et avoirs, suivi des paiements et des retards en temps réel.",
    Screen: InvoicesScreen,
  },
  {
    id: "crm",
    path: "crm",
    Icon: BriefcaseBusiness,
    title: "CRM",
    text: "Clients et opportunités suivis de la prospection jusqu’à la signature.",
    Screen: CrmScreen,
  },
  {
    id: "stats",
    path: "statistiques",
    Icon: ChartColumn,
    title: "Statistiques",
    text: "Indicateurs consolidés et tableaux de bord pour piloter la performance.",
    Screen: StatsScreen,
  },
];

const DURATION = 7000;

function prefersReducedMotion() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

export default function ProductTour() {
  const [active, setActive] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const rootRef = useRef(null);
  const tabsRef = useRef(null);
  const barRef = useRef(null);
  const progressRef = useRef(0);
  const tabRefs = useRef([]);

  useEffect(() => {
    const node = rootRef.current;
    if (!node || !("IntersectionObserver" in window)) return undefined;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.35,
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const list = tabsRef.current;
    const tab = tabRefs.current[active];
    if (!list || !tab || list.scrollWidth <= list.clientWidth) return;
    const offset = tab.getBoundingClientRect().left - list.getBoundingClientRect().left;
    list.scrollTo({ left: list.scrollLeft + offset - 20, behavior: "smooth" });
  }, [active]);

  const running = inView && !hovered && !prefersReducedMotion();

  useEffect(() => {
    if (!running) return undefined;
    let frame = 0;
    let last = performance.now();
    const tick = (now) => {
      progressRef.current += (now - last) / DURATION;
      last = now;
      if (progressRef.current >= 1) {
        progressRef.current = 0;
        setActive((current) => (current + 1) % TABS.length);
      }
      if (barRef.current) barRef.current.style.transform = `scaleX(${progressRef.current})`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);

  const select = (index) => {
    progressRef.current = 0;
    if (barRef.current) barRef.current.style.transform = "scaleX(0)";
    setActive(index);
  };

  const onKeyDown = (event) => {
    const offsets = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(event.key in offsets)) return;
    event.preventDefault();
    const next = (active + offsets[event.key] + TABS.length) % TABS.length;
    select(next);
    tabRefs.current[next]?.focus();
  };

  const current = TABS[active];

  return (
    <div
      ref={rootRef}
      className="lp-tour"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div
        ref={tabsRef}
        className="lp-tour__tabs"
        role="tablist"
        aria-orientation="vertical"
        onKeyDown={onKeyDown}
      >
        {TABS.map((tab, index) => {
          const isActive = index === active;
          return (
            <button
              key={tab.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              type="button"
              role="tab"
              id={`tour-tab-${tab.id}`}
              aria-selected={isActive}
              aria-controls="tour-panel"
              tabIndex={isActive ? 0 : -1}
              className={`lp-tour__tab${isActive ? " is-active" : ""}`}
              onClick={() => select(index)}
            >
              <span className="lp-tour__icon">
                <tab.Icon size={18} strokeWidth={1.9} />
              </span>
              <span className="lp-tour__copy">
                <b>{tab.title}</b>
                <span>{tab.text}</span>
              </span>
              {isActive ? (
                <span className="lp-tour__progress" aria-hidden="true">
                  <i ref={barRef} />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div
        id="tour-panel"
        role="tabpanel"
        aria-labelledby={`tour-tab-${current.id}`}
        className="lp-tour__panel"
      >
        <AppWindow path={current.path} screenKey={current.id}>
          <current.Screen />
        </AppWindow>
      </div>
    </div>
  );
}
