import crypto from "node:crypto";
import { Router } from "express";
import { config } from "../../config.js";
import {
  applyPaymentWebhook,
  declarePaiementByToken,
  getPaiementPublicState,
  openHostedPaymentSession,
} from "../../services/facturesService.js";
const router = Router();

function publicView({ facture, enVerification, sessionStatut }) {
  const { confirmation: _confirmation, ...paiement } = facture.paiement || {};
  return {
    id: facture.id,
    facture: facture.facture,
    client: facture.client,
    total: facture.total,
    statut: facture.statut,
    solde: facture.solde,
    soldeAffiche: facture.soldeAffiche,
    devise: facture.devise,
    enVerification,
    sessionStatut,
    paiement,
  };
}

function validSignature(req, secret) {
  const received = String(req.get("X-Kppay-Signature") || "").trim().toLowerCase();
  if (!received || !req.rawBody) return false;
  const expected = crypto.createHmac("sha256", secret).update(req.rawBody).digest("hex");
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

router.post("/paiement/webhook/kppay", async (req, res) => {
  const secret = config.kppayWebhookSecret;
  if (!secret) return res.status(503).json({ message: "Webhook non configuré" });
  if (!validSignature(req, secret)) return res.status(401).json({ message: "Signature invalide" });
  try {
    return res.json(await applyPaymentWebhook(req.body || {}));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

router.get("/paiement/:token", async (req, res) => {
  const state = await getPaiementPublicState(req.params.token, req.query.session || "");
  if (!state) {
    return res.status(404).json({ message: "Lien de paiement introuvable" });
  }
  return res.json(publicView(state));
});

router.post("/paiement/:token/session", async (req, res) => {
  try {
    return res.status(201).json(await openHostedPaymentSession(req.params.token));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

/** Avec `sessionId` (retour de passerelle) : lecture seule. Sinon : déclaration à valider. */
router.post("/paiement/:token/confirmer", async (req, res) => {
  try {
    const sessionId = String(req.body?.sessionId || "");
    if (!sessionId) {
      await declarePaiementByToken(req.params.token, { reference: req.body?.reference || "" });
    }
    const state = await getPaiementPublicState(req.params.token, sessionId);
    if (!state) return res.status(404).json({ message: "Lien de paiement introuvable" });
    return res.json(publicView(state));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
