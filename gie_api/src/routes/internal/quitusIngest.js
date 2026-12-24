/**
 * Ingest Quitus → GIE : crée une demande « En examen » pour le SA GIE.
 * Auth : header X-Gie-Quitus-Ingest-Secret = QUITUS_INGEST_SECRET.
 */

import { Router } from "express";
import { config } from "../../config.js";
import { createApplicationFromQuitus } from "../../services/applicationsService.js";
import { creerEntiteAutoApprouvee, emailDisponibleGie } from "../../services/quitusAutoApproveService.js";
import {
  archiveCompaniesByQuitusIds,
  getCompanyQuitusLink,
  setCompanyQuitusLink,
  unlinkCompaniesByQuitusId,
} from "../../services/companiesService.js";

const router = Router();
const HEADER = "x-gie-quitus-ingest-secret";

function requireIngestSecret(req, res, next) {
  const expected = config.quitusIngestSecret;
  if (!expected) {
    return res.status(503).json({
      message: "Ingest Quitus désactivé (QUITUS_INGEST_SECRET manquant)",
    });
  }
  const provided = String(req.get(HEADER) || "").trim();
  if (!provided || provided !== expected) {
    return res.status(401).json({ message: "Secret ingest invalide" });
  }
  return next();
}

/**
 * @openapi
 * /api/internal/quitus/applications:
 *   post:
 *     tags: [Interne]
 *     summary: Créer une demande GIE depuis une approbation Quitus
 *     parameters:
 *       - in: header
 *         name: X-Gie-Quitus-Ingest-Secret
 *         required: true
 *         schema: { type: string }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [quitusSocieteId, companyName, contactEmail, contactName]
 *     responses:
 *       201:
 *         description: Demande créée
 *       200:
 *         description: Demande déjà connue (idempotent)
 */
router.post("/applications", requireIngestSecret, async (req, res) => {
  try {
    // Mère / filiale créée côté Quitus : créée tout de suite sous son parent, sans file « En examen ».
    if (req.body?.autoApprove === true) {
      const result = await creerEntiteAutoApprouvee(req.body || {}, {
        actorName: "Quitus",
        ipAddress: req.ip,
      });
      return res.status(result.etat === "creee" ? 201 : 200).json(result);
    }
    const result = await createApplicationFromQuitus(req.body || {}, {
      actorName: "Quitus",
      ipAddress: req.ip,
    });
    return res.status(result.created ? 201 : 200).json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message, code: err.code || null });
  }
});

/**
 * Quitus → GIE : vérification préalable avant de créer une mère / filiale côté Quitus.
 * Lecture seule. `disponible: false` = e-mail déjà lié à une autre entreprise GIE.
 */
router.get("/email-disponible", requireIngestSecret, async (req, res) => {
  try {
    const email = String(req.query?.email || "").trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ message: "email requis" });
    }
    const disponible = await emailDisponibleGie(email);
    return res.json({ email, disponible });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * Société(s) supprimée(s) côté Quitus : rien n'est supprimé dans GIE.
 * Les entités reliées perdent l'offre Quitus (et Finances) ; leurs admins, ceux du siège
 * et les super-admins sont notifiés. Quitus envoie la mère et ses filiales en une fois.
 */
router.post("/companies/archive", requireIngestSecret, async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.quitusSocieteIds)
      ? req.body.quitusSocieteIds
      : [req.body?.quitusSocieteId].filter(Boolean);
    const result = await archiveCompaniesByQuitusIds(ids, {
      reason: String(req.body?.reason || "archived_on_quitus"),
      actorName: "Quitus",
      ipAddress: req.ip,
    });
    return res.json(result);
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * Quitus → GIE : relie l'entreprise GIE à la société Quitus créée à l'approbation d'une demande « Quitus + GIE ».
 * Idempotent : un lien identique répond `deja_relie`. Un lien différent répond 409,
 * sauf `remplacer: true` (correction super-admin Quitus) : l'ancien lien est écrasé et
 * les autres entreprises GIE reliées à cette société Quitus sont déliées.
 */
router.post("/companies/link", requireIngestSecret, async (req, res) => {
  try {
    const gieCompanyId = Number(req.body?.gieCompanyId);
    const quitusSocieteId = String(req.body?.quitusSocieteId || "").trim();
    const remplacer = req.body?.remplacer === true;
    if (!Number.isInteger(gieCompanyId) || gieCompanyId <= 0 || !quitusSocieteId) {
      return res.status(400).json({ message: "gieCompanyId et quitusSocieteId sont requis" });
    }

    const actuel = await getCompanyQuitusLink(gieCompanyId);
    if (actuel.societeId && String(actuel.societeId) === quitusSocieteId) {
      return res.json({ etat: "deja_relie", gieCompanyId });
    }
    if (actuel.societeId && !remplacer) {
      return res.status(409).json({
        message: "Cette entreprise GIE est déjà reliée à une autre société Quitus",
      });
    }

    const audit = { actorName: "Quitus", ipAddress: req.ip };
    if (remplacer) {
      await unlinkCompaniesByQuitusId(quitusSocieteId, audit);
    }

    const companyName = String(req.body?.companyName || "").trim();
    await setCompanyQuitusLink(
      gieCompanyId,
      {
        societeId: quitusSocieteId,
        legalName: companyName,
        countryCode: String(req.body?.countryCode || "").trim(),
        groupeLibelle: companyName,
      },
      audit,
    );
    return res.status(201).json({ etat: "relie", gieCompanyId });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/**
 * Quitus → GIE : retire le lien des entreprises GIE reliées à cette société Quitus
 * (correction super-admin Quitus). Idempotent : aucune entreprise reliée répond 200 avec une liste vide.
 */
router.post("/companies/unlink", requireIngestSecret, async (req, res) => {
  try {
    const quitusSocieteId = String(req.body?.quitusSocieteId || "").trim();
    if (!quitusSocieteId) {
      return res.status(400).json({ message: "quitusSocieteId est requis" });
    }
    const deliees = await unlinkCompaniesByQuitusId(quitusSocieteId, {
      actorName: "Quitus",
      ipAddress: req.ip,
    });
    return res.json({ etat: "delie", gieCompanyIds: deliees });
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
