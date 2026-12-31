const DEFAULT_COMPANY_ID = 1;

function hasColumn(db, table, column) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  return cols.some((c) => c.name === column);
}

export function runMigrations(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS company_modules (
      company_id INTEGER NOT NULL,
      module_key TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      PRIMARY KEY (company_id, module_key),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      platform_name TEXT NOT NULL DEFAULT 'GIE Platform',
      support_email TEXT DEFAULT 'support@gie-platform.com',
      default_modules TEXT NOT NULL DEFAULT '["rh"]',
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const settingsRow = db
    .prepare("SELECT id FROM platform_settings WHERE id = 1")
    .get();
  if (!settingsRow) {
    db.exec(`
      INSERT INTO platform_settings (id, platform_name, support_email, default_modules)
      VALUES (1, 'GIE Platform', 'support@gie-platform.com', '["rh","crm","factures","produits","projets"]')
    `);
  }

  if (!hasColumn(db, "platform_settings", "kppay_json")) {
    db.exec("ALTER TABLE platform_settings ADD COLUMN kppay_json TEXT");
  }

  if (!hasColumn(db, "platform_settings", "settings_json")) {
    db.exec("ALTER TABLE platform_settings ADD COLUMN settings_json TEXT");
  }

  // Origine d'un module activé : 'quitus' quand il a été ajouté via une demande approuvée sur Quitus.
  if (!hasColumn(db, "company_modules", "source")) {
    db.exec("ALTER TABLE company_modules ADD COLUMN source TEXT");
  }
  if (!hasColumn(db, "company_modules", "granted_at")) {
    db.exec("ALTER TABLE company_modules ADD COLUMN granted_at TEXT");
  }

  // Demandes de modules complémentaires faites par une entreprise GIE seule (sans Quitus).
  db.exec(`
    CREATE TABLE IF NOT EXISTS company_module_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      requested_by TEXT,
      requested_by_name TEXT,
      modules TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'pending',
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
    CREATE INDEX IF NOT EXISTS company_module_requests_company_idx
      ON company_module_requests (company_id, status);
  `);

  if (!hasColumn(db, "users", "company_id")) {
    db.exec("ALTER TABLE users ADD COLUMN company_id INTEGER");
  }
  if (!hasColumn(db, "employes", "company_id")) {
    db.exec("ALTER TABLE employes ADD COLUMN company_id INTEGER");
  }
  if (!hasColumn(db, "employes", "deleted_at")) {
    db.exec("ALTER TABLE employes ADD COLUMN deleted_at TEXT");
  }
  if (!hasColumn(db, "conges", "company_id")) {
    db.exec("ALTER TABLE conges ADD COLUMN company_id INTEGER");
  }
  if (!hasColumn(db, "company_settings", "company_id")) {
    db.exec(
      "ALTER TABLE company_settings ADD COLUMN company_id INTEGER DEFAULT 1",
    );
  }

  if (!hasColumn(db, "companies", "company_type")) {
    db.exec(
      "ALTER TABLE companies ADD COLUMN company_type TEXT NOT NULL DEFAULT 'standalone'",
    );
  }
  if (!hasColumn(db, "companies", "parent_id")) {
    db.exec("ALTER TABLE companies ADD COLUMN parent_id INTEGER");
  }
  if (!hasColumn(db, "companies", "country")) {
    db.exec("ALTER TABLE companies ADD COLUMN country TEXT");
  }
  if (!hasColumn(db, "companies", "deleted_at")) {
    db.exec("ALTER TABLE companies ADD COLUMN deleted_at TEXT");
  }
  if (!hasColumn(db, "companies", "with_quitus")) {
    db.exec(
      "ALTER TABLE companies ADD COLUMN with_quitus INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!hasColumn(db, "companies", "quitus_societe_id")) {
    db.exec("ALTER TABLE companies ADD COLUMN quitus_societe_id TEXT");
  }
  if (!hasColumn(db, "companies", "quitus_link_json")) {
    db.exec("ALTER TABLE companies ADD COLUMN quitus_link_json TEXT");
  }
  if (!hasColumn(db, "companies", "quitus_archived_at")) {
    db.exec("ALTER TABLE companies ADD COLUMN quitus_archived_at TEXT");
  }
  if (!hasColumn(db, "companies", "quitus_demande_json")) {
    db.exec("ALTER TABLE companies ADD COLUMN quitus_demande_json TEXT");
  }
  if (!hasColumn(db, "users", "status")) {
    db.exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
  }
  if (!hasColumn(db, "users", "must_change_password")) {
    db.exec(
      "ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!hasColumn(db, "users", "token_version")) {
    db.exec("ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "users", "password_changed_at")) {
    db.exec("ALTER TABLE users ADD COLUMN password_changed_at TEXT");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS company_roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      permissions_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE (company_id, name),
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
    );
  `);
  if (!hasColumn(db, "users", "company_role_id")) {
    db.exec("ALTER TABLE users ADD COLUMN company_role_id INTEGER");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS company_custom_permissions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      description TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      UNIQUE (company_id, label),
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS company_permission_catalog (
      company_id INTEGER PRIMARY KEY,
      catalog_json TEXT NOT NULL DEFAULT '{}',
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS platform_user_permissions (
      user_id INTEGER NOT NULL,
      module_key TEXT NOT NULL,
      access_level TEXT NOT NULL CHECK (access_level IN ('read', 'write')),
      PRIMARY KEY (user_id, module_key),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
  `);

  migrateCompanySettingsMultiTenant(db);
  ensureBulletinsPaieTable(db);
  ensurePaieSettingsColumns(db);
  ensureCompanyContactColumns(db);
  ensureDocumentsTables(db);
  ensureDepartementsTable(db);
  ensureOffresEmploiTable(db);
  ensurePresencesTable(db);
  ensureEvaluationsTable(db);
  ensureFacturesTables(db);
  ensureCommercialCycleTables(db);
  ensureCodesPromoTable(db);
  ensureClientsTables(db);
  ensureFournisseursTable(db);
  ensureProjectsTables(db);
  ensureProjectMessagesTables(db);
  ensureProduitsTable(db);
  ensureContratsTable(db);
  ensureAgendaTable(db);
  ensureImpotsTables(db);
  ensureCompanyApplicationsTable(db);
  ensureCompanyRegistrationColumns(db);
  ensureActivityLogsTable(db);
  ensureNotificationsTable(db);
  ensurePasswordResetsTable(db);
  ensureLeaveTypesTable(db);
  ensureHeadcountBilling(db);
  ensureEmployeeCountRequestColumns(db);
  ensureEmployeeAssignmentsTable(db);
  ensureEmployeeAdminGrantColumns(db);
  ensurePricingPlansTable(db);
  ensureFactureSnapshotColumns(db);

  ensureDefaultCompany(db);
  backfillCompanyIds(db);
  ensureCompanyModuleCatalog(db);
}

/**
 * Migration 035 : entrepôt et coordonnées du client figés sur la facture, produit du
 * catalogue sur chaque ligne, configuration des paiements de l'entreprise en base.
 */
function ensureFactureSnapshotColumns(db) {
  for (const col of ["entrepot_id", "entrepot_nom", "client_snapshot_json"]) {
    if (!hasColumn(db, "factures", col)) {
      db.exec(`ALTER TABLE factures ADD COLUMN ${col} TEXT`);
    }
  }
  if (!hasColumn(db, "facture_lignes", "produit_id")) {
    db.exec("ALTER TABLE facture_lignes ADD COLUMN produit_id INTEGER");
  }
  db.exec(
    "CREATE INDEX IF NOT EXISTS idx_facture_lignes_produit ON facture_lignes (company_id, produit_id) WHERE produit_id IS NOT NULL",
  );
  if (!hasColumn(db, "company_settings", "paiement_json")) {
    db.exec("ALTER TABLE company_settings ADD COLUMN paiement_json TEXT");
  }
}

/**
 * Quota d'employés (porté par le siège ou l'entreprise autonome, NULL = illimité)
 * et pic mensuel d'employés facturables par groupe.
 */
function ensureHeadcountBilling(db) {
  if (!hasColumn(db, "companies", "employee_quota")) {
    db.exec("ALTER TABLE companies ADD COLUMN employee_quota INTEGER");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS employee_headcount_peaks (
      root_company_id INTEGER NOT NULL,
      period TEXT NOT NULL,
      peak_count INTEGER NOT NULL DEFAULT 0,
      last_count INTEGER NOT NULL DEFAULT 0,
      peak_at TEXT,
      updated_at TEXT DEFAULT (datetime('now')),
      PRIMARY KEY (root_company_id, period),
      FOREIGN KEY (root_company_id) REFERENCES companies(id)
    );
    -- Alertes de quota déjà envoyées (une par niveau et par mois) et demandes d'offre (une par jour).
    -- period : AAAA-MM pour les alertes, AAAA-MM-JJ pour level = 'upgrade_request'.
    CREATE TABLE IF NOT EXISTS employee_quota_alerts (
      root_company_id INTEGER NOT NULL,
      period TEXT NOT NULL,
      level TEXT NOT NULL,
      sent_at TEXT,
      PRIMARY KEY (root_company_id, period, level),
      FOREIGN KEY (root_company_id) REFERENCES companies(id)
    );
  `);
}

/**
 * Effectif déclaré (tranche) : l'entreprise ne le modifie plus elle-même, elle demande
 * un changement que l'équipe GIE accepte ou refuse.
 */
function ensureEmployeeCountRequestColumns(db) {
  const columns = [
    "employee_count_request",
    "employee_count_request_message",
    "employee_count_requested_at",
    "employee_count_requested_by",
  ];
  for (const name of columns) {
    if (!hasColumn(db, "company_settings", name)) {
      db.exec(`ALTER TABLE company_settings ADD COLUMN ${name} TEXT`);
    }
  }
}

/** Offres affichées sur la page publique des tarifs, gérées par le super-admin. */
function ensurePricingPlansTable(db) {
  const existed = Boolean(
    db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'pricing_plans'").get(),
  );
  db.exec(`
    CREATE TABLE IF NOT EXISTS pricing_plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      tagline TEXT,
      badge TEXT,
      highlighted INTEGER NOT NULL DEFAULT 0,
      price_monthly REAL,
      price_yearly REAL,
      currency TEXT NOT NULL DEFAULT 'XOF',
      price_label TEXT,
      price_caption TEXT,
      max_employees INTEGER,
      features_json TEXT NOT NULL DEFAULT '[]',
      cta_label TEXT,
      cta_url TEXT,
      status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
  if (!existed) {
    const insert = db.prepare(`
      INSERT INTO pricing_plans
        (name, tagline, badge, highlighted, price_monthly, price_yearly, currency,
         price_label, price_caption, max_employees, features_json, cta_label, status, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, 'XOF', ?, ?, ?, ?, ?, 'draft', ?)
    `);
    for (const plan of DEFAULT_PRICING_PLANS) {
      insert.run(
        plan.name,
        plan.tagline,
        plan.badge,
        plan.highlighted ? 1 : 0,
        plan.priceMonthly,
        plan.priceYearly,
        plan.priceLabel,
        plan.priceCaption,
        plan.maxEmployees,
        JSON.stringify(plan.features),
        plan.ctaLabel,
        plan.sortOrder,
      );
    }
  }
}

/** Modèles de départ, en brouillon : rien n'est visible publiquement avant publication. */
const DEFAULT_PRICING_PLANS = [
  {
    name: "Business",
    tagline: "Pour structurer la gestion d'une entreprise en croissance.",
    badge: null,
    highlighted: false,
    priceMonthly: 150000,
    priceYearly: 1500000,
    priceLabel: null,
    priceCaption: "HT, par entreprise",
    maxEmployees: 50,
    features: ["RH, congés et paie", "Portail collaborateur", "1 admin + 3 gestionnaires", "Support par e-mail"],
    ctaLabel: "Commencer",
    sortOrder: 1,
  },
  {
    name: "Scale",
    tagline: "Tous les modules pour les entreprises établies.",
    badge: "Recommandé",
    highlighted: true,
    priceMonthly: 350000,
    priceYearly: 3500000,
    priceLabel: null,
    priceCaption: "HT, par entreprise",
    maxEmployees: 300,
    features: ["Tous les modules", "Facturation et CRM", "Gestionnaires illimités", "Support prioritaire"],
    ctaLabel: "Choisir Scale",
    sortOrder: 2,
  },
  {
    name: "Enterprise",
    tagline: "Pour les groupes : siège, entreprises mères et filiales.",
    badge: null,
    highlighted: false,
    priceMonthly: null,
    priceYearly: null,
    priceLabel: "Sur devis",
    priceCaption: "Tarif adapté à votre groupe",
    maxEmployees: null,
    features: ["Multi-entités et multi-devises", "Quota consolidé au niveau du groupe", "Accompagnement dédié", "Engagement de service"],
    ctaLabel: "Nous contacter",
    sortOrder: 3,
  },
];

/** Types de congés par entreprise ; annual_days NULL = hors quota (non décompté). */
function ensureLeaveTypesTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS leave_types (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      label TEXT NOT NULL,
      annual_days REAL,
      carry_over_max REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_leave_types_company_label
      ON leave_types (company_id, lower(label));
  `);
  if (!hasColumn(db, "leave_types", "deductible_from_annual")) {
    db.exec(`
      ALTER TABLE leave_types ADD COLUMN deductible_from_annual INTEGER NOT NULL DEFAULT 0;
      UPDATE leave_types SET annual_days = NULL, carry_over_max = 0, deductible_from_annual = 1
        WHERE lower(trim(label)) = 'permission';
    `);
  }
}

function ensureNotificationsTable(db) {
  const existing = db
    .prepare("SELECT sql FROM sqlite_master WHERE name = 'notifications'")
    .get();
  if (existing && !String(existing.sql).includes("ON DELETE CASCADE")) {
    db.exec("DROP TABLE notifications");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      href TEXT,
      read_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS notifications_user_idx
      ON notifications(user_id, created_at);
  `);
}

function ensurePasswordResetsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS password_resets_user_idx
      ON password_resets(user_id, created_at);
  `);
}

const COMPANY_MODULE_CATALOG = [
  "rh",
  "crm",
  "factures",
  "produits",
  "projets",
  "finances",
  "statistiques",
  "administrations",
];

function ensureCompanyModuleCatalog(db) {
  const companies = db.prepare("SELECT id FROM companies").all();
  if (!companies.length) return;

  const insert = db.prepare(
    `INSERT OR IGNORE INTO company_modules (company_id, module_key, enabled)
     VALUES (?, ?, 0)`,
  );

  for (const company of companies) {
    for (const key of COMPANY_MODULE_CATALOG) {
      insert.run(company.id, key);
    }
  }
}

function ensureActivityLogsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      label TEXT NOT NULL,
      detail TEXT,
      actor_id INTEGER,
      actor_name TEXT,
      ip_address TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const existing = db.prepare("SELECT COUNT(*) AS n FROM activity_logs").get();
  if (existing?.n > 0) return;

  const insert = db.prepare(
    `INSERT INTO activity_logs (type, label, detail, actor_id, actor_name, ip_address, created_at)
     VALUES (?, ?, ?, NULL, '—', '—', ?)`,
  );

  const companies = db
    .prepare(`SELECT name, created_at AS createdAt FROM companies`)
    .all();
  for (const company of companies) {
    insert.run(
      "company_created",
      "Entreprise créée",
      company.name,
      company.createdAt,
    );
  }

  const users = db
    .prepare(
      `SELECT u.full_name AS fullName, u.role, u.created_at AS createdAt, c.name AS companyName
       FROM users u
       LEFT JOIN companies c ON c.id = u.company_id
       WHERE u.role != 'super_admin'`,
    )
    .all();
  for (const user of users) {
    insert.run(
      "account_created",
      "Compte créé",
      `${user.fullName} (${user.role})${user.companyName ? ` — ${user.companyName}` : ""}`,
      user.createdAt,
    );
  }
}

function ensureCompanyApplicationsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS company_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL DEFAULT 'registration',
      company_name TEXT NOT NULL,
      company_type TEXT NOT NULL DEFAULT 'standalone',
      country TEXT,
      city TEXT,
      address TEXT,
      company_phone TEXT,
      website TEXT,
      employee_count TEXT,
      tax_id TEXT,
      requested_modules TEXT NOT NULL DEFAULT '["rh"]',
      contact_name TEXT NOT NULL,
      contact_role TEXT,
      contact_email TEXT NOT NULL,
      contact_phone TEXT,
      message TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      review_note TEXT,
      reviewed_at TEXT,
      reviewed_by TEXT,
      company_id INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );
  `);
  if (!hasColumn(db, "company_applications", "rejection_reasons")) {
    db.exec("ALTER TABLE company_applications ADD COLUMN rejection_reasons TEXT");
  }
  if (!hasColumn(db, "company_applications", "candidate_message")) {
    db.exec("ALTER TABLE company_applications ADD COLUMN candidate_message TEXT");
  }
  if (!hasColumn(db, "company_applications", "with_quitus")) {
    db.exec(
      "ALTER TABLE company_applications ADD COLUMN with_quitus INTEGER NOT NULL DEFAULT 0",
    );
  }
  if (!hasColumn(db, "company_applications", "quitus_societe_id")) {
    db.exec("ALTER TABLE company_applications ADD COLUMN quitus_societe_id TEXT");
  }
  if (!hasColumn(db, "company_applications", "documents_json")) {
    db.exec("ALTER TABLE company_applications ADD COLUMN documents_json TEXT");
  }
}

function ensurePaieSettingsColumns(db) {
  if (!hasColumn(db, "company_settings", "paie_auto_day")) {
    db.exec(
      "ALTER TABLE company_settings ADD COLUMN paie_auto_day INTEGER NOT NULL DEFAULT 1",
    );
  }
  if (!hasColumn(db, "company_settings", "paie_auto_last_month")) {
    db.exec("ALTER TABLE company_settings ADD COLUMN paie_auto_last_month TEXT");
  }
  if (!hasColumn(db, "company_settings", "fiscal_json")) {
    db.exec("ALTER TABLE company_settings ADD COLUMN fiscal_json TEXT");
  }
  if (!hasColumn(db, "company_settings", "documents_json")) {
    db.exec("ALTER TABLE company_settings ADD COLUMN documents_json TEXT");
  }
  if (!hasColumn(db, "company_settings", "appearance_json")) {
    db.exec("ALTER TABLE company_settings ADD COLUMN appearance_json TEXT");
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS group_appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL UNIQUE,
      holding_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      domain TEXT,
      countries_json TEXT NOT NULL DEFAULT '[]',
      company_ids_json TEXT NOT NULL DEFAULT '[]',
      permissions_json TEXT NOT NULL DEFAULT '{}',
      actions_json TEXT NOT NULL DEFAULT '{}',
      created_by INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (holding_id) REFERENCES companies(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_group_appointments_holding
      ON group_appointments (holding_id);
  `);
  if (!hasColumn(db, "bulletins_paie", "details_json")) {
    db.exec("ALTER TABLE bulletins_paie ADD COLUMN details_json TEXT");
  }
}

function ensureCompanyContactColumns(db) {
  if (!hasColumn(db, "company_settings", "phone")) {
    db.exec("ALTER TABLE company_settings ADD COLUMN phone TEXT DEFAULT ''");
  }
  if (!hasColumn(db, "company_settings", "email")) {
    db.exec("ALTER TABLE company_settings ADD COLUMN email TEXT DEFAULT ''");
  }
}

/** Champs d'inscription recopiés sur la fiche (site et message facultatifs). */
function ensureCompanyRegistrationColumns(db) {
  const columns = [
    ["website", "TEXT"],
    ["employee_count", "TEXT"],
    ["tax_id", "TEXT"],
    ["contact_role", "TEXT"],
    ["message", "TEXT"],
    ["company_phone", "TEXT"],
  ];
  for (const [name, type] of columns) {
    if (!hasColumn(db, "company_settings", name)) {
      db.exec(`ALTER TABLE company_settings ADD COLUMN ${name} ${type}`);
    }
  }

  db.exec(`
    UPDATE company_settings
    SET
      website = COALESCE(NULLIF(TRIM(website), ''), (
        SELECT a.website FROM company_applications a
        WHERE a.company_id = company_settings.company_id
        ORDER BY a.id DESC LIMIT 1
      )),
      employee_count = COALESCE(NULLIF(TRIM(employee_count), ''), (
        SELECT a.employee_count FROM company_applications a
        WHERE a.company_id = company_settings.company_id
        ORDER BY a.id DESC LIMIT 1
      )),
      tax_id = COALESCE(NULLIF(TRIM(tax_id), ''), (
        SELECT a.tax_id FROM company_applications a
        WHERE a.company_id = company_settings.company_id
        ORDER BY a.id DESC LIMIT 1
      )),
      contact_role = COALESCE(NULLIF(TRIM(contact_role), ''), (
        SELECT a.contact_role FROM company_applications a
        WHERE a.company_id = company_settings.company_id
        ORDER BY a.id DESC LIMIT 1
      )),
      message = COALESCE(NULLIF(TRIM(message), ''), (
        SELECT a.message FROM company_applications a
        WHERE a.company_id = company_settings.company_id
        ORDER BY a.id DESC LIMIT 1
      )),
      company_phone = COALESCE(NULLIF(TRIM(company_phone), ''), (
        SELECT a.company_phone FROM company_applications a
        WHERE a.company_id = company_settings.company_id
        ORDER BY a.id DESC LIMIT 1
      )),
      documents_json = CASE
        WHEN documents_json IS NOT NULL AND TRIM(documents_json) NOT IN ('', '{}')
          THEN documents_json
        ELSE COALESCE((
          SELECT a.documents_json FROM company_applications a
          WHERE a.company_id = company_settings.company_id
            AND a.documents_json IS NOT NULL
            AND TRIM(a.documents_json) NOT IN ('', '{}')
          ORDER BY a.id DESC LIMIT 1
        ), documents_json)
      END
  `);
}

function ensureOffresEmploiTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS offres_emploi (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      reference TEXT NOT NULL,
      titre_poste TEXT NOT NULL,
      departement TEXT,
      type_contrat TEXT,
      pays TEXT,
      ville TEXT,
      lieu TEXT,
      teletravail TEXT DEFAULT 'Non',
      nb_candidats INTEGER NOT NULL DEFAULT 0,
      statut TEXT NOT NULL DEFAULT 'Actif',
      responsable_recrutement TEXT,
      date_creation TEXT,
      date_creation_label TEXT,
      date_publication TEXT,
      date_publication_label TEXT,
      date_expiration TEXT,
      date_expiration_label TEXT,
      missions TEXT,
      description TEXT,
      competences TEXT,
      avantages TEXT,
      exigences TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);

  if (!hasColumn(db, "offres_emploi", "deleted_at")) {
    db.exec("ALTER TABLE offres_emploi ADD COLUMN deleted_at TEXT");
  }
}

function ensurePresencesTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS presences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      date_label TEXT,
      employe_id INTEGER NOT NULL,
      full_name TEXT NOT NULL,
      departement TEXT,
      heure_entree TEXT DEFAULT '—',
      heure_sortie TEXT DEFAULT '—',
      statut TEXT NOT NULL DEFAULT 'Présent',
      statut_employe TEXT DEFAULT 'Actif',
      heures_travaillees TEXT,
      validation_rh TEXT NOT NULL DEFAULT 'NON',
      avatar_url TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);

  if (!hasColumn(db, "presences", "deleted_at")) {
    db.exec("ALTER TABLE presences ADD COLUMN deleted_at TEXT");
  }
}

function ensureEvaluationsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      employe_id INTEGER NOT NULL,
      employe TEXT NOT NULL,
      departement TEXT,
      campagne TEXT NOT NULL,
      score_global TEXT,
      manager TEXT,
      date_evaluation TEXT,
      statut TEXT NOT NULL DEFAULT 'En attente',
      commentaires TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);

  if (!hasColumn(db, "evaluations", "deleted_at")) {
    db.exec("ALTER TABLE evaluations ADD COLUMN deleted_at TEXT");
  }
}

function ensureFacturesTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS factures (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      nom TEXT NOT NULL,
      facture TEXT NOT NULL,
      client TEXT NOT NULL DEFAULT '',
      client_id INTEGER,
      date TEXT,
      total TEXT NOT NULL DEFAULT '0 FCFA',
      statut TEXT NOT NULL DEFAULT 'En attente',
      description TEXT,
      code_promo TEXT,
      rabais_fcfa TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE TABLE IF NOT EXISTS facture_lignes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      facture_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      nom TEXT NOT NULL DEFAULT '',
      quantite TEXT NOT NULL DEFAULT '',
      prix_unitaire TEXT NOT NULL DEFAULT '',
      tva TEXT NOT NULL DEFAULT '18',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (facture_id) REFERENCES factures(id) ON DELETE CASCADE,
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);

  if (!hasColumn(db, "factures", "deleted_at")) {
    db.exec("ALTER TABLE factures ADD COLUMN deleted_at TEXT");
  }
  if (!hasColumn(db, "factures", "code_promo")) {
    db.exec("ALTER TABLE factures ADD COLUMN code_promo TEXT");
  }
  if (!hasColumn(db, "factures", "rabais_fcfa")) {
    db.exec("ALTER TABLE factures ADD COLUMN rabais_fcfa TEXT");
  }
  if (!hasColumn(db, "factures", "client_id")) {
    db.exec("ALTER TABLE factures ADD COLUMN client_id INTEGER");
  }
  if (!hasColumn(db, "factures", "paiement_json")) {
    db.exec("ALTER TABLE factures ADD COLUMN paiement_json TEXT");
  }
  if (!hasColumn(db, "factures", "devise")) {
    db.exec("ALTER TABLE factures ADD COLUMN devise TEXT");
  }
  ensureFacturePayTokenColumn(db);
  ensureFacturesTypedColumns(db);

  // Factures reçues (fournisseurs) : TVA payée. Date au format ISO AAAA-MM-JJ.
  db.exec(`
    CREATE TABLE IF NOT EXISTS factures_recues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      emetteur TEXT NOT NULL,
      numero TEXT NOT NULL,
      montant_ttc REAL NOT NULL DEFAULT 0,
      montant_tva REAL NOT NULL DEFAULT 0,
      devise TEXT NOT NULL,
      source TEXT NOT NULL DEFAULT 'import',
      created_by INTEGER,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_factures_recues_unique
      ON factures_recues (company_id, emetteur COLLATE NOCASE, numero COLLATE NOCASE)
      WHERE deleted_at IS NULL;

    CREATE INDEX IF NOT EXISTS idx_factures_recues_company_date
      ON factures_recues (company_id, date);
  `);
  // Justificatif (PDF ou image) stocké en data URL, servi à part pour alléger la liste.
  if (!hasColumn(db, "factures_recues", "fichier_nom")) {
    db.exec("ALTER TABLE factures_recues ADD COLUMN fichier_nom TEXT");
  }
  if (!hasColumn(db, "factures_recues", "fichier_type")) {
    db.exec("ALTER TABLE factures_recues ADD COLUMN fichier_type TEXT");
  }
  if (!hasColumn(db, "factures_recues", "fichier_url")) {
    db.exec("ALTER TABLE factures_recues ADD COLUMN fichier_url TEXT");
  }
}

/** Jeton du lien de paiement public : une seule facture par jeton. */
function ensureFacturePayTokenColumn(db) {
  if (!hasColumn(db, "factures", "pay_token")) {
    db.exec("ALTER TABLE factures ADD COLUMN pay_token TEXT");
    const rows = db
      .prepare("SELECT id, paiement_json FROM factures WHERE paiement_json IS NOT NULL ORDER BY id")
      .all();
    const taken = new Set();
    const update = db.prepare("UPDATE factures SET pay_token = ? WHERE id = ?");
    for (const row of rows) {
      let token = "";
      try {
        token = String(JSON.parse(row.paiement_json)?.payToken || "").trim();
      } catch {
        token = "";
      }
      if (!token || taken.has(token)) continue;
      taken.add(token);
      update.run(token, row.id);
    }
  }
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_factures_pay_token ON factures (pay_token) WHERE pay_token IS NOT NULL",
  );
}

function parseMigrationNumber(raw, fallback = 0) {
  if (raw == null || raw === "") return fallback;
  const cleaned = String(raw).replace(/\s+/g, "").replace(/,/g, ".").replace(/[^\d.-]/g, "");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function parseMigrationIsoDate(raw) {
  const s = String(raw || "").trim();
  let y;
  let m;
  let d;
  let match = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) {
    [, y, m, d] = match;
  } else {
    match = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
    if (!match) return null;
    [, d, m, y] = match;
  }
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
    return null;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addDaysIsoMigration(isoDate, days) {
  if (!isoDate || !days) return isoDate;
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Migration 031 : dates ISO, échéance et montants typés sur factures & facture_lignes. */
function ensureFacturesTypedColumns(db) {
  const factureCols = [
    ["date_iso", "TEXT"],
    ["date_echeance", "TEXT"],
    ["montant_ht", "REAL NOT NULL DEFAULT 0"],
    ["montant_tva", "REAL NOT NULL DEFAULT 0"],
    ["montant_ttc", "REAL NOT NULL DEFAULT 0"],
    ["rabais_montant", "REAL NOT NULL DEFAULT 0"],
  ];
  for (const [col, def] of factureCols) {
    if (!hasColumn(db, "factures", col)) {
      db.exec(`ALTER TABLE factures ADD COLUMN ${col} ${def}`);
    }
  }

  const ligneCols = [
    ["quantite_num", "REAL NOT NULL DEFAULT 0"],
    ["prix_unitaire_num", "REAL NOT NULL DEFAULT 0"],
    ["tva_taux", "REAL NOT NULL DEFAULT 18"],
    ["montant_ht", "REAL NOT NULL DEFAULT 0"],
    ["tax_id", "TEXT"],
    ["tax_nom", "TEXT"],
  ];
  for (const [col, def] of ligneCols) {
    if (!hasColumn(db, "facture_lignes", col)) {
      db.exec(`ALTER TABLE facture_lignes ADD COLUMN ${col} ${def}`);
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_factures_company_date_iso
      ON factures (company_id, date_iso);
    CREATE INDEX IF NOT EXISTS idx_factures_company_echeance
      ON factures (company_id, date_echeance);
  `);

  const linesToBackfill = db
    .prepare(
      `SELECT id, quantite, prix_unitaire, tva
       FROM facture_lignes
       WHERE quantite_num = 0 AND prix_unitaire_num = 0
         AND (COALESCE(quantite, '') <> '' OR COALESCE(prix_unitaire, '') <> '')`,
    )
    .all();
  if (linesToBackfill.length) {
    const updateLine = db.prepare(
      `UPDATE facture_lignes
       SET quantite_num = ?, prix_unitaire_num = ?, tva_taux = ?, montant_ht = ?
       WHERE id = ?`,
    );
    for (const line of linesToBackfill) {
      const q = parseMigrationNumber(line.quantite, 0);
      const pu = parseMigrationNumber(line.prix_unitaire, 0);
      const taux = parseMigrationNumber(line.tva, 18);
      const ht = Math.round(q * pu * 100) / 100;
      updateLine.run(q, pu, taux, ht, line.id);
    }
  }

  const facturesToBackfill = db
    .prepare(
      `SELECT id, date, date_iso, date_echeance, total, rabais_fcfa, paiement_json, montant_ht, montant_ttc
       FROM factures
       WHERE date_iso IS NULL OR (montant_ttc = 0 AND montant_ht = 0)`,
    )
    .all();
  if (facturesToBackfill.length) {
    const selectLines = db.prepare(
      `SELECT quantite_num, prix_unitaire_num, tva_taux FROM facture_lignes WHERE facture_id = ?`,
    );
    const updateFacture = db.prepare(
      `UPDATE factures
       SET date_iso = ?, date_echeance = ?, rabais_montant = ?, montant_ht = ?, montant_tva = ?, montant_ttc = ?
       WHERE id = ?`,
    );
    for (const row of facturesToBackfill) {
      const iso = row.date_iso || parseMigrationIsoDate(row.date);
      let delaiDays = 0;
      if (row.paiement_json) {
        try {
          const parsed = JSON.parse(row.paiement_json);
          delaiDays = Number(String(parsed?.conditionDelai || "").match(/\d+/)?.[0] || 0);
        } catch {
          delaiDays = 0;
        }
      }
      const echeance = row.date_echeance || (iso ? addDaysIsoMigration(iso, delaiDays) : null);
      const lines = selectLines.all(row.id);
      const rabais = Math.max(0, Math.round(parseMigrationNumber(row.rabais_fcfa, 0) * 100) / 100);
      let ht = Number(row.montant_ht || 0);
      let tva = 0;
      let ttc = Number(row.montant_ttc || 0);
      if (ht === 0 && ttc === 0) {
        if (lines.length > 0) {
          let sumHt = 0;
          let sumTva = 0;
          for (const l of lines) {
            const lineHt = Number(l.quantite_num || 0) * Number(l.prix_unitaire_num || 0);
            sumHt += lineHt;
            sumTva += lineHt * (Number(l.tva_taux ?? 18) / 100);
          }
          ht = Math.round(sumHt * 100) / 100;
          tva = Math.round(sumTva * 100) / 100;
          ttc = Math.round(Math.max(0, sumHt + sumTva - rabais) * 100) / 100;
        } else {
          const totalNum = Math.max(0, Math.round(parseMigrationNumber(row.total, 0) * 100) / 100);
          ht = totalNum;
          tva = 0;
          ttc = totalNum;
        }
      }
      updateFacture.run(iso, echeance, rabais, ht, tva, ttc, row.id);
    }
  }
}

function ensureCommercialCycleTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes_credit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      numero TEXT NOT NULL,
      date TEXT,
      client TEXT NOT NULL DEFAULT '',
      client_id INTEGER,
      facture_id INTEGER,
      facture_numero TEXT,
      motif TEXT,
      montant_ht REAL NOT NULL DEFAULT 0,
      montant_tva REAL NOT NULL DEFAULT 0,
      montant_ttc REAL NOT NULL DEFAULT 0,
      total TEXT NOT NULL DEFAULT '0',
      devise TEXT,
      statut TEXT NOT NULL DEFAULT 'Émise',
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (facture_id) REFERENCES factures(id)
    );

    CREATE INDEX IF NOT EXISTS idx_notes_credit_company
      ON notes_credit (company_id, created_at);

    CREATE TABLE IF NOT EXISTS note_credit_lignes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      nom TEXT NOT NULL DEFAULT '',
      quantite TEXT NOT NULL DEFAULT '',
      prix_unitaire TEXT NOT NULL DEFAULT '',
      tva TEXT NOT NULL DEFAULT '0',
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (note_id) REFERENCES notes_credit(id) ON DELETE CASCADE,
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE TABLE IF NOT EXISTS encaissements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      facture_id INTEGER NOT NULL,
      montant REAL NOT NULL,
      devise TEXT,
      mode TEXT NOT NULL,
      reference TEXT NOT NULL,
      statut TEXT NOT NULL DEFAULT 'confirmé',
      provider TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (facture_id) REFERENCES factures(id)
    );

    CREATE INDEX IF NOT EXISTS idx_encaissements_facture
      ON encaissements (company_id, facture_id, statut);

    CREATE TABLE IF NOT EXISTS abonnements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      client TEXT NOT NULL DEFAULT '',
      client_id INTEGER,
      libelle TEXT NOT NULL,
      montant TEXT NOT NULL DEFAULT '0',
      montant_valeur REAL NOT NULL DEFAULT 0,
      devise TEXT,
      periodicite TEXT NOT NULL DEFAULT 'Mensuel',
      date_debut TEXT,
      prochaine_echeance TEXT,
      statut TEXT NOT NULL DEFAULT 'Actif',
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE INDEX IF NOT EXISTS idx_abonnements_company
      ON abonnements (company_id, created_at);

    CREATE TABLE IF NOT EXISTS facture_relances (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      facture_id INTEGER NOT NULL,
      canal TEXT NOT NULL,
      destinataire TEXT NOT NULL DEFAULT '',
      statut TEXT NOT NULL DEFAULT 'envoyée',
      message TEXT,
      jours_retard INTEGER NOT NULL DEFAULT 0,
      actor_id INTEGER,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (facture_id) REFERENCES factures(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_facture_relances_facture
      ON facture_relances (company_id, facture_id, id);
  `);

  const aboCols = [
    ["tva", "TEXT NOT NULL DEFAULT '18'"],
    ["derniere_facture_id", "INTEGER"],
    ["derniere_emission", "TEXT"],
    ["factures_emises", "INTEGER NOT NULL DEFAULT 0"],
  ];
  for (const [col, def] of aboCols) {
    if (!hasColumn(db, "abonnements", col)) {
      db.exec(`ALTER TABLE abonnements ADD COLUMN ${col} ${def}`);
    }
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_abonnements_due ON abonnements (statut, prochaine_echeance)");

  const facRelanceCols = [
    ["abonnement_id", "INTEGER"],
    ["relances_count", "INTEGER NOT NULL DEFAULT 0"],
    ["derniere_relance_at", "TEXT"],
  ];
  for (const [col, def] of facRelanceCols) {
    if (!hasColumn(db, "factures", col)) {
      db.exec(`ALTER TABLE factures ADD COLUMN ${col} ${def}`);
    }
  }
  db.exec("CREATE INDEX IF NOT EXISTS idx_factures_abonnement ON factures (company_id, abonnement_id)");
}

function ensureCodesPromoTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS codes_promo (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      description TEXT,
      type TEXT NOT NULL DEFAULT '%',
      valeur TEXT NOT NULL DEFAULT '',
      conditions TEXT,
      cible TEXT,
      expire_at TEXT,
      utilisations_count INTEGER NOT NULL DEFAULT 0,
      utilisations_max INTEGER NOT NULL DEFAULT 0,
      statut TEXT NOT NULL DEFAULT 'Actif',
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);

  if (!hasColumn(db, "codes_promo", "deleted_at")) {
    db.exec("ALTER TABLE codes_promo ADD COLUMN deleted_at TEXT");
  }
}

function ensureClientsTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS client_groups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Actif',
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_client_groups_company_slug
      ON client_groups (company_id, slug)
      WHERE deleted_at IS NULL;

    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      nom TEXT NOT NULL,
      adresse TEXT,
      telephone TEXT,
      email TEXT,
      entrepot_id TEXT,
      avatar_url TEXT,
      crm_extended_json TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE INDEX IF NOT EXISTS idx_clients_company
      ON clients (company_id, deleted_at);
  `);

  if (!hasColumn(db, "clients", "deleted_at")) {
    db.exec("ALTER TABLE clients ADD COLUMN deleted_at TEXT");
  }
  if (!hasColumn(db, "clients", "crm_extended_json")) {
    db.exec("ALTER TABLE clients ADD COLUMN crm_extended_json TEXT");
  }
  if (!hasColumn(db, "client_groups", "deleted_at")) {
    db.exec("ALTER TABLE client_groups ADD COLUMN deleted_at TEXT");
  }
  if (!hasColumn(db, "client_groups", "documents_json")) {
    db.exec("ALTER TABLE client_groups ADD COLUMN documents_json TEXT");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      subject TEXT NOT NULL,
      description TEXT,
      client_id INTEGER,
      client_name TEXT,
      status TEXT NOT NULL DEFAULT 'Ouvert',
      priority TEXT NOT NULL DEFAULT 'Normale',
      assignee TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_support_tickets_company
      ON support_tickets (company_id, deleted_at);
  `);
}

function ensureFournisseursTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS fournisseurs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      nom TEXT NOT NULL,
      adresse TEXT,
      ville TEXT,
      pays TEXT,
      telephone TEXT,
      email TEXT,
      nif TEXT,
      notes TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE INDEX IF NOT EXISTS idx_fournisseurs_company
      ON fournisseurs (company_id, deleted_at);
  `);
}

function ensureProduitsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS produits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      sku TEXT,
      category TEXT,
      stock INTEGER NOT NULL DEFAULT 0,
      price TEXT,
      status TEXT NOT NULL DEFAULT 'Actif',
      description TEXT,
      image_url TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE INDEX IF NOT EXISTS idx_produits_company
      ON produits (company_id, deleted_at);

    CREATE TABLE IF NOT EXISTS product_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      parent_id INTEGER,
      status TEXT NOT NULL DEFAULT 'Actif',
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (parent_id) REFERENCES product_categories(id)
    );

    CREATE INDEX IF NOT EXISTS idx_product_categories_company
      ON product_categories (company_id, deleted_at);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_product_categories_company_name
      ON product_categories (company_id, lower(name))
      WHERE deleted_at IS NULL;

    INSERT OR IGNORE INTO product_categories (company_id, name, status)
    SELECT company_id, MIN(trim(category)), 'Actif'
    FROM produits
    WHERE deleted_at IS NULL
      AND category IS NOT NULL
      AND trim(category) <> ''
    GROUP BY company_id, lower(trim(category));

    CREATE TABLE IF NOT EXISTS product_warehouses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL DEFAULT 'Physique',
      location TEXT,
      capacity TEXT,
      manager TEXT,
      status TEXT NOT NULL DEFAULT 'Actif',
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE INDEX IF NOT EXISTS idx_product_warehouses_company
      ON product_warehouses (company_id, deleted_at);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_product_warehouses_company_name
      ON product_warehouses (company_id, lower(name))
      WHERE deleted_at IS NULL;

    CREATE TABLE IF NOT EXISTS product_stock (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      warehouse_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (warehouse_id) REFERENCES product_warehouses(id),
      FOREIGN KEY (product_id) REFERENCES produits(id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_product_stock_place
      ON product_stock (warehouse_id, product_id);

    CREATE INDEX IF NOT EXISTS idx_product_stock_company
      ON product_stock (company_id, product_id);

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      reference TEXT NOT NULL,
      product_id INTEGER NOT NULL,
      movement_type TEXT NOT NULL,
      from_warehouse_id INTEGER,
      to_warehouse_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'Actif',
      moved_at TEXT NOT NULL,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (product_id) REFERENCES produits(id),
      FOREIGN KEY (from_warehouse_id) REFERENCES product_warehouses(id),
      FOREIGN KEY (to_warehouse_id) REFERENCES product_warehouses(id)
    );

    CREATE INDEX IF NOT EXISTS idx_stock_movements_company
      ON stock_movements (company_id, deleted_at, moved_at);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_stock_movements_reference
      ON stock_movements (company_id, reference)
      WHERE deleted_at IS NULL;
  `);
}

/** Messagerie des projets : un fil par projet + dernier message lu par utilisateur. */
function ensureProjectMessagesTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS project_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      company_id INTEGER NOT NULL,
      author_user_id INTEGER NOT NULL,
      author_name TEXT NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_project_messages_project
      ON project_messages (project_id, id);

    CREATE TABLE IF NOT EXISTS project_message_reads (
      project_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      last_read_id INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (project_id, user_id),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
  `);
}

function ensureProjectsTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Actif',
      deadline TEXT,
      description TEXT,
      cover_index INTEGER NOT NULL DEFAULT 0,
      comments_count INTEGER NOT NULL DEFAULT 0,
      visible_members INTEGER NOT NULL DEFAULT 0,
      extra_members INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE INDEX IF NOT EXISTS idx_projects_company
      ON projects (company_id, deleted_at);

    CREATE TABLE IF NOT EXISTS project_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      project_id INTEGER NOT NULL,
      column_key TEXT NOT NULL DEFAULT 'todo',
      sort_order INTEGER NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'Moyen',
      title TEXT NOT NULL,
      description TEXT,
      deadline_line TEXT,
      comments_count INTEGER NOT NULL DEFAULT 0,
      files_count INTEGER NOT NULL DEFAULT 0,
      visible_avatars INTEGER NOT NULL DEFAULT 0,
      extra_avatars INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_project_tasks_project
      ON project_tasks (project_id, deleted_at, column_key, sort_order);
  `);

  if (!hasColumn(db, "projects", "members_json")) {
    db.exec("ALTER TABLE projects ADD COLUMN members_json TEXT");
  }
  if (!hasColumn(db, "projects", "locked")) {
    db.exec("ALTER TABLE projects ADD COLUMN locked INTEGER NOT NULL DEFAULT 0");
  }
  if (!hasColumn(db, "projects", "column_titles_json")) {
    db.exec("ALTER TABLE projects ADD COLUMN column_titles_json TEXT");
  }
  if (!hasColumn(db, "projects", "archived_columns_json")) {
    db.exec("ALTER TABLE projects ADD COLUMN archived_columns_json TEXT");
  }
  if (!hasColumn(db, "projects", "next_session_at")) {
    db.exec("ALTER TABLE projects ADD COLUMN next_session_at TEXT");
  }
  if (!hasColumn(db, "projects", "start_date")) {
    db.exec("ALTER TABLE projects ADD COLUMN start_date TEXT");
  }
  if (!hasColumn(db, "projects", "cover_url")) {
    db.exec("ALTER TABLE projects ADD COLUMN cover_url TEXT");
  }
  if (!hasColumn(db, "project_tasks", "tags_json")) {
    db.exec("ALTER TABLE project_tasks ADD COLUMN tags_json TEXT");
  }
  if (!hasColumn(db, "project_tasks", "checklist_json")) {
    db.exec("ALTER TABLE project_tasks ADD COLUMN checklist_json TEXT");
  }
  if (!hasColumn(db, "project_tasks", "attachment_json")) {
    db.exec("ALTER TABLE project_tasks ADD COLUMN attachment_json TEXT");
  }
}

function ensureDepartementsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS departements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      nom TEXT NOT NULL,
      description TEXT,
      responsable_id INTEGER,
      responsable_name TEXT,
      statut TEXT NOT NULL DEFAULT 'Actif',
      date_creation TEXT,
      budget_annuel TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (responsable_id) REFERENCES employes(id) ON DELETE SET NULL
    );
  `);

  if (!hasColumn(db, "departements", "deleted_at")) {
    db.exec("ALTER TABLE departements ADD COLUMN deleted_at TEXT");
  }
}

function ensureContratsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS contrats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      reference TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'Client',
      societe TEXT NOT NULL,
      montant REAL NOT NULL DEFAULT 0,
      devise TEXT NOT NULL DEFAULT 'FCFA',
      signe_le TEXT,
      expire_le TEXT,
      responsable TEXT,
      statut TEXT NOT NULL DEFAULT 'Actif',
      notes TEXT,
      pays TEXT,
      details TEXT,
      deleted_at TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE (company_id, reference),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);
  if (!hasColumn(db, "contrats", "pays")) {
    db.exec("ALTER TABLE contrats ADD COLUMN pays TEXT");
  }
  if (!hasColumn(db, "contrats", "details")) {
    db.exec("ALTER TABLE contrats ADD COLUMN details TEXT");
  }
  if (!hasColumn(db, "contrats", "fichier_id")) {
    db.exec("ALTER TABLE contrats ADD COLUMN fichier_id INTEGER");
  }
  if (!hasColumn(db, "contrats", "fichier_nom")) {
    db.exec("ALTER TABLE contrats ADD COLUMN fichier_nom TEXT");
  }
}

function ensureAgendaTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS agenda_evenements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      titre TEXT NOT NULL,
      jour TEXT NOT NULL,
      heure_debut TEXT,
      heure_fin TEXT,
      toute_journee INTEGER NOT NULL DEFAULT 0,
      lieu TEXT,
      categorie TEXT NOT NULL DEFAULT 'Réunion interne',
      couleur TEXT NOT NULL DEFAULT 'orange',
      description TEXT,
      participants TEXT,
      jours_repetition TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
    CREATE INDEX IF NOT EXISTS idx_agenda_evenements_company
      ON agenda_evenements (company_id, jour);
  `);
}

/**
 * Module Impôts, indépendant du pays : une obligation décrit ce qu'on paie, à qui,
 * comment on le calcule et quand ; les déclarations et paiements en découlent.
 */
function ensureImpotsTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tax_obligations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      code TEXT,
      label TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'autre',
      authority TEXT,
      source_type TEXT NOT NULL DEFAULT 'manuel',
      source_ref TEXT,
      rate REAL,
      fixed_amount REAL,
      periodicity TEXT NOT NULL DEFAULT 'mensuelle',
      due_rule_json TEXT,
      currency TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
    CREATE INDEX IF NOT EXISTS idx_tax_obligations_company
      ON tax_obligations (company_id, active);

    CREATE TABLE IF NOT EXISTS tax_declarations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      obligation_id INTEGER NOT NULL,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      base_amount REAL NOT NULL DEFAULT 0,
      amount_due REAL NOT NULL DEFAULT 0,
      currency TEXT,
      due_date TEXT,
      status TEXT NOT NULL DEFAULT 'a_preparer',
      filed_at TEXT,
      reference TEXT,
      notes TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (obligation_id) REFERENCES tax_obligations(id) ON DELETE CASCADE,
      UNIQUE (obligation_id, period_start, period_end)
    );
    CREATE INDEX IF NOT EXISTS idx_tax_declarations_company
      ON tax_declarations (company_id, due_date);

    CREATE TABLE IF NOT EXISTS tax_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      declaration_id INTEGER NOT NULL,
      amount REAL NOT NULL DEFAULT 0,
      currency TEXT,
      paid_at TEXT NOT NULL,
      method TEXT,
      reference TEXT,
      proof_json TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (declaration_id) REFERENCES tax_declarations(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_tax_payments_declaration
      ON tax_payments (declaration_id);
  `);
}

function ensureDocumentsTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS document_dossiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      nom TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    CREATE TABLE IF NOT EXISTS document_fichiers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      dossier_id INTEGER NOT NULL,
      nom TEXT NOT NULL,
      mime_type TEXT,
      url TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (dossier_id) REFERENCES document_dossiers(id) ON DELETE CASCADE
    );
  `);
  if (!hasColumn(db, "document_dossiers", "parent_id")) {
    db.exec("ALTER TABLE document_dossiers ADD COLUMN parent_id INTEGER");
  }
  if (!hasColumn(db, "document_dossiers", "espace")) {
    db.exec("ALTER TABLE document_dossiers ADD COLUMN espace TEXT NOT NULL DEFAULT 'rh'");
  }
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_document_dossiers_parent
      ON document_dossiers (parent_id);
    DROP INDEX IF EXISTS idx_document_dossiers_sibling;
    CREATE UNIQUE INDEX IF NOT EXISTS idx_document_dossiers_sibling
      ON document_dossiers (company_id, espace, IFNULL(parent_id, 0), lower(nom));
  `);
  separerEspacesDocuments(db);
}

/** Les dossiers Contrats quittent les documents RH et rejoignent l'espace Administrations. */
function separerEspacesDocuments(db) {
  const deja = db
    .prepare("SELECT 1 AS ok FROM document_dossiers WHERE espace = 'administrations' LIMIT 1")
    .get();
  if (deja) return;

  const companies = db.prepare("SELECT DISTINCT company_id AS id FROM document_dossiers").all();
  const enfants = db.prepare(
    "SELECT id FROM document_dossiers WHERE company_id = ? AND parent_id = ?",
  );
  const deplacer = db.prepare(
    "UPDATE document_dossiers SET espace = 'administrations', parent_id = ?, updated_at = datetime('now') WHERE id = ?",
  );
  const marquer = db.prepare(
    "UPDATE document_dossiers SET espace = 'administrations', updated_at = datetime('now') WHERE id = ?",
  );

  const descendre = (companyId, dossierId) => {
    marquer.run(dossierId);
    for (const enfant of enfants.all(companyId, dossierId)) {
      descendre(companyId, enfant.id);
    }
  };

  for (const company of companies) {
    const racines = db
      .prepare(
        `SELECT id, nom FROM document_dossiers
         WHERE company_id = ? AND parent_id IS NULL AND espace = 'rh'`,
      )
      .all(company.id);
    const contrats = racines.find((row) => String(row.nom).trim().toLowerCase() === "contrats");
    if (contrats) descendre(company.id, contrats.id);

    const archivesRh = racines.find((row) => String(row.nom).trim().toLowerCase() === "archives");
    if (!archivesRh) continue;
    const contratsArchives = db
      .prepare(
        `SELECT id FROM document_dossiers
         WHERE company_id = ? AND parent_id = ? AND lower(nom) = 'contrats'`,
      )
      .get(company.id, archivesRh.id);
    if (!contratsArchives) continue;

    let archivesAdmin = db
      .prepare(
        `SELECT id FROM document_dossiers
         WHERE company_id = ? AND parent_id IS NULL AND espace = 'administrations' AND lower(nom) = 'archives'`,
      )
      .get(company.id);
    if (!archivesAdmin) {
      const inserted = db
        .prepare(
          `INSERT INTO document_dossiers (company_id, nom, parent_id, espace)
           VALUES (?, 'Archives', NULL, 'administrations')`,
        )
        .run(company.id);
      archivesAdmin = { id: inserted.lastInsertRowid };
    }
    deplacer.run(archivesAdmin.id, contratsArchives.id);
    descendre(company.id, contratsArchives.id);
  }
}

function ensureBulletinsPaieTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS bulletins_paie (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      employe_id INTEGER NOT NULL,
      matricule TEXT,
      full_name TEXT NOT NULL,
      email TEXT,
      departement TEXT,
      poste TEXT,
      mois INTEGER NOT NULL,
      annee INTEGER NOT NULL,
      periode_label TEXT,
      periode_debut TEXT,
      periode_fin TEXT,
      periode_range TEXT,
      date_disponibilite TEXT,
      salaire_brut REAL NOT NULL DEFAULT 0,
      retenues REAL NOT NULL DEFAULT 0,
      net_a_payer REAL NOT NULL DEFAULT 0,
      statut TEXT NOT NULL DEFAULT 'En attente',
      date_paiement TEXT,
      avatar_url TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(company_id, employe_id, mois, annee),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (employe_id) REFERENCES employes(id)
    );

    CREATE TABLE IF NOT EXISTS quitus_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      UNIQUE(company_id, kind, ref_id),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);
}

function migrateCompanySettingsMultiTenant(db) {
  const ddl = db
    .prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'company_settings'",
    )
    .get();
  if (!ddl?.sql || !ddl.sql.includes("CHECK (id = 1)")) {
    return;
  }

  db.exec(`
    CREATE TABLE company_settings_mt (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL UNIQUE,
      company_name TEXT NOT NULL DEFAULT 'Entreprise',
      country TEXT DEFAULT 'France',
      city TEXT DEFAULT 'Paris',
      address TEXT DEFAULT '',
      logo_url TEXT,
      matricule_prefix TEXT NOT NULL DEFAULT 'KP',
      matricule_next_seq INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );

    INSERT INTO company_settings_mt (
      company_id, company_name, country, city, address, logo_url,
      matricule_prefix, matricule_next_seq, updated_at
    )
    SELECT
      COALESCE(company_id, 1),
      company_name,
      COALESCE(country, 'France'),
      COALESCE(city, 'Paris'),
      COALESCE(address, ''),
      logo_url,
      matricule_prefix,
      matricule_next_seq,
      updated_at
    FROM company_settings;

    DROP TABLE company_settings;
    ALTER TABLE company_settings_mt RENAME TO company_settings;
  `);
}

