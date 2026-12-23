import React, { useEffect, useState } from "react";
import {
  COMPANY_LOGO_EVENT,
  getCompanyBrand,
} from "../../services/companyBrand";
import kpLogo from "../../assets/kp-logo.png";
import { useLanguage } from "../../i18n/LanguageContext";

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
  const { t } = useLanguage();
  const [brand, setBrand] = useState({ logoUrl: null, companyName: "" });

  useEffect(() => {
    if (!preferCompanyLogo) return undefined;

    let cancelled = false;
    getCompanyBrand().then((next) => {
      if (!cancelled) setBrand(next);
    });

    const sync = (event) => {
      const detail = event?.detail;
      if (detail && typeof detail === "object") {
        setBrand({
          logoUrl: detail.logoUrl || null,
          companyName: detail.companyName || "",
        });
        return;
      }
      getCompanyBrand({ force: true }).then((next) => {
        if (!cancelled) setBrand(next);
      });
    };

    window.addEventListener(COMPANY_LOGO_EVENT, sync);
    return () => {
      cancelled = true;
      window.removeEventListener(COMPANY_LOGO_EVENT, sync);
    };
  }, [preferCompanyLogo]);

  const logoUrl = preferCompanyLogo ? brand.logoUrl : null;
  const alt = brand.companyName
    ? `Logo ${brand.companyName}`
    : "Logo entreprise";

  return (
    <div
      className={`brand-logo${logoUrl ? " brand-logo--wide" : ""} ${className}`.trim()}
    >
      {logoUrl ? (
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
      {!compact && !logoUrl ? (
        <div className={`brand-logo__text ${titleClassName}`.trim()}>
          <span className="brand-logo__line">{t("brand.line1")}</span>
          <span className="brand-logo__line">{t("brand.line2")}</span>
        </div>
      ) : null}
    </div>
  );
}
