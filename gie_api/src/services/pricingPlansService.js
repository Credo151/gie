import { many, one, run, tx } from "../db/client.js";
import { logActivity } from "./activityService.js";

/*
 * Offres de la page publique des tarifs. Le super-admin les crée, les modifie et les
 * publie ; seules les offres publiées sont visibles publiquement, dans l'ordre choisi.
 */

const PLAN_STATUSES = ["draft", "published"];
const MAX_FEATURES = 20;
const MAX_PLANS = 12;

const SELECT_PLAN = `
  SELECT id, name, tagline, badge, highlighted,
         price_monthly AS "priceMonthly", price_yearly AS "priceYearly", currency,
         price_label AS "priceLabel", price_caption AS "priceCaption",
         max_employees AS "maxEmployees", features_json AS "featuresJson",
         cta_label AS "ctaLabel", cta_url AS "ctaUrl", status,
         sort_order AS "sortOrder", created_at AS "createdAt", updated_at AS "updatedAt"
  FROM pricing_plans`;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function text(value, max) {
  const out = String(value ?? "").trim().slice(0, max);
  return out || null;
}

function optionalAmount(value, label) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const n = Number(String(value).replace(/\s/g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0) throw httpError(400, `${label} invalide`);
  return Math.round(n * 100) / 100;
}

function optionalCount(value) {
  if (value === null || value === undefined || String(value).trim() === "") return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) throw httpError(400, "Nombre d'employés invalide");
  return n;
}

function parseFeatures(json) {
  try {
    const list = JSON.parse(json || "[]");
    return Array.isArray(list) ? list.map(String) : [];
  } catch {
    return [];
  }
}

function toPlan(row) {
  if (!row) return null;
  const { featuresJson, ...rest } = row;
  return {
    ...rest,
    highlighted: Boolean(Number(row.highlighted)),
    priceMonthly: row.priceMonthly == null ? null : Number(row.priceMonthly),
    priceYearly: row.priceYearly == null ? null : Number(row.priceYearly),
    maxEmployees: row.maxEmployees == null ? null : Number(row.maxEmployees),
    sortOrder: Number(row.sortOrder) || 0,
    features: parseFeatures(featuresJson),
  };
}

/** Valide la saisie du super-admin et la convertit en colonnes. */
function normalizePlanInput(input = {}) {
  const name = text(input.name, 60);
  if (!name) throw httpError(400, "Le nom de l'offre est requis");

  const priceMonthly = optionalAmount(input.priceMonthly, "Prix mensuel");
  const priceYearly = optionalAmount(input.priceYearly, "Prix annuel");
  const priceLabel = text(input.priceLabel, 40);
  if (priceMonthly == null && priceYearly == null && !priceLabel) {
    throw httpError(400, "Indiquez un prix, ou un libellé comme « Sur devis »");
  }

  const features = (Array.isArray(input.features) ? input.features : [])
    .map((item) => String(item ?? "").trim().slice(0, 140))
    .filter(Boolean)
    .slice(0, MAX_FEATURES);

  const status = PLAN_STATUSES.includes(input.status) ? input.status : "draft";
  const ctaUrl = text(input.ctaUrl, 300);
  if (ctaUrl && !/^(https?:\/\/|\/|mailto:)/i.test(ctaUrl)) {
    throw httpError(400, "Lien du bouton invalide (https://…, /chemin ou mailto:)");
  }

  return {
    name,
    tagline: text(input.tagline, 200),
    badge: text(input.badge, 30),
    highlighted: input.highlighted ? 1 : 0,
    priceMonthly,
    priceYearly,
    currency: (text(input.currency, 6) || "XOF").toUpperCase(),
    priceLabel,
    priceCaption: text(input.priceCaption, 80),
    maxEmployees: optionalCount(input.maxEmployees),
    featuresJson: JSON.stringify(features),
    ctaLabel: text(input.ctaLabel, 40),
    ctaUrl,
    status,
  };
}

async function requirePlan(id) {
  const plan = toPlan(await one(`${SELECT_PLAN} WHERE id = ?`, [id]));
  if (!plan) throw httpError(404, "Offre introuvable");
  return plan;
}