function hasLegacyOrphanTenantData(db) {
  const orphanEmployes = db
    .prepare("SELECT 1 FROM employes WHERE company_id IS NULL LIMIT 1")
    .get();
  const orphanConges = db
    .prepare("SELECT 1 FROM conges WHERE company_id IS NULL LIMIT 1")
    .get();
  const orphanUsers = db
    .prepare(
      `SELECT 1 FROM users WHERE company_id IS NULL AND role != 'super_admin' LIMIT 1`,
    )
    .get();
  const orphanSettings = db
    .prepare("SELECT 1 FROM company_settings WHERE company_id IS NULL LIMIT 1")
    .get();
  return Boolean(
    orphanEmployes || orphanConges || orphanUsers || orphanSettings,
  );
}

/** Crée l'entreprise id=1 uniquement pour migrer d'anciennes bases mono-tenant. */
function ensureDefaultCompany(db) {
  const existing = db
    .prepare("SELECT id FROM companies WHERE id = ?")
    .get(DEFAULT_COMPANY_ID);

  if (existing || !hasLegacyOrphanTenantData(db)) {
    return;
  }

  const settings = db
    .prepare("SELECT company_name FROM company_settings WHERE id = 1")
    .get();
  const name = settings?.company_name || "K-POLYGONE Multinational";

  db.prepare(
    `INSERT INTO companies (id, name, slug, status, company_type) VALUES (?, ?, ?, 'active', 'holding')`,
  ).run(DEFAULT_COMPANY_ID, name, "k-polygone");

  const modules = [
    "rh",
    "crm",
    "factures",
    "produits",
    "projets",
    "finances",
    "statistiques",
    "administrations",
  ];
  const insertModule = db.prepare(
    `INSERT OR IGNORE INTO company_modules (company_id, module_key, enabled) VALUES (?, ?, 1)`,
  );
  for (const key of modules) {
    insertModule.run(DEFAULT_COMPANY_ID, key);
  }
}

