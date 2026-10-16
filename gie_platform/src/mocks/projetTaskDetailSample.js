/** Données de démo — détail tâche Kanban */

const DESC =
  "Les maquettes basse fidélité incluent le contenu et les visuels les plus basiques.";

export const DEFAULT_TASK_DETAIL = {
  columnTitle: "À faire",
  projectName: "InVision",
  title: "Maquettes",
  deadline: "05 AVRIL 2023",
  description: DESC,
  attachment: { name: "certificat-médical.pdf", size: "1,2 Mo" },
  members: [
    { photo: "https://i.pravatar.cc/80?img=11", initials: "AK", bg: "#E8D4B8" },
    { photo: "https://i.pravatar.cc/80?img=25", initials: "ML", bg: "#C9D8F0" },
    { photo: "https://i.pravatar.cc/80?img=32", initials: "JP", bg: "#D8E8D4" },
    { photo: "https://i.pravatar.cc/80?img=47", initials: "SB", bg: "#E8D0E0" },
  ],
};

export const TASK_ACTIVITY = [
  {
    id: "a1",
    type: "activity",
    text: "Marie a ajouté une pièce jointe — certificat-médical.pdf",
    time: "Hier",
  },
  {
    id: "c1",
    type: "comment",
    author: "Claudine",
    time: "à l'instant",
    text: "Les maquettes basse fidélité incluent le contenu et les visuels les plus basiques.",
    avatar: "https://i.pravatar.cc/64?img=47",
  },
];

export function getTaskDetailFromKanban(task, projectName) {
  if (!task) return { ...DEFAULT_TASK_DETAIL, projectName };
  return {
    columnTitle: "À faire",
    projectName: projectName || DEFAULT_TASK_DETAIL.projectName,
    title: task.title,
    deadline: task.deadlineLine?.replace(/^Date limite\s*/i, "") || DEFAULT_TASK_DETAIL.deadline,
    description: task.description || DEFAULT_TASK_DETAIL.description,
    attachment: DEFAULT_TASK_DETAIL.attachment,
    members: DEFAULT_TASK_DETAIL.members,
  };
}
