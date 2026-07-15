/** Données de démo — boîte de réception / messagerie projet */

const PREVIEW =
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.";

export const INBOX_THREADS = [
  { id: "thread-invision", name: "InVision", unread: 4, preview: PREVIEW, status: "en_cours" },
  { id: "thread-sketch", name: "Sketch", unread: 6, preview: PREVIEW, status: "en_cours" },
  { id: "thread-figma", name: "Figma", unread: 5, preview: PREVIEW, status: "en_cours" },
  { id: "thread-adobe", name: "Adobe XD", unread: 7, preview: PREVIEW, status: "en_cours" },
  { id: "thread-notion", name: "Notion", unread: 2, preview: PREVIEW, status: "termine" },
  { id: "thread-linear", name: "Linear", unread: 0, preview: PREVIEW, status: "termine" },
];

const CHAT_BY_THREAD = {
  "thread-invision": [
    {
      id: "m1",
      author: "Jean-louis",
      time: "10:27",
      text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
      attachments: [
        { id: "a1", label: "Salon design", url: "https://images.unsplash.com/photo-1616486338812-3d58e9305254?w=400&q=80" },
        { id: "a2", label: "Salon design", url: "https://images.unsplash.com/photo-1616486338812-3d58e9305254?w=400&q=80" },
      ],
    },
    {
      id: "m2",
      author: "Emma",
      time: "11:45",
      text: "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
      attachments: [],
    },
  ],
  "thread-sketch": [
    {
      id: "m3",
      author: "Marie",
      time: "09:12",
      text: PREVIEW,
      attachments: [],
    },
  ],
  "thread-figma": [
    {
      id: "m4",
      author: "Paul",
      time: "14:20",
      text: PREVIEW,
      attachments: [],
    },
  ],
  "thread-adobe": [
    {
      id: "m5",
      author: "Fatou",
      time: "16:05",
      text: PREVIEW,
      attachments: [],
    },
  ],
};

export function getInboxThreads(filter) {
  if (filter === "termine") return INBOX_THREADS.filter((t) => t.status === "termine");
  return INBOX_THREADS.filter((t) => t.status === "en_cours");
}

export function getChatMessages(threadId) {
  return CHAT_BY_THREAD[threadId] || CHAT_BY_THREAD["thread-invision"];
}

export function getThreadById(threadId) {
  return INBOX_THREADS.find((t) => t.id === threadId) || INBOX_THREADS[0];
}
