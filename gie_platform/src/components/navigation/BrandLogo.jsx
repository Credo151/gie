import React, { useEffect, useState } from "react";
import {
  COMPANY_LOGO_EVENT,
  getCompanyBrand,
  peekCompanyBrand,
} from "../../services/companyBrand";
import kpLogo from "../../assets/kp-logo.png";

/**
 * Marque GIE (logo KP) ou logo entreprise si `preferCompanyLogo`
 * et qu'un logo est enregistré dans les paramètres.
 */
export default function BrandLogo({
  className = "",
  titleClassName = "",
  compact = false,
  preferCompanyLogo = false,
}) {
  const peeked = preferCompanyLogo ? peekCompanyBrand() : null;
  const [brand, setBrand] = useState(() =>
    peeked
      ? { logoUrl: peeked.logoUrl, companyName: peeked.companyName }
      : { logoUrl: null, companyName: "" },
  );
  const [brandReady, setBrandReady] = useState(
    () => !preferCompanyLogo || Boolean(peeked?.loaded),
  );

  useEffect(() => {
    if (!preferCompanyLogo) return undefined;

    let cancelled = false;
    getCompanyBrand().then((next) => {
      if (cancelled) return;
      setBrand(next);
      setBrandReady(true);
    });

    const sync = (event) => {
      const detail = event?.detail;
      if (detail && typeof detail === "object") {
        setBrand({
          logoUrl: detail.logoUrl || null,
          companyName: detail.companyName || "",
        });
        setBrandReady(true);
        return;
      }
      getCompanyBrand({ force: true }).then((next) => {
        if (cancelled) return;
        setBrand(next);
        setBrandReady(true);
      });
    };

    window.addEventListener(COMPANY_LOGO_EVENT, sync);
    return () => {
      cancelled = true;
      window.removeEventListener(COMPANY_LOGO_EVENT, sync);
    };
  }, [preferCompanyLogo]);

  const waitingForCompanyLogo = preferCompanyLogo && !brandReady;
  const logoUrl = preferCompanyLogo ? brand.logoUrl : null;
  const alt = brand.companyName
    ? `Logo ${brand.companyName}`
    : "Logo entreprise";

  return (
    <div
      className={`brand-logo${logoUrl || waitingForCompanyLogo ? " brand-logo--wide" : ""} ${className}`.trim()}
    >
      {waitingForCompanyLogo ? (
        <span
          className="brand-logo__mark logo-circle brand-logo__mark--image brand-logo__mark--pending"
          aria-hidden="true"
        />
      ) : logoUrl ? (
        <span
          className="brand-logo__mark logo-circle brand-logo__mark--image"
          aria-hidden={!brand.companyName}
        >
          <img className="brand-logo__img" src={logoUrl} alt={alt} />
        </span>
      ) : (
        <span className="brand-logo__mark brand-logo__mark--kp" aria-hidden="true">
          <img className="brand-logo__kp" src={kpLogo} alt="" />
        </span>
      )}
      {!compact && !logoUrl && !waitingForCompanyLogo ? (
        <div className={`brand-logo__text ${titleClassName}`.trim()}>
          <span className="brand-logo__line">GIE</span>
        </div>
      ) : null}
    </div>
  );
}
