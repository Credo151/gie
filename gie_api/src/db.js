import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import { config } from "./config.js";
import { runMigrations } from "./db/migrations.js";

let db;

export function getDb() {
  if (db) return db;

  fs.mkdirSync(path.dirname(config.databasePath), { recursive: true });
  db = new Database(config.databasePath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL,
      employee_id INTEGER,
      full_name TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS employes (
      id INTEGER PRIMARY KEY,
      matricule TEXT NOT NULL,
      full_name TEXT NOT NULL,
      poste TEXT,
      departement TEXT,
      contrat TEXT,
      statut TEXT,
      avatar_url TEXT,
      form_data TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conges (
      id INTEGER PRIMARY KEY,
      reference TEXT NOT NULL,
      employe_id INTEGER NOT NULL,
      full_name TEXT,
      departement TEXT,
      type_conge TEXT NOT NULL,
      date_debut TEXT,
      date_fin TEXT,
      date_debut_label TEXT,
      date_fin_label TEXT,
      nb_jours INTEGER NOT NULL,
      motif TEXT,
      statut TEXT NOT NULL,
      date_demande TEXT,
      valide_par TEXT,
      commentaire_rh TEXT,
      avatar_url TEXT,
      extra_data TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (employe_id) REFERENCES employes(id)
    );

    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL UNIQUE,
      company_name TEXT NOT NULL DEFAULT 'K-POLYGONE Multinational',
      country TEXT DEFAULT 'France',
      city TEXT DEFAULT 'Paris',
      address TEXT DEFAULT '',
      logo_url TEXT,
      matricule_prefix TEXT NOT NULL DEFAULT 'KP',
      matricule_next_seq INTEGER NOT NULL DEFAULT 1,
      updated_at TEXT DEFAULT (datetime('now')),
      FOREIGN KEY (company_id) REFERENCES companies(id)
    );
  `);

  runMigrations(db);

  return db;
}

export function mapEmployeRow(row) {
  if (!row) return null;
  let formData = null;
  if (row.form_data) {
    try {
      formData = JSON.parse(row.form_data);
    } catch {
      formData = null;
    }
  }

  return {
    id: row.id,
    matricule: row.matricule,
    fullName: row.full_name,
    poste: row.poste,
    departement: row.departement,
    contrat: row.contrat,
    statut: row.statut,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    ...(formData ? { formData } : {}),
  };
}

export function mapCongeRow(row) {
  if (!row) return null;
  let extra = {};
  if (row.extra_data) {
    try {
      extra = JSON.parse(row.extra_data);
    } catch {
      extra = {};
    }
  }

  return {
    id: row.id,
    reference: row.reference,
    employeId: row.employe_id,
    fullName: row.full_name,
    departement: row.departement,
    typeConge: row.type_conge,
    dateDebut: row.date_debut,
    dateFin: row.date_fin,
    dateDebutLabel: row.date_debut_label,
    dateFinLabel: row.date_fin_label,
    nbJours: row.nb_jours,
    motif: row.motif,
    statut: row.statut,
    dateDemande: row.date_demande,
    validePar: row.valide_par,
    commentaireRh: row.commentaire_rh,
    avatarUrl: row.avatar_url,
    ...(extra.chronologie ? { chronologie: extra.chronologie } : {}),
    ...(extra.justificatif ? { justificatif: extra.justificatif } : {}),
    ...(extra.demiJournee ? { demiJournee: extra.demiJournee } : {}),
    deduireCongeAnnuel: extra.deduireCongeAnnuel === true,
  };
}
