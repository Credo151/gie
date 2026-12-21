import React from "react";

const BARS = [42, 55, 48, 62, 58, 70, 66, 74, 69, 82, 78, 90];

function UiHead({ title, meta, action }) {
  return (
    <div className="lp-ui-head">
      <div>
        <small>{meta}</small>
        <strong>{title}</strong>
      </div>
      {action ? <span className="lp-ui-btn">{action}</span> : null}
    </div>
  );
}

function Status({ tone = "ok", children }) {
  return <em className={`lp-ui-status lp-ui-status--${tone}`}>{children}</em>;
}

function Person({ initials, name, detail }) {
  return (
    <div className="lp-ui-person">
      <span className="lp-ui-avatar">{initials}</span>
      <div>
        <b>{name}</b>
        {detail ? <span>{detail}</span> : null}
      </div>
    </div>
  );
}

const EMPLOYEES = [
  { initials: "AD", name: "Awa Diop", poste: "Chargée RH", dept: "RH", contrat: "CDI" },
  { initials: "JK", name: "Jean Koffi", poste: "Comptable", dept: "Finance", contrat: "CDI" },
  { initials: "MT", name: "Mariam Traoré", poste: "Assistante ops", dept: "Opérations", contrat: "Stage", tone: "wait" },
  { initials: "LM", name: "Lucas Martin", poste: "Commercial", dept: "Ventes", contrat: "CDD" },
  { initials: "FN", name: "Fatou Ndiaye", poste: "Directrice", dept: "Direction", contrat: "CDI" },
];

export function EmployeesScreen() {
  return (
    <>
      <UiHead title="Employés" meta="148 collaborateurs · 6 départements" action="+ Nouvel employé" />
      <div className="lp-ui-card lp-ui-table">
        <div className="lp-ui-table__row lp-ui-table__row--head">
          <span>Collaborateur</span>
          <span>Département</span>
          <span>Contrat</span>
          <span>Statut</span>
        </div>
        {EMPLOYEES.map((e) => (
          <div key={e.name} className="lp-ui-table__row">
            <Person initials={e.initials} name={e.name} detail={e.poste} />
            <span>{e.dept}</span>
            <span className="lp-ui-chip">{e.contrat}</span>
            <Status tone={e.tone}>{e.tone === "wait" ? "Essai" : "Actif"}</Status>
          </div>
        ))}
      </div>
    </>
  );
}

const PLANNING = [
  { name: "Awa D.", from: 1, to: 5 },
  { name: "Jean K.", from: 3, to: 4, tone: "wait" },
  { name: "Lucas M.", from: 6, to: 10 },
  { name: "Fatou N.", from: 8, to: 9 },
];

export function LeaveScreen() {
  return (
    <>
      <UiHead title="Congés & absences" meta="Décembre 2026" action="Exporter" />
      <div className="lp-ui-card lp-ui-planning">
        <div className="lp-ui-planning__days">
          <span />
          {Array.from({ length: 10 }, (_, i) => (
            <span key={i}>{i + 14}</span>
          ))}
        </div>
        {PLANNING.map((p) => (
          <div key={p.name} className="lp-ui-planning__row">
            <span>{p.name}</span>
            <div className="lp-ui-planning__track">
              <i
                className={p.tone === "wait" ? "is-wait" : ""}
                style={{ gridColumn: `${p.from} / ${p.to + 1}` }}
              />
            </div>
          </div>
        ))}
      </div>
      <div className="lp-ui-card lp-ui-request">
        <Person initials="JK" name="Jean Koffi" detail="Congé payé · 17 → 18 déc. · 2 jours" />
        <div className="lp-ui-request__actions">
          <span className="lp-ui-btn lp-ui-btn--ghost">Refuser</span>
          <span className="lp-ui-btn">Valider</span>
        </div>
      </div>
    </>
  );
}

const ENTITIES = [
  { name: "GIE France SAS", currency: "€", count: 96, total: "312 400 €", status: "Généré" },
  { name: "GIE Sénégal", currency: "FCFA", count: 38, total: "41,2 M FCFA", status: "Généré" },
  { name: "GIE US Inc.", currency: "$", count: 14, total: "86 900 $", status: "En cours", tone: "wait" },
];

