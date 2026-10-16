import { Router } from "express";
import {
  confirmPaiementByToken,
  getFactureByPayToken,
} from "../../services/facturesService.js";
import { clientIpFromRequest } from "../../utils/requestMeta.js";

const router = Router();

function publicView(facture) {
  const { confirmation: _confirmation, ...paiement } = facture.paiement || {};
  return {
    id: facture.id,
    facture: facture.facture,
    client: facture.client,
    total: facture.total,
    statut: facture.statut,
    paiement,
  };
}

router.get("/paiement/:token", async (req, res) => {
  const facture = await getFactureByPayToken(req.params.token);
  if (!facture) {
    return res.status(404).json({ message: "Lien de paiement introuvable" });
  }
  return res.json(publicView(facture));
});

router.post("/paiement/:token/confirmer", async (req, res) => {
  try {
    const facture = await confirmPaiementByToken(req.params.token, {
      ipAddress: clientIpFromRequest(req),
    });
    return res.json(publicView(facture));
  } catch (err) {
    return res.status(err.status || 500).json({ message: err.message });
  }
});

export default router;
