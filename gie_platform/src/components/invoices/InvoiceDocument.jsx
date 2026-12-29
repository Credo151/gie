import React from "react";
import { InvoiceQrBlock } from "./InvoiceQrBlock";
import "../../styles/invoice-document.css";

function PartyBlock({ party, title }) {
  return (
    <div className="inv-doc__party">
      {title ? <h3 className="inv-doc__party-title">{title}</h3> : null}
      <p className="inv-doc__party-name">{party.name}</p>
      {party.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {party.contacts.map((c) => (
        <p key={c.label}>
          {c.label} : {c.value}
        </p>
      ))}
    </div>
  );
}

/** Facture à l'écran. `doc` : résultat de buildInvoiceDocument (utils/invoiceDocument.js). */
export function InvoiceDocument({ doc }) {
  return (
    <article className="inv-doc" aria-label="Facture">
      <div className="inv-doc__band">Facture</div>

      <section className="inv-doc__head">
        <div className="inv-doc__parties">
          {doc.logoUrl ? (
            <img
              className="inv-doc__logo"
              src={doc.logoUrl}
              alt={`Logo ${doc.emitter.name}`}
            />
          ) : null}
          <PartyBlock party={doc.emitter} />
          <PartyBlock party={doc.client} title="Facturé à," />
        </div>

        <div className="inv-doc__meta">
          <InvoiceQrBlock
            variant="dgi"
            url={doc.dgi.url}
            size={76}
            caption="Vérification DGI"
            reference={doc.dgi.ref}
            className="inv-doc__qr inv-doc__qr--dgi"
          />
          <table className="inv-doc__details">
            <tbody>
              {doc.details.map((d) => (
                <tr key={d.label}>
                  <th scope="row">{d.label}</th>
                  <td>{d.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="inv-doc__table-wrap">
        <table className="inv-doc__lines">
          <thead>
            <tr>
              <th>Produit</th>
              <th>Description</th>
              <th>Prix unitaire</th>
              <th>Qté</th>
              <th>Taxe</th>
              <th>Montant HT</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((line) => (
              <tr key={line.id}>
                <td>{line.produit}</td>
                <td className="inv-doc__desc">{line.description}</td>
                <td className="is-num">{line.prix}</td>
                <td className="is-center">{line.quantite}</td>
                <td className="is-center">{line.taxe}</td>
                <td className="is-num">{line.montant}</td>
              </tr>
            ))}
          </tbody>
          <tbody className="inv-doc__totals">
            {doc.totals.map((total, index) => (
              <tr key={total.label} className={total.strong ? "is-strong" : ""}>
                {index === 0 ? (
                  <td
                    colSpan={2}
                    rowSpan={doc.totals.length}
                    className="inv-doc__totals-spacer"
                  />
                ) : null}
                <td colSpan={3} className="inv-doc__total-label">
                  {total.label}
                </td>
                <td className="inv-doc__total-value">{total.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section className="inv-doc__pay">
        <div className="inv-doc__pay-info">
          <h3>Coordonnées de paiement</h3>
          {doc.payment.map((p) => (
            <p key={`${p.label}-${p.value}`}>
              {p.label ? <span>{p.label} : </span> : null}
              {p.value}
            </p>
          ))}
        </div>
        <InvoiceQrBlock
          variant="payment"
          url={doc.publicUrl}
          size={110}
          caption="Scanner pour payer"
          className="inv-doc__qr"
        />
      </section>

      <p className="inv-doc__notice">{doc.notice}</p>
      {doc.note ? (
        <p className="inv-doc__note">
          <strong>Note :</strong> {doc.note}
        </p>
      ) : null}

      <section className="inv-doc__terms">
        <h3>Conditions</h3>
        {doc.terms.map((term) => (
          <p key={term}>{term}</p>
        ))}
        {doc.mentions ? <p className="inv-doc__mentions">{doc.mentions}</p> : null}
      </section>

      {doc.logoUrl ? (
        <img className="inv-doc__watermark" src={doc.logoUrl} alt="" aria-hidden="true" />
      ) : null}
    </article>
  );
}
