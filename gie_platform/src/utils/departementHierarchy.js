function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLowerCase();
}

function getSuperieur(employe) {
  return String(employe?.formData?.professionnel?.superieur || "").trim();
}

/**
 * Construit l'arbre hiérarchique d'un département à partir du responsable
 * et des liens supérieur hiérarchique des membres.
 *
 * @param {object} departement
 * @param {Array} membres
 */
export function buildDepartementHierarchyTree(departement, membres) {
  const members = Array.isArray(membres) ? membres : [];
  const responsableName = String(departement?.responsableName || "").trim();
  const responsableId = departement?.responsableId;

  let rootMember = null;
  if (responsableId) {
    rootMember = members.find((e) => Number(e.id) === Number(responsableId));
  }
  if (!rootMember && responsableName) {
    rootMember = members.find(
      (e) => normalizeName(e.fullName) === normalizeName(responsableName),
    );
  }

  const rootId = rootMember?.id ?? `dept-root-${departement?.id ?? "x"}`;
  const root = {
    id: rootId,
    fullName: rootMember?.fullName || responsableName || "Responsable",
    poste: rootMember?.poste || "Responsable du département",
    avatarUrl: rootMember?.avatarUrl ?? null,
    isRoot: true,
    children: [],
  };

  const byName = new Map(
    members.map((member) => [normalizeName(member.fullName), member]),
  );

  const parentOf = new Map();
  for (const emp of members) {
    if (rootMember && emp.id === rootMember.id) continue;

    const superieur = getSuperieur(emp);
    let parentId = rootId;

    if (superieur) {
      const parentEmp = byName.get(normalizeName(superieur));
      if (parentEmp && parentEmp.id !== emp.id) {
        parentId = parentEmp.id;
      } else if (normalizeName(superieur) === normalizeName(responsableName)) {
        parentId = rootId;
      }
    }

    parentOf.set(emp.id, parentId);
  }

  const childrenOf = new Map();
  const addChild = (parentKey, child) => {
    if (!childrenOf.has(parentKey)) childrenOf.set(parentKey, []);
    childrenOf.get(parentKey).push(child);
  };

  for (const emp of members) {
    if (rootMember && emp.id === rootMember.id) continue;
    addChild(parentOf.get(emp.id) ?? rootId, emp);
  }

  function toNode(emp) {
    return {
      id: emp.id,
      fullName: emp.fullName,
      poste: emp.poste || "—",
      avatarUrl: emp.avatarUrl ?? null,
      children: (childrenOf.get(emp.id) || []).map(toNode),
    };
  }

  root.children = (childrenOf.get(rootId) || []).map(toNode);
  return root;
}

export function countHierarchyNodes(node) {
  if (!node) return 0;
  return 1 + (node.children || []).reduce(
    (sum, child) => sum + countHierarchyNodes(child),
    0,
  );
}