export function PayrollScreen() {
  return (
    <>
      <UiHead title="Paie du mois" meta="Novembre 2026 · vue groupe" action="Générer les bulletins" />
      <div className="lp-ui-kpis">
        <div className="lp-ui-card lp-ui-kpi lp-ui-kpi--accent">
          <small>Bulletins générés</small>
          <strong>134 / 148</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Masse salariale (siège)</small>
          <strong>312 400 €</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Devises</small>
          <strong>€ · FCFA · $</strong>
        </div>
      </div>
      <div className="lp-ui-card lp-ui-list">
        {ENTITIES.map((e) => (
          <div key={e.name} className="lp-ui-list__row">
            <span className="lp-ui-currency">{e.currency}</span>
            <div className="lp-ui-list__main">
              <b>{e.name}</b>
              <span>{e.count} bulletins · {e.total}</span>
            </div>
            <Status tone={e.tone}>{e.status}</Status>
          </div>
        ))}
      </div>
    </>
  );
}

const INVOICES = [
  { ref: "F-2026-142", client: "Société Atlas", amount: "12 400 €", status: "Payée" },
  { ref: "F-2026-141", client: "Kora Conseil", amount: "8 900 €", status: "En attente", tone: "wait" },
  { ref: "F-2026-140", client: "Novatek", amount: "18 600 €", status: "En retard", tone: "late" },
  { ref: "F-2026-139", client: "Delta Logistique", amount: "8 350 €", status: "Payée" },
];

export function InvoicesScreen() {
  return (
    <>
      <UiHead title="Factures" meta="À encaisser : 27 500 €" action="+ Nouvelle facture" />
      <div className="lp-ui-card lp-ui-table lp-ui-table--invoices">
        <div className="lp-ui-table__row lp-ui-table__row--head">
          <span>Numéro</span>
          <span>Client</span>
          <span>Montant</span>
          <span>Statut</span>
        </div>
        {INVOICES.map((i) => (
          <div key={i.ref} className="lp-ui-table__row">
            <b>{i.ref}</b>
            <span>{i.client}</span>
            <b>{i.amount}</b>
            <Status tone={i.tone}>{i.status}</Status>
          </div>
        ))}
      </div>
    </>
  );
}

const PIPELINE = [
  {
    title: "Prospects",
    deals: [
      { name: "Groupe Saba", amount: "24 000 €" },
      { name: "Imani Retail", amount: "9 500 €" },
    ],
  },
  {
    title: "Négociation",
    deals: [
      { name: "Novatek", amount: "38 000 €" },
      { name: "Kora Conseil", amount: "12 800 €" },
    ],
  },
  { title: "Gagné", deals: [{ name: "Société Atlas", amount: "52 000 €", won: true }] },
];

