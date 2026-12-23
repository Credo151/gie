import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "../components/navigation/BrandLogo";
import PricingSection from "../components/features/pricing/PricingSection";
import { LOGIN_ENTRY, REGISTER } from "../constants/routes";
import "../styles/accueil.css";

/** Page publique des tarifs : les offres sont gérées dans l'espace super-admin « Offres & tarifs ». */
export default function Tarifs() {
  useEffect(() => {
    document.title = "Tarifs — GIE";
    document.documentElement.lang = "fr";
  }, []);

  return (
    <div className="accueil-page">
      <header className="accueil-header">
        <div className="accueil-shell accueil-header__inner">
          <Link to={LOGIN_ENTRY} className="accueil-header__brand">
            <BrandLogo />
          </Link>
          <div className="flex items-center gap-2">
            <Link to={LOGIN_ENTRY} className="accueil-btn accueil-btn--ghost">
              Se connecter
            </Link>
            <Link to={REGISTER} className="accueil-btn accueil-btn--primary">
              S'enregistrer
            </Link>
          </div>
        </div>
      </header>

      <main id="contenu" className="accueil-shell py-14">
        <div className="mx-auto mb-10 max-w-[640px] text-center">
          <p className="lp-kicker">Tarifs</p>
          <h1 className="m-0 text-[clamp(30px,4vw,42px)]! font-bold leading-[1.15]! text-[#1A2630]">
            Une offre adaptée à chaque entreprise
          </h1>
          <p className="m-0 mt-3 text-base leading-relaxed text-[#4A5A66]">
            Choisissez l'offre qui correspond à votre organisation. Vous pourrez en changer à
            mesure que votre entreprise grandit.
          </p>
        </div>

        <PricingSection
          emptyFallback={
            <div className="mx-auto max-w-[520px] rounded-xl border border-[#DCE8ED] bg-white px-6 py-8 text-center">
              <p className="m-0 text-base font-semibold text-[#263746]">
                Nos offres seront bientôt disponibles ici.
              </p>
              <p className="m-0 mt-2 text-sm text-[#4A5A66]">
                En attendant, enregistrez votre entreprise : l'équipe GIE vous recontacte avec une
                proposition adaptée.
              </p>
              <Link to={REGISTER} className="accueil-btn accueil-btn--primary mt-5">
                S'enregistrer
              </Link>
            </div>
          }
        />
      </main>
    </div>
  );
}
