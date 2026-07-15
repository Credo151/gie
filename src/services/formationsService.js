/**
 * Service pour gérer les formations (Développement).
 */

const DATA_URL = "/data/formations.json";

export async function getFormations() {
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error("Erreur lors de la récupération des formations:", error);
    throw error;
  }
}

export async function deleteFormation(formationId) {
  // Simulation d'une suppression
  console.log(`Suppression de la formation ${formationId}`);
  // En production, cela ferait un appel API DELETE
  return Promise.resolve();
}

export async function updateFormation(formationId, data) {
  // Simulation d'une mise à jour
  console.log(`Mise à jour de la formation ${formationId}:`, data);
  // En production, cela ferait un appel API PUT
  return Promise.resolve(data);
}
