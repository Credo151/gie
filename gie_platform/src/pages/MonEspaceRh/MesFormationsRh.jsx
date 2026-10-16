import React from "react";
import ComingSoonNotice from "../../components/ui/ComingSoonNotice";

export default function MesFormationsRh() {
  return (
    <div className="employee-page">
      <header className="employee-page__head">
        <div>
          <h1>Mes formations</h1>
        </div>
      </header>
      <ComingSoonNotice title="Vos formations arrivent bientôt">
        <p>
          Vous pourrez bientôt consulter vos formations et en demander de
          nouvelles depuis votre espace.
        </p>
      </ComingSoonNotice>
    </div>
  );
}
