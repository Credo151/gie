/** Données de démo — liste projets + résolution par id */

export const COVER_URLS = [
  "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&w=1200&q=75",
  "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=75",
];

const LOREM =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam.";

export const SAMPLE_PROJECTS = [
  { id: "p1", name: "Adoddle", status: "Actif", deadline: "2023-04-05", cover: 0, comments: 9, extraMembers: 2, visibleMembers: 4, desc: LOREM },
  { id: "p2", name: "InVision", status: "En attente", deadline: "2024-01-18", cover: 1, comments: 7, extraMembers: 1, visibleMembers: 4, desc: LOREM },
  { id: "p3", name: "Figma", status: "Terminé", deadline: "2023-11-02", cover: 2, comments: 5, extraMembers: 3, visibleMembers: 4, desc: LOREM },
  { id: "p4", name: "Notion", status: "Actif", deadline: "2025-02-14", cover: 3, comments: 12, extraMembers: 0, visibleMembers: 4, desc: LOREM },
  { id: "p5", name: "Linear", status: "En attente", deadline: "2025-06-01", cover: 4, comments: 4, extraMembers: 2, visibleMembers: 3, desc: LOREM },
  { id: "p6", name: "Slack", status: "Actif", deadline: "2024-09-22", cover: 0, comments: 15, extraMembers: 5, visibleMembers: 4, desc: LOREM },
  { id: "p7", name: "Miro", status: "Terminé", deadline: "2023-08-30", cover: 1, comments: 3, extraMembers: 1, visibleMembers: 4, desc: LOREM },
  { id: "p8", name: "Asana", status: "Actif", deadline: "2025-03-10", cover: 2, comments: 8, extraMembers: 2, visibleMembers: 4, desc: LOREM },
  { id: "p9", name: "Jira", status: "En attente", deadline: "2025-07-20", cover: 3, comments: 6, extraMembers: 4, visibleMembers: 3, desc: LOREM },
  { id: "p10", name: "Trello", status: "Actif", deadline: "2024-12-05", cover: 4, comments: 11, extraMembers: 0, visibleMembers: 4, desc: LOREM },
  { id: "p11", name: "Monday", status: "Terminé", deadline: "2023-05-17", cover: 0, comments: 2, extraMembers: 1, visibleMembers: 4, desc: LOREM },
  { id: "p12", name: "Basecamp", status: "Actif", deadline: "2025-04-28", cover: 1, comments: 9, extraMembers: 2, visibleMembers: 4, desc: LOREM },
  { id: "p13", name: "ClickUp", status: "En attente", deadline: "2025-08-12", cover: 2, comments: 14, extraMembers: 6, visibleMembers: 4, desc: LOREM },
  { id: "p14", name: "Teamwork", status: "Actif", deadline: "2024-07-01", cover: 3, comments: 5, extraMembers: 1, visibleMembers: 3, desc: LOREM },
  { id: "p15", name: "Wrike", status: "Actif", deadline: "2025-01-09", cover: 4, comments: 10, extraMembers: 2, visibleMembers: 4, desc: LOREM },
];

export function getProjectById(id) {
  return SAMPLE_PROJECTS.find((p) => String(p.id) === String(id)) || null;
}