/** Toutes les offres (brouillons compris), pour l'espace super-admin. */
export async function listPricingPlans() {
  const rows = await many(`${SELECT_PLAN} ORDER BY sort_order ASC, id ASC`);
  return rows.map(toPlan);
}

/** Offres publiées, pour la page publique. */
export async function listPublishedPricingPlans() {
  const rows = await many(
    `${SELECT_PLAN} WHERE status = 'published' ORDER BY sort_order ASC, id ASC`,
  );
  return rows.map(({ status: _status, createdAt: _c, updatedAt: _u, ...plan }) => toPlan(plan));
}

export async function createPricingPlan(input, audit = {}) {
  const data = normalizePlanInput(input);
  const count = await one(
    `SELECT COUNT(*) AS n, MAX(sort_order) AS "maxOrder" FROM pricing_plans`,
  );
  if (Number(count?.n) >= MAX_PLANS) {
    throw httpError(400, `Maximum ${MAX_PLANS} offres`);
  }
  const sortOrder = (Number(count?.maxOrder) || 0) + 1;
  const { id } = await run(
    `INSERT INTO pricing_plans
       (name, tagline, badge, highlighted, price_monthly, price_yearly, currency,
        price_label, price_caption, max_employees, features_json, cta_label, cta_url,
        status, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.name,
      data.tagline,
      data.badge,
      data.highlighted,
      data.priceMonthly,
      data.priceYearly,
      data.currency,
      data.priceLabel,
      data.priceCaption,
      data.maxEmployees,
      data.featuresJson,
      data.ctaLabel,
      data.ctaUrl,
      data.status,
      sortOrder,
    ],
  );
  await logActivity({
    type: "pricing_plan_created",
    label: "Offre créée",
    detail: `${data.name}${data.status === "published" ? " (publiée)" : " (brouillon)"}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return requirePlan(id);
}

export async function updatePricingPlan(id, input, audit = {}) {
  const previous = await requirePlan(id);
  const data = normalizePlanInput(input);
  await run(
    `UPDATE pricing_plans
     SET name = ?, tagline = ?, badge = ?, highlighted = ?, price_monthly = ?, price_yearly = ?,
         currency = ?, price_label = ?, price_caption = ?, max_employees = ?, features_json = ?,
         cta_label = ?, cta_url = ?, status = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      data.name,
      data.tagline,
      data.badge,
      data.highlighted,
      data.priceMonthly,
      data.priceYearly,
      data.currency,
      data.priceLabel,
      data.priceCaption,
      data.maxEmployees,
      data.featuresJson,
      data.ctaLabel,
      data.ctaUrl,
      data.status,
      previous.id,
    ],
  );
  const statusChange =
    previous.status !== data.status
      ? data.status === "published"
        ? " — publiée"
        : " — retirée de la page publique"
      : "";
  await logActivity({
    type: "pricing_plan_updated",
    label: "Offre modifiée",
    detail: `${data.name}${statusChange}`,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return requirePlan(previous.id);
}

export async function deletePricingPlan(id, audit = {}) {
  const plan = await requirePlan(id);
  await run("DELETE FROM pricing_plans WHERE id = ?", [plan.id]);
  await logActivity({
    type: "pricing_plan_deleted",
    label: "Offre supprimée",
    detail: plan.name,
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return { deleted: true };
}

/** Réordonne les offres : `ids` dans l'ordre d'affichage voulu (toutes les offres). */
export async function reorderPricingPlans(ids, audit = {}) {
  const wanted = (Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger);
  const existing = (await many("SELECT id FROM pricing_plans")).map((row) => Number(row.id));
  const sameSet =
    wanted.length === existing.length &&
    new Set(wanted).size === wanted.length &&
    wanted.every((id) => existing.includes(id));
  if (!sameSet) throw httpError(400, "Liste d'offres incomplète ou invalide");

  await tx(async (db) => {
    for (const [index, id] of wanted.entries()) {
      await db.run("UPDATE pricing_plans SET sort_order = ? WHERE id = ?", [index + 1, id]);
    }
  });
  await logActivity({
    type: "pricing_plans_reordered",
    label: "Ordre des offres modifié",
    actorId: audit.actorId,
    actorName: audit.actorName,
    ipAddress: audit.ipAddress,
  });
  return listPricingPlans();
}
