import React, { useEffect } from "react";
import { Link } from "react-router-dom";
import BrandLogo from "../components/navigation/BrandLogo";
import { LOGIN_ENTRY, REGISTER } from "../constants/routes";
import "../styles/accueil.css";

/**
 * Page d'attente : la présentation complète de Quitus (fonctionnalités, offre,
 * tarifs) reste à rédiger. Elle est liée depuis l'inscription (module
 * Comptabilité) pour que le visiteur s'informe avant de payer.
 */
export default function PresentationQuitus() {
  useEffect(() => {
    document.title = "Quitus — GIE";
    document.documentElement.lang = "fr";
  }, []);

  return (
    <div className="accueil-page">
      <header className="accueil-header">
        <div className="accueil-shell accueil-header__inner">
          <Link to={LOGIN_ENTRY} className="accueil-header__brand">
            <BrandLogo />
          </Link>
        </div>
      </header>

      <main
        id="contenu"
        className="mx-auto flex w-full max-w-[640px] flex-col items-start gap-4 px-5 py-16 text-black"
      >
        <p className="text-xs font-bold uppercase tracking-[0.08em]">
          Comptabilité
        </p>
        <h1 className="m-0 text-[clamp(30px,4vw,40px)]! font-bold leading-[1.15]!">
          Quitus
        </h1>
        <p className="m-0 text-base leading-relaxed">
          Quitus est le logiciel comptable associé à GIE. Sa présentation
          complète arrive bientôt : fonctionnalités, offre et tarifs, pour que
          vous puissiez tout lire avant de vous engager.
        </p>
        <Link to={REGISTER} className="accueil-btn accueil-btn--primary mt-2">
          Retour à l'inscription
        </Link>
      </main>
    </div>
  );
}