/** Tâches Kanban (textes alignés sur la maquette « InVision » pour la 1re carte À faire). */
export function getKanbanBoard(projectId) {
  const project = getProjectById(projectId);
  if (!project) return null;

  const todo = [
    {
      id: `${projectId}-t1`,
      priority: "Élevé",
      title: "Maquettes",
      description:
        "Les maquettes basse fidélité incluent le contenu et les visuels les plus basiques.",
      deadlineLine: "Date limite 05 AVRIL 2023",
      commentsCount: 2,
      filesCount: 2,
      visibleAvatars: 4,
      extraAvatars: 2,
    },
    {
      id: `${projectId}-t2`,
      priority: "Moyen",
      title: "Spécifications fonctionnelles",
      description:
        "Documenter les parcours utilisateur et les règles métier validées avec les parties prenantes.",
      deadlineLine: "Date limite 12 AVRIL 2023",
      commentsCount: 1,
      filesCount: 0,
      visibleAvatars: 3,
      extraAvatars: 0,
    },
    {
      id: `${projectId}-t3`,
      priority: "Élevé",
      title: "Arborescence navigation",
      description: "Proposition de structure des écrans et liens entre les sections principales du produit.",
      deadlineLine: "Date limite 18 AVRIL 2023",
      commentsCount: 4,
      filesCount: 1,
      visibleAvatars: 4,
      extraAvatars: 1,
    },
    {
      id: `${projectId}-t4`,
      priority: "Faible",
      title: "Revue accessibilité",
      description: "Passer en revue les contraste, focus et ordre de tabulation sur les écrans clés.",
      deadlineLine: "Date limite 22 AVRIL 2023",
      commentsCount: 0,
      filesCount: 3,
      visibleAvatars: 2,
      extraAvatars: 0,
    },
  ];

  const inProgress = [
    {
      id: `${projectId}-p1`,
      priority: "Moyen",
      title: "Intégration maquettes",
      description: "Première passe d’intégration HTML/CSS à partir des fichiers validés par le design.",
      deadlineLine: "Date limite 28 AVRIL 2023",
      commentsCount: 5,
      filesCount: 2,
      visibleAvatars: 4,
      extraAvatars: 0,
    },
    {
      id: `${projectId}-p2`,
      priority: "Élevé",
      title: "API authentification",
      description: "Brancher le flux de connexion sur le service d’identité et gérer les jetons de session.",
      deadlineLine: "Date limite 02 MAI 2023",
      commentsCount: 8,
      filesCount: 1,
      visibleAvatars: 3,
      extraAvatars: 2,
    },
    {
      id: `${projectId}-p3`,
      priority: "Faible",
      title: "Tests exploratoires",
      description: "Sessions de test libre sur l’environnement de recette pour détecter les anomalies UX.",
      deadlineLine: "Date limite 06 MAI 2023",
      commentsCount: 3,
      filesCount: 0,
      visibleAvatars: 4,
      extraAvatars: 0,
    },
  ];

  const done = [
    {
      id: `${projectId}-d1`,
      priority: "Moyen",
      title: "Kick-off projet",
      description: "Compte-rendu de la réunion de lancement et validation du planning macro.",
      deadlineLine: "Date limite 15 MARS 2023",
      commentsCount: 6,
      filesCount: 4,
      visibleAvatars: 4,
      extraAvatars: 3,
    },
    {
      id: `${projectId}-d2`,
      priority: "Élevé",
      title: "Benchmark concurrentiel",
      description: "Synthèse des solutions existantes sur le marché et axes de différenciation.",
      deadlineLine: "Date limite 20 MARS 2023",
      commentsCount: 2,
      filesCount: 2,
      visibleAvatars: 3,
      extraAvatars: 0,
    },
    {
      id: `${projectId}-d3`,
      priority: "Faible",
      title: "Charte typographique",
      description: "Choix des polices, graisses et échelles pour une cohérence visuelle sur toute l’app.",
      deadlineLine: "Date limite 25 MARS 2023",
      commentsCount: 1,
      filesCount: 1,
      visibleAvatars: 2,
      extraAvatars: 0,
    },
    {
      id: `${projectId}-d4`,
      priority: "Moyen",
      title: "Schéma base de données",
      description: "Modèle entité-relation et premières migrations pour l’environnement de développement.",
      deadlineLine: "Date limite 28 MARS 2023",
      commentsCount: 7,
      filesCount: 5,
      visibleAvatars: 4,
      extraAvatars: 1,
    },
    {
      id: `${projectId}-d5`,
      priority: "Élevé",
      title: "Plan de tests",
      description: "Liste des scénarios critiques à couvrir avant la mise en production.",
      deadlineLine: "Date limite 30 MARS 2023",
      commentsCount: 4,
      filesCount: 2,
      visibleAvatars: 4,
      extraAvatars: 2,
    },
  ];

  return {
    project,
    backgroundImageUrl: COVER_URLS[project.cover % COVER_URLS.length],
    columns: [
      { id: "todo", title: "À faire", count: todo.length, tasks: todo, showAddSlot: true },
      { id: "doing", title: "En cours", count: inProgress.length, tasks: inProgress, showAddSlot: false },
      { id: "done", title: "Terminé", count: done.length, tasks: done, showAddSlot: false },
    ],
  };
}
