// src/router.jsx
import { Navigate, Route, Routes } from "react-router-dom";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import MainLayout from "./layouts/MainLayout";

// Gestion Produits
import GestionProduitsIndex from "./pages/GestionProduits/index";
import Produits from "./pages/GestionProduits/Produits";
import Transferts from "./pages/GestionProduits/Transferts";
import Categories from "./pages/GestionProduits/Categories";
import CategoryDetails from "./pages/GestionProduits/CategoryDetails";
import Entrepots from "./pages/GestionProduits/Entrepots";
import BonsDeCommande from "./pages/GestionProduits/BonsDeCommande";
import Rendement from "./pages/GestionProduits/Rendement";
import Fournisseurs from "./pages/GestionProduits/Fournisseurs";
import Etiquettes from "./pages/GestionProduits/Etiquettes";

// Gestion Factures
import GestionFacturesIndex from "./pages/GestionFactures/index";
import ListInvoices from "./pages/GestionFactures/Factures/ListInvoices";
import NewInvoice from "./pages/GestionFactures/Factures/NewInvoice";
import InvoicePreview from "./pages/GestionFactures/Factures/InvoicePreview";
import CodePromo from "./pages/GestionFactures/CodePromo";
import Abonnement from "./pages/GestionFactures/Abonnement";
import CreditNote from "./pages/GestionFactures/CreditNote";

// CRM
import CRMIndex from "./pages/CRM/index";
import NouveauClient from "./pages/CRM/NouveauClient";
import ListeClients from "./pages/CRM/ListeClients";
import DetailClient from "./pages/CRM/DetailClient";
import GroupesClients from "./pages/CRM/GroupesClients";
import DetailGroupe from "./pages/CRM/DetailGroupe";
import TicketsAssistance from "./pages/CRM/TicketsAssistance";

// Administrations
import AdministrationsIndex from "./pages/Administrations/index";
import ClientsPartenaires from "./pages/Administrations/ClientsPartenaires";
import GestionContrats from "./pages/Administrations/GestionContrats";
import GestionDocumentsInternes from "./pages/Administrations/GestionDocumentsInternes";
import AgendasRendezVous from "./pages/Administrations/AgendasRendezVous";

// Paramètres
import ParametresIndex from "./pages/Parametres/index";
import Entreprise from "./pages/Parametres/Entreprise";
import ConfigurationsProduits from "./pages/Parametres/ConfigurationsProduits";
import ConfigurationsPaiements from "./pages/Parametres/ConfigurationsPaiements";
import ConfigurationsFiscales from "./pages/Parametres/ConfigurationsFiscales";

// Gestion projets
import ListeProjets from "./pages/GestionProjets/ListeProjets";
import ProjetTableau from "./pages/GestionProjets/ProjetTableau";

// Ressources Humaines
import RessourcesHumainesIndex from "./pages/RessourcesHumaines/index";
import RhSection from "./pages/RessourcesHumaines/RhSection";
import DocumentsRh from "./pages/RessourcesHumaines/DocumentsRh";
import TableauDeBordRh from "./pages/RessourcesHumaines/TableauDeBordRh";
import ListeEmployes from "./pages/RessourcesHumaines/ListeEmployes";
import NouvelEmploye from "./pages/RessourcesHumaines/NouvelEmploye";
import DetailEmploye from "./pages/RessourcesHumaines/DetailEmploye";
import ListeDepartements from "./pages/RessourcesHumaines/ListeDepartements";
import NouveauDepartement from "./pages/RessourcesHumaines/NouveauDepartement";
import DetailDepartement from "./pages/RessourcesHumaines/DetailDepartement";
import ListePaie from "./pages/RessourcesHumaines/ListePaie";
import ListePresences from "./pages/RessourcesHumaines/ListePresences";
import DetailPresence from "./pages/RessourcesHumaines/DetailPresence";
import ListeConges from "./pages/RessourcesHumaines/ListeConges";
import DetailConge from "./pages/RessourcesHumaines/DetailConge";
import NouvelleDemandeConge from "./pages/RessourcesHumaines/NouvelleDemandeConge";
import ListeRecrutement from "./pages/RessourcesHumaines/ListeRecrutement";
import DetailOffre from "./pages/RessourcesHumaines/DetailOffre";
import NouvelleOffre from "./pages/RessourcesHumaines/NouvelleOffre";
import ListePerformances from "./pages/RessourcesHumaines/ListePerformances";
import ListeDeveloppement from "./pages/RessourcesHumaines/ListeDeveloppement";
import NouvelleFormation from "./pages/RessourcesHumaines/NouvelleFormation";

