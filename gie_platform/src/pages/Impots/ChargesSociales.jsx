import React from "react";
import ImpotsPaieView from "./ImpotsPaieView";

export default function ChargesSociales() {
  return (
    <ImpotsPaieView
      part="patronal"
      titre="Charges sociales"
      description="Parts employeur calculées sur les bulletins de paie : cotisations sociales et impôts à la charge de l’entreprise, selon les rubriques du pays configurées dans Paramètres › Configurations fiscales."
      libelleTotal="Charges patronales de l’année"
    />
  );
}
