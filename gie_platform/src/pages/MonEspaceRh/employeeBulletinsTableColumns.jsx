import React from"react";
import { IconRhPaieDownload, IconRhPaieEye,
} from"../../components/icons/RhPaieIcons";
import { formatBulletinMoisLabel, formatBulletinPeriodeRange,
} from"../../services/paieService";
import { bulletinCurrency, formatCurrency } from "../../utils/currency"; /** * Colonnes tableau — bulletins de paie (portail employé). */
export function buildEmployeeBulletinsTableColumns({ onView, onDownload }) { return [ { key:"numero", header:"N°", align:"center", headerClassName:"rh-paie-col-numero", cellClassName:"rh-paie-col-numero", render: (_row, index) => index + 1, }, { key:"mois", header:"Mois", render: (row) => formatBulletinMoisLabel(row), }, { key:"periode", header:"Période", render: (row) => formatBulletinPeriodeRange(row), }, { key:"netAPayer", header:"Salaire net", render: (row) => formatCurrency(row.netAPayer, bulletinCurrency(row)), }, { key:"actions", header:"Actions", align:"center", headerClassName:"rh-paie-col-actions", cellClassName:"rh-paie-col-actions", render: (row) => ( <div className="rh-paie-row-actions"> <button type="button" className="rh-paie-action-btn" aria-label={`Visualiser le bulletin ${formatBulletinMoisLabel(row)}`} onClick={() => onView?.(row)} > <IconRhPaieEye /> </button> <button type="button" className="rh-paie-action-btn" aria-label={`Télécharger le bulletin ${formatBulletinMoisLabel(row)}`} onClick={() => onDownload?.(row)} > <IconRhPaieDownload /> </button> </div> ), }, ];
}
