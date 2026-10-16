import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  confirmFacturePaiement,
  getFacturePaiementPublic,
} from "../../../services/factureService";
import { formatCompteNumero, PASSERELLE_HEBERGEE } from "../../../utils/invoicePayment";
import "../../../styles/paiement-facture.css";

export default function PaiementFacture() {
  const { token } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, error: "", facture: null });
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setState({ loading: true, error: "", facture: null });
    getFacturePaiementPublic(token)
      .then((facture) => {
        if (cancelled) return;
        if (!facture) {
          setState({ loading: false, error: "Lien de paiement introuvable.", facture: null });
          return;
        }
        setState({ loading: false, error: "", facture });
        if (facture.statut === "Payé") setDone(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setState({
          loading: false,
          error: err?.message || "Impossible de charger cette facture.",
          facture: null,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const paiement = state.facture?.paiement || {};
  const hosted = paiement.passerelleType === PASSERELLE_HEBERGEE;

  const notice = useMemo(() => {
    if (!paiement.passerelleNom) return "";
    if (hosted) {
      return `Paiement hébergé via ${paiement.passerelleNom}. Validez pour confirmer le règlement de la facture.`;
    }
    return `Paiement intégré via ${paiement.passerelleNom}. Le règlement s’effectue ici, dans GIE.`;
  }, [hosted, paiement.passerelleNom]);

  const handlePay = async () => {
    if (paying || done) return;
    setPaying(true);
    try {
      await confirmFacturePaiement(token);
      setDone(true);
    } catch (err) {
      window.alert(err?.message || "Paiement impossible.");
    } finally {
      setPaying(false);
    }
  };

  return (
    <div className="pay-page">
      <div className="pay-card">
        <p className="pay-kicker">GIE Platform</p>
        <h1>Paiement de facture</h1>

        {state.loading ? <p>Chargement…</p> : null}
        {state.error ? <p className="pay-error">{state.error}</p> : null}

        {state.facture ? (
          <>
            <p className="pay-ref">
              Facture n° {state.facture.facture || state.facture.id}
            </p>
            <p className="pay-client">{state.facture.client || "—"}</p>
            <p className="pay-total">{state.facture.total || "—"}</p>
            {notice ? <p className="pay-notice">{notice}</p> : null}

            {paiement.afficherCompte && paiement.compteNumero ? (
              <div className="pay-bank">
                <strong>Virement bancaire</strong>
                <p>
                  {paiement.compteBanque}
                  {paiement.compteTitulaire ? ` — ${paiement.compteTitulaire}` : ""}
                </p>
                <p className="pay-iban">
                  {formatCompteNumero(paiement.compteNumero, false)}
                </p>
              </div>
            ) : null}

            {done ? (
              <p className="pay-success">Paiement enregistré. Merci.</p>
            ) : paiement.passerelleNom ? (
              <button
                type="button"
                className="pay-btn"
                onClick={handlePay}
                disabled={paying}
              >
                {paying ? "Traitement…" : `Payer avec ${paiement.passerelleNom}`}
              </button>
            ) : (
              <p>Aucun moyen de paiement en ligne n’est associé à cette facture.</p>
            )}
          </>
        ) : null}

        <button type="button" className="pay-back" onClick={() => navigate("/login")}>
          Retour à la connexion
        </button>
      </div>
    </div>
  );
}