export default function Router() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<Login />} />

      {/* Routes protégées : Topbar + Sidebar fixes, contenu rendu par Outlet */}
      <Route element={<MainLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />

        <Route path="/gestion-projets/:projectId" element={<ProjetTableau />} />
        <Route path="/gestion-projets" element={<ListeProjets />} />

        {/* Gestion Produits */}
        <Route path="/gestion-produits" element={<GestionProduitsIndex />}>
          <Route index element={<Navigate to="produits" replace />} />
          <Route path="produits" element={<Produits />} />
          <Route path="transferts" element={<Transferts />} />
          <Route path="categories" element={<Categories />} />
          <Route path="categories/:id" element={<CategoryDetails />} />
          <Route path="entrepots" element={<Entrepots />} />
          <Route path="bons-de-commande" element={<BonsDeCommande />} />
          <Route path="rendement" element={<Rendement />} />
          <Route path="fournisseurs" element={<Fournisseurs />} />
          <Route path="etiquettes" element={<Etiquettes />} />
        </Route>

        {/* Gestion Factures */}
        <Route path="/gestion-factures" element={<GestionFacturesIndex />}>
          <Route index element={<Navigate to="factures/gerer" replace />} />
          {/* Sous-section Factures */}
          <Route path="factures">
            <Route index element={<Navigate to="gerer" replace />} />
            <Route path="gerer" element={<ListInvoices />} />
            <Route path="nouvelle" element={<NewInvoice />} />
            <Route path="visualiser" element={<InvoicePreview />} />
          </Route>
          {/* Autres sous-sections */}
          <Route path="codes-promo" element={<CodePromo />} />
          <Route path="abonnement" element={<Abonnement />} />
          <Route path="note-credit" element={<CreditNote />} />
        </Route>

        <Route path="/crm" element={<CRMIndex />}>
          <Route index element={<Navigate to="clients" replace />} />
          <Route path="nouveau-client" element={<NouveauClient />} />
          <Route
            path="clients/:clientId/modifier"
            element={<NouveauClient />}
          />
          <Route path="clients" element={<ListeClients />} />
          <Route path="clients/:clientId" element={<DetailClient />} />
          <Route path="groupes/:groupId" element={<DetailGroupe />} />
          <Route path="groupes" element={<GroupesClients />} />
          <Route path="tickets" element={<TicketsAssistance />} />
        </Route>

        <Route
          path="/ressources-humaines"
          element={<RessourcesHumainesIndex />}
        >
          <Route index element={<Navigate to="tableau-de-bord" replace />} />
          <Route path="tableau-de-bord" element={<TableauDeBordRh />} />
          <Route path="employes" element={<ListeEmployes />} />
          <Route path="employes/nouveau" element={<NouvelEmploye />} />
          <Route
            path="employes/:employeId/modifier"
            element={<NouvelEmploye />}
          />
          <Route path="employes/:employeId" element={<DetailEmploye />} />
          <Route path="departements" element={<ListeDepartements />} />
          <Route path="departements/nouveau" element={<NouveauDepartement />} />
          <Route
            path="departements/:departementId/modifier"
            element={<NouveauDepartement />}
          />
          <Route
            path="departements/:departementId"
            element={<DetailDepartement />}
          />
          <Route path="paie" element={<ListePaie />} />
          <Route path="presences" element={<ListePresences />} />
          <Route path="presences/:presenceId" element={<DetailPresence />} />
          <Route path="conges" element={<ListeConges />} />
          <Route path="conges/nouveau" element={<NouvelleDemandeConge />} />
          <Route
            path="conges/:congeId/modifier"
            element={<NouvelleDemandeConge />}
          />
          <Route path="conges/:congeId" element={<DetailConge />} />
          <Route path="recrutement" element={<ListeRecrutement />} />
          <Route path="recrutement/nouveau" element={<NouvelleOffre />} />
          <Route
            path="recrutement/:offreId/modifier"
            element={<NouvelleOffre />}
          />
          <Route path="recrutement/:offreId" element={<DetailOffre />} />
          <Route path="documents-rh" element={<DocumentsRh />} />
          <Route path="performances" element={<ListePerformances />} />
          <Route path="developpement" element={<ListeDeveloppement />} />
          <Route path="developpement/nouveau" element={<NouvelleFormation />} />
          <Route
            path="developpement/:formationId/modifier"
            element={<NouvelleFormation />}
          />
        </Route>

        <Route path="/administrations" element={<AdministrationsIndex />}>
          <Route
            index
            element={<Navigate to="clients-partenaires" replace />}
          />
          <Route path="clients-partenaires" element={<ClientsPartenaires />} />
          <Route path="gestion-contrats" element={<GestionContrats />} />
          <Route path="agendas-rendez-vous" element={<AgendasRendezVous />} />
          <Route
            path="documents-internes"
            element={<GestionDocumentsInternes />}
          />
        </Route>

        <Route path="/parametres" element={<ParametresIndex />}> 
          <Route index element={<Navigate to="entreprise" replace />} />
          <Route path="entreprise" element={<Entreprise />} />
          <Route path="configurations-produits" element={<ConfigurationsProduits />} />
          <Route path="configurations-paiements" element={<ConfigurationsPaiements />} />
          <Route path="configurations-fiscales" element={<ConfigurationsFiscales />} />
        </Route>
      </Route>
    </Routes>
  );
}
