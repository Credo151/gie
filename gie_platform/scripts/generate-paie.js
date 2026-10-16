#!/usr/bin/env node
// Script utilitaire pour générer les bulletins de paie pour un mois donné
// Usage: node scripts/generate-paie.js [mois] [annee]

import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import process from "process";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

(async function main() {
  const [, , moisArg, anneeArg] = process.argv;
  const mois = moisArg ? Number(moisArg) : new Date().getMonth() + 1;
  const annee = anneeArg ? Number(anneeArg) : new Date().getFullYear();

  // Run inside a Node environment that can read the public data files and
  // append generated bulletins to a localStorage replacement file (simple JSON).
  // Note: this script is a convenience for local development only.

  const employesPath = path.resolve(
    __dirname,
    "..",
    "public",
    "data",
    "employes.json",
  );
  const bulletinsPath = path.resolve(
    __dirname,
    "..",
    "public",
    "data",
    "bulletins-paie.json",
  );

  if (!fs.existsSync(employesPath)) {
    console.error("employes.json introuvable:", employesPath);
    process.exit(1);
  }

  const employes = JSON.parse(fs.readFileSync(employesPath, "utf8"));
  const existing = fs.existsSync(bulletinsPath)
    ? JSON.parse(fs.readFileSync(bulletinsPath, "utf8"))
    : [];

  const generated = [];
  const skipped = [];

  for (const emp of employes) {
    if (String(emp.statut).toLowerCase() !== "actif") {
      skipped.push({ employeId: emp.id, reason: "statut not actif" });
      continue;
    }

    const salaireBase = Number(
      emp?.formData?.financier?.salaireBase || emp?.salaireBase || 0,
    );
    if (!salaireBase || !Number.isFinite(salaireBase) || salaireBase <= 0) {
      skipped.push({ employeId: emp.id, reason: "no salaireBase" });
      continue;
    }

    const salaireBrut = Math.round(salaireBase);
    const retenues = Math.round(salaireBrut * 0.1);
    const netAPayer = salaireBrut - retenues;

    const bulletin = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      employeId: emp.id,
      matricule: emp.matricule || "",
      fullName: emp.fullName || "",
      departement:
        emp.departement || emp?.formData?.professionnel?.departement || "",
      poste: emp.poste || emp?.formData?.professionnel?.poste || "",
      mois,
      annee,
      periodeLabel: `${new Date(annee, mois - 1).toLocaleString("fr-FR", { month: "long" })} ${annee}`,
      salaireBrut,
      retenues,
      netAPayer,
      statut: "En attente",
      datePaiement: null,
      avatarUrl: emp.avatarUrl || null,
    };

    generated.push(bulletin);
  }

  const out = existing.concat(generated);
  fs.writeFileSync(bulletinsPath, JSON.stringify(out, null, 2), "utf8");
  console.log(
    `Généré ${generated.length} bulletins, ${skipped.length} ignorés.`,
  );
})();