function backfillCompanyIds(db) {
  const company = db
    .prepare("SELECT id FROM companies WHERE id = ?")
    .get(DEFAULT_COMPANY_ID);
  if (!company) return;

  db.prepare(
    `UPDATE users SET company_id = ? WHERE company_id IS NULL AND role != 'super_admin'`,
  ).run(DEFAULT_COMPANY_ID);
  db.prepare(`UPDATE employes SET company_id = ? WHERE company_id IS NULL`).run(
    DEFAULT_COMPANY_ID,
  );
  db.prepare(`UPDATE conges SET company_id = ? WHERE company_id IS NULL`).run(
    DEFAULT_COMPANY_ID,
  );
  db.prepare(
    `UPDATE company_settings SET company_id = ? WHERE company_id IS NULL`,
  ).run(DEFAULT_COMPANY_ID);
}

function ensureEmployeeAdminGrantColumns(db) {
  if (!hasColumn(db, "users", "employee_permissions_json")) {
    db.exec("ALTER TABLE users ADD COLUMN employee_permissions_json TEXT");
  }
  if (!hasColumn(db, "users", "employee_actions_json")) {
    db.exec("ALTER TABLE users ADD COLUMN employee_actions_json TEXT");
  }
}

function ensureEmployeeAssignmentsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employee_assignments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      employee_id INTEGER NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'todo',
      due_date TEXT,
      assigned_by INTEGER,
      assigned_by_name TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id),
      FOREIGN KEY (employee_id) REFERENCES employes(id)
    );
    CREATE INDEX IF NOT EXISTS idx_employee_assignments_employee
      ON employee_assignments (company_id, employee_id, status);
  `);
}

export { DEFAULT_COMPANY_ID };
