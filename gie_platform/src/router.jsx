// src/router.jsx
import { Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import {
  ACCUEIL,
  COMPANY_ADMIN_BASE,
  DASHBOARD_ADMIN,
  DASHBOARD_SUPER_ADMIN,
  LEGACY_ADMIN_BASE,
  LEGACY_DASHBOARD_ADMIN,
  LEGACY_DASHBOARD_SUPER_ADMIN,
  LOGIN,
  LOGIN_ENTRY,
  SUPER_ADMIN_BASE,
  TARIFS,
} from "./constants/routes";
import { IS_LOCAL_API } from "./services/dataConfig";
import Login from "./pages/Login";
import LoginDemo from "./pages/LoginDemo";
import ChangerMotDePasse from "./pages/ChangerMotDePasse";
import DefinirMotDePasse from "./pages/DefinirMotDePasse";
import MotDePasseOublie from "./pages/MotDePasseOublie";
import ConfirmerEmail from "./pages/ConfirmerEmail";
import Inscription from "./pages/Inscription";
import PresentationQuitus from "./pages/PresentationQuitus";
import Tarifs from "./pages/Tarifs";
import Dashboard from "./pages/Dashboard";
import MainLayout from "./layouts/MainLayout";
import EmployeeLayout from "./layouts/EmployeeLayout";
import AdminLayout from "./layouts/AdminLayout";

// Portail collaborateur
import MonEspaceRhIndex from "./pages/MonEspaceRh/index";
import AccueilRh from "./pages/MonEspaceRh/AccueilRh";
import MonProfilRh from "./pages/MonEspaceRh/MonProfilRh";
import MesCongesRh from "./pages/MonEspaceRh/MesCongesRh";
import DetailCongeEmploye from "./pages/MonEspaceRh/DetailCongeEmploye";
import NouvelleDemandeCongeEmploye from "./pages/MonEspaceRh/NouvelleDemandeCongeEmploye";
import MesBulletinsRh from "./pages/MonEspaceRh/MesBulletinsRh";
import MesFormationsRh from "./pages/MonEspaceRh/MesFormationsRh";
import MesProjetsRh from "./pages/MonEspaceRh/MesProjetsRh";
import MesMissionsRh from "./pages/MonEspaceRh/MesMissionsRh";
import DetailProjetEmploye from "./pages/MonEspaceRh/DetailProjetEmploye";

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
import PaiementFacture from "./pages/GestionFactures/Factures/PaiementFacture";
import CodePromo from "./pages/GestionFactures/CodePromo";
import Abonnement from "./pages/GestionFactures/Abonnement";
import CreditNote from "./pages/GestionFactures/CreditNote";
import NoteCreditEditor from "./pages/GestionFactures/NoteCreditEditor";

// CRM
import CRMIndex from "./pages/CRM/index";
import NouveauClient from "./pages/CRM/NouveauClient";
import ListeClients from "./pages/CRM/ListeClients";
import DetailClient from "./pages/CRM/DetailClient";
import GroupesClients from "./pages/CRM/GroupesClients";
import DetailGroupe from "./pages/CRM/DetailGroupe";
import TicketsAssistance from "./pages/CRM/TicketsAssistance";

// Super-admin plateforme
import SuperAdminIndex from "./pages/SuperAdmin/index";
import AdminDashboard from "./pages/SuperAdmin/AdminDashboard";
import ListeEntreprises from "./pages/SuperAdmin/ListeEntreprises";
import NouvelleEntreprise from "./pages/SuperAdmin/NouvelleEntreprise";
import DetailEntreprise from "./pages/SuperAdmin/DetailEntreprise";
import ModulesAdmin from "./pages/SuperAdmin/ModulesAdmin";
import UtilisateursGie from "./pages/SuperAdmin/UtilisateursGie";
import NouvelUtilisateurGie from "./pages/SuperAdmin/NouvelUtilisateurGie";
import {
  DetailUtilisateurGie,
  ModifierUtilisateurGie,
} from "./pages/SuperAdmin/DetailUtilisateurGie";
import JournalActivite from "./pages/SuperAdmin/JournalActivite";
import ParametresPlateforme from "./pages/SuperAdmin/ParametresPlateforme";
import OffresTarifs from "./pages/SuperAdmin/OffresTarifs";
import FinancesAdmin from "./pages/SuperAdmin/FinancesAdmin";
import FinancesContrats from "./pages/SuperAdmin/finances/FinancesContrats";
import FinancesFactures from "./pages/SuperAdmin/finances/FinancesFactures";
import FinancesRevenus from "./pages/SuperAdmin/finances/FinancesRevenus";
import ListeDemandes from "./pages/SuperAdmin/ListeDemandes";
import DetailDemande from "./pages/SuperAdmin/DetailDemande";
import LegacyRhRedirect from "./components/routing/LegacyRhRedirect";
import RequireAuth from "./components/routing/RequireAuth";
import FallbackRedirect from "./components/routing/FallbackRedirect";

// Paramètres
import ParametresIndex from "./pages/Parametres/index";
import Entreprise from "./pages/Parametres/Entreprise";
import EntrepriseFiche from "./pages/Parametres/entreprise/EntrepriseFiche";
import ConfigurationsProduits from "./pages/Parametres/ConfigurationsProduits";
import ConfigurationsPaiements from "./pages/Parametres/ConfigurationsPaiements";
import ConfigurationsFiscales from "./pages/Parametres/ConfigurationsFiscales";
import Apparence from "./pages/Parametres/Apparence";
import Organisation from "./pages/Organisation/Organisation";
import GestionUtilisateurs from "./pages/Organisation/GestionUtilisateurs";
import GestionRoles from "./pages/Organisation/GestionRoles";
import RoleEditor from "./pages/Organisation/RoleEditor";
import DictionnairePermissions from "./pages/Organisation/DictionnairePermissions";
import JournalActiviteEntreprise from "./pages/Organisation/JournalActivite";

// Gestion projets
import ListeProjets from "./pages/GestionProjets/ListeProjets";
import ProjetTableau from "./pages/GestionProjets/ProjetTableau";

// Ressources Humaines
import RessourcesHumainesIndex from "./pages/RessourcesHumaines/index";
import DocumentsRh from "./pages/RessourcesHumaines/DocumentsRh";
import TableauDeBordRh from "./pages/RessourcesHumaines/TableauDeBordRh";
import ListeEmployes from "./pages/RessourcesHumaines/ListeEmployes";
import NouvelEmploye from "./pages/RessourcesHumaines/NouvelEmploye";
import DetailEmploye from "./pages/RessourcesHumaines/DetailEmploye";
import EmployeDocsList from "./pages/RessourcesHumaines/EmployeDocsList";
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
import DetailEvaluation from "./pages/RessourcesHumaines/DetailEvaluation";
import ModifierEvaluation from "./pages/RessourcesHumaines/ModifierEvaluation";
import FormationsBientot from "./pages/RessourcesHumaines/FormationsBientot";
import VueGroupeRh from "./pages/RessourcesHumaines/VueGroupeRh";
import NouvelleFilialeRh from "./pages/RessourcesHumaines/NouvelleFilialeRh";
import DetailFilialeRh from "./pages/RessourcesHumaines/DetailFilialeRh";
import AdministrationsIndex from "./pages/Administrations/index";
import GestionContrats from "./pages/Administrations/GestionContrats";
import RequireAdminGrant from "./components/routing/RequireAdminGrant";
import AgendasRendezVous from "./pages/Administrations/AgendasRendezVous";
import GestionDocumentsInternes from "./pages/Administrations/GestionDocumentsInternes";
import ModuleBientot from "./pages/ModuleBientot";
import ImpotsIndex from "./pages/Impots/index";
import ChargesSociales from "./pages/Impots/ChargesSociales";
import ImpotsSalaires from "./pages/Impots/ImpotsSalaires";
import ImpotsBientot from "./pages/Impots/ImpotsBientot";
import ComptabiliteIndex from "./pages/Comptabilite/index";
import TableauDeBordCompta from "./pages/Comptabilite/TableauDeBordCompta";
import ClientsQuitus from "./pages/Comptabilite/ClientsQuitus";
import FournisseursQuitus from "./pages/Comptabilite/FournisseursQuitus";
import EtatsComptaBientot from "./pages/Comptabilite/EtatsComptaBientot";

/** Modules de l'espace entreprise : avant, à la racine (/crm) ; maintenant sous /admin (/admin/crm). */
const MODULES_ENTREPRISE = [
  "gestion-projets",
  "gestion-produits",
  "gestion-factures",
  "crm",
  "rh",
  "impots",
  "comptabilite",
  "statistiques",
  "administrations",
  "parametres",
];

/** /crm/clients?x=1 → /admin/crm/clients?x=1 (anciennes adresses, favoris). */
function RedirectionAncienModule() {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={`${COMPANY_ADMIN_BASE}${pathname}${search}${hash}`} replace />;
}

/**
 * Anciennes adresses du portail super-admin (/admin/entreprises, /admin/demandes…)
 * → /super-admin/… ; /admin tout seul mène au tableau de bord entreprise.
 * (/admin/dashboard est une vraie route : elle passe avant ce joker.)
 */
function RedirectionAncienAdmin() {
  const { "*": reste } = useParams();
  const { search, hash } = useLocation();
  const cible = reste ? `${SUPER_ADMIN_BASE}/${reste}` : DASHBOARD_ADMIN;
  return <Navigate to={`${cible}${search}${hash}`} replace />;
}

/** Ancienne fiche RH vue-groupe/:id → paramètres entreprise/:id/modify */
function RedirectVueGroupeDetailToParametres() {
  const { companyId } = useParams();
  return (
    <Navigate
      to={`/admin/parametres/entreprise/${companyId}/modify`}
      replace
    />
  );
}

export default function Router() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to={LOGIN_ENTRY} replace />} />
      <Route path={`${LEGACY_ADMIN_BASE}/*`} element={<RedirectionAncienAdmin />} />
      {MODULES_ENTREPRISE.map((module) => (
        <Route
          key={module}
          path={`/${module}/*`}
          element={<RedirectionAncienModule />}
        />
      ))}
      <Route
        path="/gestion-financiere/*"
        element={
          <Navigate to={`${COMPANY_ADMIN_BASE}/comptabilite/tableau-de-bord`} replace />
        }
      />
      <Route path="/ressources-humaines/*" element={<LegacyRhRedirect />} />
      <Route
        path={`${LEGACY_DASHBOARD_SUPER_ADMIN}/*`}
        element={<Navigate to={DASHBOARD_SUPER_ADMIN} replace />}
      />
      <Route
        path={`${LEGACY_DASHBOARD_ADMIN}/*`}
        element={<Navigate to={DASHBOARD_ADMIN} replace />}
      />
      <Route path={ACCUEIL} element={<Navigate to={LOGIN_ENTRY} replace />} />
      <Route path="/inscription" element={<Inscription />} />
      <Route path="/quitus" element={<PresentationQuitus />} />
      <Route path={TARIFS} element={<Tarifs />} />
      <Route path="/login" element={<Login />} />
      <Route
        path="/connexxionn"
        element={IS_LOCAL_API ? <Navigate to={LOGIN} replace /> : <LoginDemo />}
      />
      <Route path="/changer-mot-de-passe" element={<ChangerMotDePasse />} />
      <Route path="/definir-mot-de-passe" element={<DefinirMotDePasse />} />
      <Route path="/mot-de-passe-oublie" element={<MotDePasseOublie />} />
      <Route path="/confirmer-email" element={<ConfirmerEmail />} />
      <Route path="/paiement/:token" element={<PaiementFacture />} />

      {/* Portail collaborateur (employé) */}
      <Route
        element={
          <RequireAuth portal="employee">
            <EmployeeLayout />
          </RequireAuth>
        }
      >
        <Route path="/mon-espace" element={<MonEspaceRhIndex />}>
          <Route index element={<AccueilRh />} />
          <Route path="profil" element={<MonProfilRh />} />
          <Route path="conges" element={<MesCongesRh />} />
          <Route path="conges/nouveau" element={<NouvelleDemandeCongeEmploye />} />
          <Route path="conges/:congeId" element={<DetailCongeEmploye />} />
          <Route path="bulletins" element={<MesBulletinsRh />} />
          <Route path="projets" element={<MesProjetsRh />} />
          <Route path="projets/:projectId" element={<DetailProjetEmploye />} />
          <Route path="missions" element={<MesMissionsRh />} />
          <Route path="formations" element={<MesFormationsRh />} />
        </Route>
      </Route>

      {/* Portail super-admin GIE */}
      <Route
        element={
          <RequireAuth portal="admin">
            <AdminLayout />
          </RequireAuth>
        }
      >
        <Route path={SUPER_ADMIN_BASE} element={<SuperAdminIndex />}>
          <Route
            index
            element={<Navigate to={DASHBOARD_SUPER_ADMIN} replace />}
          />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="entreprises" element={<ListeEntreprises />} />
          <Route path="entreprises/nouvelle" element={<NouvelleEntreprise />} />
          <Route path="entreprises/:companyId" element={<DetailEntreprise />} />
          <Route path="demandes" element={<ListeDemandes />} />
          <Route path="demandes/:applicationId" element={<DetailDemande />} />
          <Route
            path="comptes"
            element={<Navigate to={`${SUPER_ADMIN_BASE}/entreprises`} replace />}
          />
          <Route path="modules" element={<ModulesAdmin />} />
          <Route path="finances" element={<FinancesAdmin />} />
          <Route path="finances/contrats" element={<FinancesContrats />} />
          <Route path="finances/factures" element={<FinancesFactures />} />
          <Route path="finances/revenus" element={<FinancesRevenus />} />
          <Route path="utilisateurs-gie/new" element={<NouvelUtilisateurGie />} />
          <Route
            path="utilisateurs-gie/:userId/modifier"
            element={<ModifierUtilisateurGie />}
          />
          <Route
            path="utilisateurs-gie/:userId"
            element={<DetailUtilisateurGie />}
          />
          <Route path="utilisateurs-gie" element={<UtilisateursGie />} />
          <Route path="journal" element={<JournalActivite />} />
          <Route path="offres" element={<OffresTarifs />} />
          <Route path="parametres/:section?" element={<ParametresPlateforme />} />
        </Route>
      </Route>

      {/* Back-office entreprise : Topbar + Sidebar */}
      <Route
        element={
          <RequireAuth portal="company">
            <MainLayout />
          </RequireAuth>
        }
      >
        <Route
          path="/dashboard"
          element={<Navigate to={DASHBOARD_ADMIN} replace />}
        />
        <Route path={DASHBOARD_ADMIN} element={<Dashboard />} />

        <Route path="/admin/gestion-projets/:projectId" element={<ProjetTableau />} />
        <Route path="/admin/gestion-projets" element={<ListeProjets />} />

        {/* Gestion Produits */}
        <Route path="/admin/gestion-produits" element={<GestionProduitsIndex />}>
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
        <Route path="/admin/gestion-factures" element={<GestionFacturesIndex />}>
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
          <Route path="note-credit/nouvelle" element={<NoteCreditEditor />} />
          <Route path="note-credit/:noteId" element={<NoteCreditEditor />} />
          <Route path="note-credit" element={<CreditNote />} />
        </Route>

        <Route path="/admin/crm" element={<CRMIndex />}>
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

        <Route path="/admin/rh" element={<RessourcesHumainesIndex />}>
          <Route index element={<Navigate to="tableau-de-bord" replace />} />
          <Route path="tableau-de-bord" element={<TableauDeBordRh />} />
          <Route path="vue-groupe/new" element={<NouvelleFilialeRh />} />
          <Route
            path="vue-groupe/:companyId"
            element={<RedirectVueGroupeDetailToParametres />}
          />
          <Route path="vue-groupe" element={<VueGroupeRh />} />
          <Route path="employes" element={<ListeEmployes />} />
          <Route path="employes/nouveau" element={<NouvelEmploye />} />
          <Route
            path="employes/:employeId/modifier"
            element={<NouvelEmploye />}
          />
          <Route
            path="employes/:employeId/docs-list"
            element={<EmployeDocsList />}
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
          <Route path="performances/nouveau" element={<ModifierEvaluation />} />
          <Route
            path="performances/:evaluationId/modifier"
            element={<ModifierEvaluation />}
          />
          <Route
            path="performances/:evaluationId"
            element={<DetailEvaluation />}
          />
          <Route path="developpement" element={<FormationsBientot />} />
          <Route
            path="developpement/*"
            element={<Navigate to="/admin/rh/developpement" replace />}
          />
        </Route>

        <Route path="/admin/impots" element={<ImpotsIndex />}>
          <Route index element={<Navigate to="charges-sociales" replace />} />
          <Route path="charges-sociales" element={<ChargesSociales />} />
          <Route path="impots-salaires" element={<ImpotsSalaires />} />
          {[
            "tableau-de-bord",
            "taxes-ventes",
            "autres-impots",
            "declarations",
            "paiements",
            "echeancier",
          ].map((path) => (
            <Route key={path} path={path} element={<ImpotsBientot />} />
          ))}
        </Route>

        {/* Comptabilité ← Quitus (lecture seule) : dropdown comme RH */}
        <Route path="/admin/comptabilite" element={<ComptabiliteIndex />}>
          <Route index element={<Navigate to="tableau-de-bord" replace />} />
          <Route path="tableau-de-bord" element={<TableauDeBordCompta />} />
          <Route path="clients" element={<ClientsQuitus />} />
          <Route path="fournisseurs" element={<FournisseursQuitus />} />
          <Route path="etats" element={<EtatsComptaBientot />} />
          <Route
            path="a-valider"
            element={<Navigate to="/admin/comptabilite/tableau-de-bord" replace />}
          />
        </Route>
        <Route path="/admin/statistiques" element={<ModuleBientot />} />

        <Route path="/admin/administrations" element={<AdministrationsIndex />}>
          <Route index element={<Navigate to="gestion-contrats" replace />} />
          <Route path="clients-partenaires" element={<Navigate to="/admin/administrations/gestion-contrats" replace />} />
          <Route
            path="gestion-contrats"
            element={(
              <RequireAdminGrant grantKey="administrations.gestion-contrats">
                <GestionContrats />
              </RequireAdminGrant>
            )}
          />
          <Route
            path="agendas-rendez-vous"
            element={(
              <RequireAdminGrant grantKey="administrations.agendas-rendez-vous">
                <AgendasRendezVous />
              </RequireAdminGrant>
            )}
          />
          <Route
            path="documents-internes"
            element={(
              <RequireAdminGrant grantKey="administrations.documents-internes">
                <GestionDocumentsInternes />
              </RequireAdminGrant>
            )}
          />
        </Route>

        <Route path="/admin/organisation" element={<Organisation />} />
        <Route path="/admin/gestion-utilisateurs" element={<GestionUtilisateurs />} />
        <Route path="/admin/gestion-roles" element={<GestionRoles />} />
        <Route path="/admin/gestion-roles/nouveau" element={<RoleEditor mode="create" />} />
        <Route path="/admin/gestion-roles/:roleId" element={<RoleEditor mode="view" />} />
        <Route path="/admin/gestion-roles/:roleId/modifier" element={<RoleEditor mode="edit" />} />
        <Route path="/admin/dictionnaire-permissions" element={<DictionnairePermissions />} />
        <Route path="/admin/journal-activite" element={<JournalActiviteEntreprise />} />

        <Route path="/admin/parametres" element={<ParametresIndex />}> 
          <Route index element={<Navigate to="entreprise" replace />} />
          <Route path="entreprise" element={<Entreprise />} />
          <Route
            path="entreprise/:companyId/modify"
            element={<DetailFilialeRh />}
          />
          <Route path="entreprise/:companyId" element={<EntrepriseFiche />} />
          <Route path="configurations-produits" element={<ConfigurationsProduits />} />
          <Route path="configurations-paiements" element={<ConfigurationsPaiements />} />
          <Route path="configurations-fiscales" element={<ConfigurationsFiscales />} />
          <Route path="apparence" element={<Apparence />} />
        </Route>
      </Route>

      <Route path="*" element={<FallbackRedirect />} />
    </Routes>
  );
}
