/** Données de démo CRM — id distincts des clients.json pour éviter les collisions. */

const romualdExtended = {
  stats: {
    wallet: "50 000 000 FCFA",
    expenses: "50 000 000 FCFA",
    totalDue: "30 000 000 FCFA",
    discount: "120",
  },
  billing: {
    contactName: "Romuald Wadoukpon",
    entreprise: "SANTFF",
    address: "07898 Nancy Junction",
    region: "Arkansas",
    mailbox: "72916",
    taxId: "FR-908776655",
    city: "Fort Smith",
    countryIso2: "US",
    country: "États-Unis",
  },
  shipping: {
    entreprise: "SANTFF",
    address: "07898 Nancy Junction",
    region: "Arkansas",
    mailbox: "72916",
    taxId: "FR-908776655",
    city: "Fort Smith",
    countryIso2: "US",
    country: "États-Unis",
  },
  documents: [
    {
      id: "d1",
      name: "CNI_Romuald_Wadoukpon.pdf",
      date: "08/01/2026",
      type: "Pièce d'identité",
    },
    {
      id: "d2",
      name: "KBIS_SANTFF_2025.pdf",
      date: "10/01/2026",
      type: "Justificatif d'entreprise",
    },
    {
      id: "d3",
      name: "RIB_Entreprise.pdf",
      date: "11/01/2026",
      type: "Coordonnées bancaires",
    },
  ],
};

export const SAMPLE_CRM_CLIENTS = [
  {
    id: 9101,
    fullName: "Romuald Wadoukpon",
    avatarUrl: "",
    address: "07898 Nancy Junction, Fort Smith, Arkansas, États-Unis",
    email: "jeanne@gmail.com",
    phone: "+229 65 76 55 00",
    crmExtended: romualdExtended,
  },
  {
    id: 9102,
    fullName: "Sophia Martinez",
    avatarUrl: "",
    address: "12 Rue de la Paix, Paris, France",
    email: "sophia.m@example.com",
    phone: "+33 6 12 34 56 78",
    crmExtended: {
      billing: { countryIso2: "FR", country: "France" },
      shipping: { countryIso2: "FR", country: "France" },
    },
  },
  {
    id: 9103,
    fullName: "Kwame Mensah",
    avatarUrl: "",
    address: "45 Independence Ave, Accra, Ghana",
    email: "kwame.mensah@example.com",
    phone: "+233 24 555 8899",
    crmExtended: {
      billing: { countryIso2: "GH", country: "Ghana" },
      shipping: { countryIso2: "GH", country: "Ghana" },
    },
  },
  {
    id: 9104,
    fullName: "Li Wei",
    avatarUrl: "",
    address: "200 Nanjing Rd, Shanghai, China",
    email: "li.wei@example.com",
    phone: "+86 21 1234 5678",
    crmExtended: {
      billing: { countryIso2: "CN", country: "Chine" },
      shipping: { countryIso2: "CN", country: "Chine" },
    },
  },
  {
    id: 9107,
    fullName: "Khadija Soriano",
    avatarUrl: "",
    address: "111 11th Ave E, Seattle, WA, États-Unis",
    email: "ksoriano@example.com",
    phone: "+1 206 555 0198",
    crmExtended: {
      billing: { countryIso2: "US", country: "États-Unis" },
      shipping: { countryIso2: "US", country: "États-Unis" },
    },
  },
  {
    id: 9108,
    fullName: "Marek Józefowicz",
    avatarUrl: "",
    address: "ul. Marszałkowska 10, 00-590 Varsovie, Pologne",
    email: "mjozefowicz@example.com",
    phone: "+48 22 123 45 67",
    crmExtended: {
      billing: { countryIso2: "PL", country: "Pologne" },
      shipping: { countryIso2: "PL", country: "Pologne" },
    },
  },
];
