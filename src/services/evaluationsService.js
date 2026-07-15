/**
 * Service pour gérer les évaluations des employés (Performances).
 */

const DATA_URL = "/data/evaluations.json";

export async function getEvaluations() {
  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error("Erreur lors de la récupération des évaluations:", error);
    throw error;
  }
}

export async function deleteEvaluation(evaluationId) {
  // Simulation d'une suppression
  console.log(`Suppression de l'évaluation ${evaluationId}`);
  // En production, cela ferait un appel API DELETE
  return Promise.resolve();
}

export async function updateEvaluation(evaluationId, data) {
  // Simulation d'une mise à jour
  console.log(`Mise à jour de l'évaluation ${evaluationId}:`, data);
  // En production, cela ferait un appel API PUT
  return Promise.resolve(data);
}
