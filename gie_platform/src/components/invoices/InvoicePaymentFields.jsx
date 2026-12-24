import React, { useEffect } from "react";
import { compteReference } from "../../constants/comptesBancaires";
import {
  CANAL_MODE,
  CANAL_PASSERELLE,
  CAT_BANCAIRE,
  CAT_CHEQUE,
  CAT_ESPECES,
  CAT_MOBILE,
  PASSERELLE_HEBERGEE,
  PASSERELLE_INTEGREE,
  activePaiementItems,
  modeCategorie,
  modeDisplayName,
} from "../../utils/invoicePayment";

export default function InvoicePaymentFields({
  config,
  dateFacture,
  onDateFacture,
  dateEcheance,
  onDateEcheance,
  conditionId,
  onConditionId,
  canalKind,
  onCanalKind,
  modeId,
  onModeId,
  passerelleId,
  onPasserelleId,
  compteId,
  onCompteId,
  afficherCompte,
  onAfficherCompte,
}) {
  const conditions = activePaiementItems(config?.conditions);
  const modes = activePaiementItems(config?.modes);
  const passerelles = activePaiementItems(config?.passerelles);
  const comptes = activePaiementItems(config?.comptes);
  const selectedMode = modes.find((item) => String(item.id) === String(modeId));
  const selectedGw = passerelles.find((item) => String(item.id) === String(passerelleId));
  const categorie = modeCategorie(selectedMode);

  const firstCompteId = comptes[0]?.id || "";

  useEffect(() => {
    if (categorie !== CAT_CHEQUE || compteId || !firstCompteId) return;
    onCompteId(firstCompteId);
    onAfficherCompte(true);
  }, [categorie, compteId, firstCompteId, onCompteId, onAfficherCompte]);

  const selectCanal = (kind) => {
    onCanalKind(kind);
    if (kind === CANAL_PASSERELLE) {
      onPasserelleId(passerelles[0]?.id || "");
    } else {
      onPasserelleId("");
    }
    if (kind !== CANAL_MODE) {
      onModeId("");
      onCompteId("");
    }
  };

  const selectMode = (id) => {
    onModeId(id);
    const next = modes.find((item) => String(item.id) === String(id));
    const cat = modeCategorie(next);
    if (cat !== CAT_BANCAIRE && cat !== CAT_CHEQUE) {
      onCompteId("");
      return;
    }
    if (cat === CAT_CHEQUE) {
      onCompteId(comptes[0]?.id || "");
      onAfficherCompte(true);
    }
  };

  return (
    <section className="nouvelle-facture-paiement" aria-label="Règlement">
      <h3 className="nouvelle-facture-paiement__title">Règlement</h3>
      <p className="nouvelle-facture-paiement__hint">
        Choisissez un mode de paiement ou KPPAY. Les informations à faire figurer
        sur la facture s’affichent ensuite.
      </p>

      <div className="nouvelle-facture-paiement__dates-grid">
        {onDateFacture ? (
          <label className="nouvelle-facture-paiement__field">
            <span>Date de facture</span>
            <input
              type="date"
              className="crm-input"
              value={dateFacture || ""}
              onChange={(e) => onDateFacture(e.target.value)}
            />
          </label>
        ) : null}

        <label className="nouvelle-facture-paiement__field">
          <span>Condition de paiement</span>
          <select
            className="crm-select"
            value={conditionId}
            onChange={(e) => onConditionId(e.target.value)}
          >
            <option value="">Aucune</option>
            {conditions.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nom}
                {item.delai ? ` — ${item.delai}` : ""}
              </option>
            ))}
          </select>
        </label>

        {onDateEcheance ? (
          <label className="nouvelle-facture-paiement__field">
            <span>Date d’échéance</span>
            <input
              type="date"
              className="crm-input"
              min={dateFacture || undefined}
              value={dateEcheance || ""}
              onChange={(e) => onDateEcheance(e.target.value)}
            />
          </label>
        ) : null}
      </div>

      <div className="nouvelle-facture-paiement__canaux" role="radiogroup" aria-label="Canal de règlement">
        <button
          type="button"
          className={`nouvelle-facture-paiement__canal${canalKind === CANAL_MODE ? " is-active" : ""}`}
          onClick={() => selectCanal(CANAL_MODE)}
          aria-pressed={canalKind === CANAL_MODE}
        >
          <strong>Mode de paiement</strong>
          <span>Espèces, virement, chèque ou Mobile Money</span>
        </button>
        <button
          type="button"
          className={`nouvelle-facture-paiement__canal${canalKind === CANAL_PASSERELLE ? " is-active" : ""}`}
          onClick={() => selectCanal(CANAL_PASSERELLE)}
          aria-pressed={canalKind === CANAL_PASSERELLE}
        >
          <strong>KPPAY</strong>
          <span>Paiement en ligne via la passerelle GIE</span>
        </button>
      </div>

      {canalKind === CANAL_MODE ? (
        <>
          <label className="nouvelle-facture-paiement__field">
            <span>Mode</span>
            <select
              className="crm-select"
              value={modeId}
              onChange={(e) => selectMode(e.target.value)}
            >
              <option value="">Choisir un mode</option>
              {modes.map((item) => (
                <option key={item.id} value={item.id}>
                  {modeDisplayName(item)}
                </option>
              ))}
            </select>
          </label>

          {categorie === CAT_BANCAIRE ? (
            <div className="nouvelle-facture-paiement__details">
              <label className="nouvelle-facture-paiement__field">
                <span>Compte bancaire</span>
                <select
                  className="crm-select"
                  value={compteId}
                  onChange={(e) => onCompteId(e.target.value)}
                >
                  <option value="">Choisir un compte</option>
                  {comptes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.banque}
                      {item.titulaire ? ` — ${item.titulaire}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {compteId ? (
                <>
                  <p className="nouvelle-facture-paiement__preview">
                    {compteReference(
                      comptes.find((item) => String(item.id) === String(compteId)),
                    ) || "—"}
                  </p>
                  <label className="nouvelle-facture-paiement__check">
                    <input
                      type="checkbox"
                      checked={afficherCompte}
                      onChange={(e) => onAfficherCompte(e.target.checked)}
                    />
                    <span>Afficher le N° de compte / IBAN sur la facture</span>
                  </label>
                </>
              ) : (
                <small>Le numéro du compte choisi apparaîtra sur la facture.</small>
              )}
            </div>
          ) : null}

          {categorie === CAT_MOBILE ? (
            <div className="nouvelle-facture-paiement__details">
              <p className="nouvelle-facture-paiement__details-title">
                Numéro {selectedMode?.operateur || "Mobile Money"}
              </p>
              <p className="nouvelle-facture-paiement__preview">
                {selectedMode?.numero || "Aucun numéro configuré pour cet opérateur."}
              </p>
              <small>
                Ce numéro est celui indiqué dans Paramètres → Configurations Paiements.
              </small>
            </div>
          ) : null}

          {categorie === CAT_CHEQUE ? (
            <div className="nouvelle-facture-paiement__details">
              <p className="nouvelle-facture-paiement__details-title">Chèque à libeller</p>
              <p className="nouvelle-facture-paiement__preview">
                À l’ordre de {selectedMode?.ordre || "—"}
              </p>
              {selectedMode?.adresseCheque ? (
                <p className="nouvelle-facture-paiement__preview">
                  {selectedMode.adresseCheque}
                </p>
              ) : null}
              <label className="nouvelle-facture-paiement__field">
                <span>Compte de dépôt</span>
                <select
                  className="crm-select"
                  value={compteId}
                  onChange={(e) => onCompteId(e.target.value)}
                >
                  <option value="">Choisir un compte</option>
                  {comptes.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.banque}
                      {item.titulaire ? ` — ${item.titulaire}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {compteId ? (
                <>
                  <p className="nouvelle-facture-paiement__preview">
                    {(() => {
                      const c = comptes.find(
                        (item) => String(item.id) === String(compteId),
                      );
                      return c
                        ? `${c.banque || "Compte"} · ${compteReference(c) || "—"}`
                        : "—";
                    })()}
                  </p>
                  <small>
                    Le chèque sera versé sur ce compte. Le N° apparaît sur la
                    facture.
                  </small>
                </>
              ) : (
                <small>
                  Sélectionnez le compte sur lequel verser le montant du chèque.
                </small>
              )}
            </div>
          ) : null}

          {categorie === CAT_ESPECES ? (
            <div className="nouvelle-facture-paiement__details">
              <p className="nouvelle-facture-paiement__preview">
                Paiement en espèces, sans coordonnées bancaires ni lien en ligne.
              </p>
            </div>
          ) : null}

          {categorie && ![CAT_BANCAIRE, CAT_MOBILE, CAT_CHEQUE, CAT_ESPECES].includes(categorie) ? (
            <div className="nouvelle-facture-paiement__details">
              <p className="nouvelle-facture-paiement__preview">
                Le client règlera par {modeDisplayName(selectedMode)}.
              </p>
            </div>
          ) : null}

          {!modes.length ? (
            <p className="nouvelle-facture-paiement__empty">
              Aucun mode actif. Configurez-les dans Paramètres → Configurations Paiements.
            </p>
          ) : null}
        </>
      ) : null}

      {canalKind === CANAL_PASSERELLE ? (
        selectedGw ? (
          <div className="nouvelle-facture-paiement__details">
            <p className="nouvelle-facture-paiement__details-title">KPPAY</p>
            <p className="nouvelle-facture-paiement__preview">
              {selectedGw.hebergement === PASSERELLE_HEBERGEE
                ? PASSERELLE_HEBERGEE
                : PASSERELLE_INTEGREE}
              {selectedGw.devises ? ` · ${selectedGw.devises}` : ""}
            </p>
            <small>
              {selectedGw.hebergement === PASSERELLE_HEBERGEE
                ? "Hébergée : le client paie sur la page KPPAY via le lien envoyé."
                : "Intégrée : le client paie depuis le lien GIE, sans quitter le parcours facture."}
            </small>
          </div>
        ) : (
          <p className="nouvelle-facture-paiement__empty">
            KPPAY n’est pas activée. Contactez l’administration GIE.
          </p>
        )
      ) : null}
    </section>
  );
}
