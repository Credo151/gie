/** Champs affichables pour la fiche détail (wizard ou liste). */

export function getEmployeSections(employe) {
  const fd = employe?.formData || {};
  const p = fd.personnel || {};
  const pro = fd.professionnel || {};
  const fin = fd.financier || {};
  const doc = fd.documents || {};

  const nameParts = (employe?.fullName || "").trim().split(/\s+/);
  const fallbackPrenoms = nameParts.slice(0, -1).join(" ");
  const fallbackNom = nameParts.length > 1 ? nameParts[nameParts.length - 1] : nameParts[0] || "";

  return {
    personnel: {
      nom: p.nom || fallbackNom,
      prenoms: p.prenoms || fallbackPrenoms,
      situationMatrimoniale: p.situationMatrimoniale,
      sexe: p.sexe,
      nombreEnfants: p.nombreEnfants,
      dateNaissance: p.dateNaissance,
      phoneCountry: p.phoneCountry || "+229",
      phone: p.phone || employe?.telephone,
      email: p.email || employe?.email,
      urgenceNom: p.urgenceNom,
      urgencePrenoms: p.urgencePrenoms,
      urgencePhoneCountry: p.urgencePhoneCountry,
      urgencePhone: p.urgencePhone,
      urgenceLien: p.urgenceLien,
    },
    professionnel: {
      matricule: pro.matricule || employe?.matricule,
      poste: pro.poste || employe?.poste,
      dateEmbauche: pro.dateEmbauche,
      statutInitial: pro.statutInitial || employe?.statut,
      departement: pro.departement || employe?.departement,
      typeContrat: pro.typeContrat || employe?.contrat,
      superieur: pro.superieur,
    },
    financier: {
      salaireBase: fin.salaireBase,
      primes: fin.primes,
      retenues: fin.retenues,
      modePaiement: fin.modePaiement,
      banque: fin.banque,
      numeroCompte: fin.numeroCompte,
      devise: fin.devise || "FCFA",
    },
    documents: {
      commentaireRh: doc.commentaireRh,
      files: [
        { id: "contrat", label: "Contrat de travail", fileName: doc.contrat?.name },
        { id: "identite", label: "Pièce d'identité / passeport", fileName: doc.identite?.name },
        { id: "diplomes", label: "Diplômes / certificats", fileName: doc.diplomes?.name },
        { id: "medical", label: "Certificat médical", fileName: doc.certificatMedical?.name },
      ].filter((f) => f.fileName),
    },
  };
}

export function formatEmployePhone(country, phone) {
  const c = (country || "").trim();
  const n = (phone || "").trim();
  if (!c && !n) return "—";
  return [c, n].filter(Boolean).join(" ");
}

export function formatEmployeDate(value) {
  if (value == null || String(value).trim() === "") return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
}
