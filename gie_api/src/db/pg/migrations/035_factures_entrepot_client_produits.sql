-- Factures : entrepôt et coordonnées du client figés à l'émission.
ALTER TABLE factures ADD COLUMN IF NOT EXISTS entrepot_id TEXT;
ALTER TABLE factures ADD COLUMN IF NOT EXISTS entrepot_nom TEXT;
ALTER TABLE factures ADD COLUMN IF NOT EXISTS client_snapshot_json TEXT;

-- Lignes de facture : produit du catalogue (facultatif, texte libre toujours possible).
ALTER TABLE facture_lignes ADD COLUMN IF NOT EXISTS produit_id INTEGER;
CREATE INDEX IF NOT EXISTS idx_facture_lignes_produit
  ON facture_lignes (company_id, produit_id)
  WHERE produit_id IS NOT NULL;

-- Configuration des paiements de l'entreprise (modes, comptes, conditions, sécurité).
ALTER TABLE company_settings ADD COLUMN IF NOT EXISTS paiement_json TEXT;