export function CrmScreen() {
  return (
    <>
      <UiHead title="Opportunités" meta="Pipeline commercial · 136 300 €" action="+ Opportunité" />
      <div className="lp-ui-kanban">
        {PIPELINE.map((col) => (
          <div key={col.title} className="lp-ui-kanban__col">
            <small>
              {col.title} <b>{col.deals.length}</b>
            </small>
            {col.deals.map((d) => (
              <div key={d.name} className={`lp-ui-card lp-ui-deal${d.won ? " is-won" : ""}`}>
                <b>{d.name}</b>
                <span>{d.amount}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}

export function StatsScreen() {
  return (
    <>
      <UiHead title="Statistiques" meta="Exercice 2026 · consolidé" action="12 mois" />
      <div className="lp-ui-kpis">
        <div className="lp-ui-card lp-ui-kpi lp-ui-kpi--accent">
          <small>Chiffre d’affaires</small>
          <strong>1,84 M €</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Effectif</small>
          <strong>148</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Taux d’absentéisme</small>
          <strong>2,1 %</strong>
        </div>
      </div>
      <div className="lp-ui-card lp-ui-chart">
        <small>Chiffre d’affaires mensuel</small>
        <div className="lp-ui-bars">
          {BARS.map((h, i) => (
            <i key={i} style={{ height: `${h}%` }} />
          ))}
        </div>
      </div>
    </>
  );
}

export function DashboardScreen() {
  return (
    <>
      <UiHead title="Tableau de bord" meta="Ressources humaines" action="Novembre 2026" />
      <div className="lp-ui-kpis">
        <div className="lp-ui-card lp-ui-kpi lp-ui-kpi--accent">
          <small>Effectif</small>
          <strong>148</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Masse salariale</small>
          <strong>412 600 €</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Congés à valider</small>
          <strong>6</strong>
        </div>
      </div>
      <div className="lp-ui-split">
        <div className="lp-ui-card lp-ui-chart">
          <small>Masse salariale · 12 mois</small>
          <div className="lp-ui-bars">
            {BARS.map((h, i) => (
              <i key={i} style={{ height: `${h}%` }} />
            ))}
          </div>
        </div>
        <div className="lp-ui-card lp-ui-list">
          <small>Demandes récentes</small>
          <div className="lp-ui-list__row">
            <Person initials="AD" name="Awa Diop" detail="Congé · 5 jours" />
            <Status tone="wait">En attente</Status>
          </div>
          <div className="lp-ui-list__row">
            <Person initials="JK" name="Jean Koffi" detail="Congé · 2 jours" />
            <Status>Validé</Status>
          </div>
          <div className="lp-ui-list__row">
            <Person initials="MT" name="Mariam Traoré" detail="Télétravail" />
            <Status>Validé</Status>
          </div>
        </div>
      </div>
    </>
  );
}

const GROUP = [
  { name: "GIE Holding", role: "Siège", currency: "€", staff: 42, width: 28 },
  { name: "GIE France SAS", role: "Filiale", currency: "€", staff: 96, width: 64 },
  { name: "GIE Sénégal", role: "Filiale", currency: "FCFA", staff: 38, width: 26 },
  { name: "GIE US Inc.", role: "Filiale", currency: "$", staff: 14, width: 10 },
];

export function GroupScreen() {
  return (
    <>
      <UiHead title="Vue groupe" meta="Contexte : GIE Holding" action="Changer d’entité" />
      <div className="lp-ui-kpis lp-ui-kpis--2">
        <div className="lp-ui-card lp-ui-kpi lp-ui-kpi--accent">
          <small>Effectif consolidé</small>
          <strong>190</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Entités</small>
          <strong>1 siège · 3 filiales</strong>
        </div>
      </div>
      <div className="lp-ui-card lp-ui-list">
        {GROUP.map((g) => (
          <div key={g.name} className="lp-ui-list__row">
            <span className="lp-ui-currency">{g.currency}</span>
            <div className="lp-ui-list__main">
              <b>{g.name}</b>
              <span className="lp-ui-meter">
                <i style={{ width: `${g.width}%` }} />
              </span>
            </div>
            <span className="lp-ui-chip">{g.role} · {g.staff}</span>
          </div>
        ))}
      </div>
    </>
  );
}

export function EmployeePortalScreen() {
  return (
    <>
      <UiHead title="Bonjour Awa" meta="Mon espace collaborateur" />
      <div className="lp-ui-kpis lp-ui-kpis--2">
        <div className="lp-ui-card lp-ui-kpi lp-ui-kpi--accent">
          <small>Solde de congés</small>
          <strong>18,5 jours</strong>
        </div>
        <div className="lp-ui-card lp-ui-kpi">
          <small>Prochain congé</small>
          <strong>23 déc.</strong>
        </div>
      </div>
      <div className="lp-ui-card lp-ui-list">
        <small>Mes bulletins de paie</small>
        {["Novembre 2026", "Octobre 2026", "Septembre 2026"].map((month) => (
          <div key={month} className="lp-ui-list__row">
            <span className="lp-ui-currency">€</span>
            <div className="lp-ui-list__main">
              <b>{month}</b>
              <span>Net à payer · 2 890 €</span>
            </div>
            <span className="lp-ui-btn lp-ui-btn--ghost">Télécharger</span>
          </div>
        ))}
      </div>
      <div className="lp-ui-cta">Demander un congé</div>
    </>
  );
}
