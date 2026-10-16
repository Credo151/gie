import {
  EyeIcon,
  EditIcon,
  RefreshIcon,
  XIcon,
  DownloadIcon,
  PrinterIcon,
  CoinsIcon,
  MailIcon,
  PhoneIcon,
  TrashIcon,
} from "../InvoiceActionIcons";

/**
 * Configuration des actions disponibles pour une facture (liste, détail, etc.).
 * Libellés alignés sur la maquette menu ⋮.
 */
export const invoiceActions = [
  { id: "voir", icon: EyeIcon, label: "Voir la facture" },
  { id: "editer", icon: EditIcon, label: "Editer la facture" },
  { id: "changerStatut", icon: RefreshIcon, label: "Changer le statut" },
  { id: "annuler", icon: XIcon, label: "Annuler la facture" },
  { id: "telecharger", icon: DownloadIcon, label: "Télécharger facture" },
  { id: "imprimer", icon: PrinterIcon, label: "Imprimer la facture" },
  { id: "payer", icon: CoinsIcon, label: "Payer la facture" },
  { id: "relanceMail", icon: MailIcon, label: "Faire une relance par mail" },
  { id: "relanceSms", icon: PhoneIcon, label: "Faire une relance par SMS" },
  { id: "supprimer", icon: TrashIcon, label: "Supprimer la facture", variant: "danger" },
];
