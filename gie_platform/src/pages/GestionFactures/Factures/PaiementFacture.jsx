import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  confirmFacturePaiement,
  getFacturePaiementPublic,
  startPaiementSession,
} from "../../../services/factureService";
import { formatCompteNumero, PASSERELLE_HEBERGEE } from "../../../utils/invoicePayment";
import "../../../styles/paiement-facture.css";

const POLL_MS = 3000;
const MAX_POLLS = 10;

export default function PaiementFacture() {
  const { token } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ loading: true, error: "", facture: null });
  const [paying, setPaying] = useState(false);
  const [done, setDone] = useState(false);
  const [reference, setReference] = useState("");

  const sessionId = searchParams.get("session") || "";
  const cancelled = ["cancel", "cancelled", "error", "failed"].includes(
    String(searchParams.get("result") || searchParams.get("status") || "").toLowerCase(),
  );

  const [polls, setPolls] = useState(0);

  const applyFacture = (facture) => {
    setState({ loading: false, error: "", facture });
    if (
      Number(facture.solde) <= 0.009 ||
      facture.statut === "Payé" ||
      facture.statut === "Créditée"
    ) {
      setDone(true);
    }
  };

  useEffect(() => {
    let cancelledLoad = false;
    setState({ loading: true, error: "", facture: null });
    getFacturePaiementPublic(token, cancelled ? "" : sessionId)
      .then((facture) => {
        if (cancelledLoad) return;
        if (!facture) {
          setState({ loading: false, error: "Lien de paiement introuvable.", facture: null });
          return;
        }
        applyFacture(facture);
      })
      .catch((err) => {
        if (cancelledLoad) return;
        setState({
          loading: false,
          error: err?.message || "Impossible de charger cette facture.",
          facture: null,
        });
      });
    return () => {
      cancelledLoad = true;
    };
  }, [token, sessionId, cancelled]);

  const sessionStatut = state.facture?.sessionStatut || "";
  const waitingGateway = Boolean(sessionId) && !cancelled && sessionStatut === "en_attente" && !done;

  /* La passerelle confirme par webhook : on relit l'état quelques fois après le retour. */
  useEffect(() => {
    if (!waitingGateway || polls >= MAX_POLLS) return undefined;
    const timer = setTimeout(() => {
      getFacturePaiementPublic(token, sessionId)
        .then((facture) => {
          if (facture) applyFacture(facture);
        })
        .catch(() => {})
        .finally(() => setPolls((n) => n + 1));
    }, POLL_MS);
    return () => clearTimeout(timer);
  }, [waitingGateway, polls, token, sessionId]);

  const paiement = state.facture?.paiement || {};
  const hosted = paiement.passerelleType === PASSERELLE_HEBERGEE;
  const solde = Number(state.facture?.solde);
  const ouvert = !Number.isFinite(solde) || solde > 0.009;
  const enVerification = Boolean(state.facture?.enVerification) && !done;

  const notice = useMemo(() => {
    if (cancelled) return "Le paiement a été annulé. Vous pouvez le reprendre.";
    if (waitingGateway) {
      return `Paiement en cours de confirmation par ${paiement.passerelleNom || "la passerelle"}. Cette page se met à jour automatiquement.`;
    }
    if (sessionStatut === "litige") {
      return "Votre paiement a été reçu et doit être vérifié par l'émetteur de la facture.";
    }
    if (sessionStatut === "échoué") return "Le paiement n'a pas abouti. Vous pouvez le reprendre.";
    if (enVerification) {
      return "Votre paiement a été déclaré. Il sera pris en compte après vérification par l'émetteur de la facture.";
    }
    if (!paiement.passerelleNom && !paiement.modeNom) {
      return "Indiquez la référence du règlement (virement, reçu ou transaction).";
    }
    if (hosted) {
      return `Vous allez être redirigé vers ${paiement.passerelleNom}. Le règlement est enregistré dès sa confirmation par la passerelle.`;
    }
    return `Réglez ${paiement.modeNom || paiement.passerelleNom}, puis saisissez la référence reçue.`;
  }, [
    cancelled,
    waitingGateway,
    sessionStatut,
    enVerification,
    hosted,
    paiement.modeNom,
    paiement.passerelleNom,
  ]);

  const formHidden = enVerification || waitingGateway || sessionStatut === "litige";

  const handlePay = async () => {
    if (paying || done) return;
    setPaying(true);
    setState((current) => ({ ...current, error: "" }));
    try {
      if (hosted) {
        const session = await startPaiementSession(token);
        window.location.assign(session.checkoutUrl);
        return;
      }
      if (reference.trim().length < 4) {
        setState((current) => ({
          ...current,
          error: "Indiquez la référence du paiement (4 caractères minimum).",
        }));
        setPaying(false);
        return;
      }
      const facture = await confirmFacturePaiement(token, { reference: reference.trim() });
      applyFacture(facture);
    } catch (err) {
      setState((current) => ({
        ...current,
        error: err?.message || "Paiement impossible.",
      }));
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
            <p className="pay-total">{state.facture.soldeAffiche || state.facture.total || "—"}</p>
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

            {done || !ouvert ? (
              <p className="pay-success">
                {state.facture.statut === "Créditée"
                  ? "Cette facture est soldée par un avoir."
                  : "Paiement enregistré. Merci."}
              </p>
            ) : formHidden ? null : (
              <>
                {hosted ? null : (
                  <label className="pay-field">
                    Référence du paiement
                    <input
                      className="pay-input"
                      value={reference}
                      placeholder="N° de transaction ou de reçu"
                      onChange={(event) => setReference(event.target.value)}
                    />
                  </label>
                )}
                <button
                  type="button"
                  className="pay-btn"
                  onClick={handlePay}
                  disabled={paying}
                >
                  {paying
                    ? "Traitement…"
                    : hosted
                      ? `Payer avec ${paiement.passerelleNom}`
                      : "Déclarer le paiement"}
                </button>
              </>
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
