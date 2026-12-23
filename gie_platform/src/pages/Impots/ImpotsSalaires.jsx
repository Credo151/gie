import React from "react";
import ImpotsPaieView from "./ImpotsPaieView";

export default function ImpotsSalaires() {
  return (
    <ImpotsPaieView
      part="salarial"
      titre="Impôts sur salaires"
      description="Montants retenus sur le salaire des employés (impôt sur le revenu et cotisations salariales) que l’entreprise doit reverser aux administrations, selon les rubriques configurées pour son pays."
      libelleTotal="Retenues à reverser sur l’année"
    />
  );
}
