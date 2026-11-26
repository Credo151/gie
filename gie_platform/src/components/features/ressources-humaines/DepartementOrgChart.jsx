import React from "react";

/** Palettes GIE — racine dorée + branches dérivées de la charte. */
export const ORG_CHART_THEMES = [
  {
    id: "root",
    primary: "var(--brand-primary, #2563EB)",
    secondary: "var(--brand-primary, #2563EB)",
    soft: "#DBEAFE",
    line: "#93C5FD",
    lineAlt: "#3B82F6",
  },
  {
    id: "branch-a",
    primary: "var(--brand-primary, #2563EB)",
    secondary: "#3B82F6",
    soft: "#EFF6FF",
    line: "#60A5FA",
    lineAlt: "#BFDBFE",
  },
  {
    id: "branch-b",
    primary: "#1E40AF",
    secondary: "var(--brand-primary, #2563EB)",
    soft: "#DBEAFE",
    line: "var(--brand-primary, #2563EB)",
    lineAlt: "#93C5FD",
  },
  {
    id: "branch-c",
    primary: "#1E3A8A",
    secondary: "var(--brand-primary, #2563EB)",
    soft: "#DBEAFE",
    line: "#BFDBFE",
    lineAlt: "#93C5FD",
  },
  {
    id: "branch-d",
    primary: "#149084",
    secondary: "#4DBBA0",
    soft: "#D1FAE5",
    line: "#4DBBA0",
    lineAlt: "#149084",
  },
];

export function getOrgChartTheme(index, isRoot = false) {
  if (isRoot) return ORG_CHART_THEMES[0];
  const branchThemes = ORG_CHART_THEMES.slice(1);
  return branchThemes[index % branchThemes.length];
}

function formatOrgLabel(value) {
  return String(value || "—")
    .trim()
    .toLocaleUpperCase("fr-FR");
}

function OrgChartPerson({ node, theme, isRoot }) {
  const letter = (node.fullName || "?").trim().slice(0, 1).toUpperCase();

  return (
    <div
      className={`rh-org-person${isRoot ? " rh-org-person--root" : ""}`}
      style={{
        "--org-primary": theme.primary,
        "--org-secondary": theme.secondary,
        "--org-soft": theme.soft,
        "--org-line": theme.line,
        "--org-line-alt": theme.lineAlt || theme.secondary,
      }}
    >
      <div className="rh-org-person__visual" aria-hidden>
        <span className="rh-org-person__bracket rh-org-person__bracket--left" />
        <div className="rh-org-person__rings">
          <span className="rh-org-person__ring rh-org-person__ring--dots" />
          <span className="rh-org-person__ring rh-org-person__ring--solid" />
          <div className="rh-org-person__avatar">
            {node.avatarUrl ? (
              <img src={node.avatarUrl} alt="" />
            ) : (
              <span>{letter}</span>
            )}
          </div>
        </div>
        <span className="rh-org-person__bracket rh-org-person__bracket--right" />
      </div>
      <p className="rh-org-person__name">{formatOrgLabel(node.fullName)}</p>
      <p className="rh-org-person__role">{formatOrgLabel(node.poste)}</p>
    </div>
  );
}

function OrgTreeNode({
  node,
  isRoot = false,
  branchTheme = null,
  parentLine = null,
}) {
  const theme = isRoot ? ORG_CHART_THEMES[0] : branchTheme;
  const children = node.children || [];
  const hasChildren = children.length > 0;
  const firstChildTheme = hasChildren && isRoot
    ? getOrgChartTheme(0, false)
    : null;

  return (
    <li
      className="rh-org-tree__item"
      style={{
        "--org-primary": theme?.primary,
        "--org-line": theme?.line,
        "--org-line-alt": theme?.lineAlt || theme?.secondary,
        "--org-parent-line": parentLine || theme?.line,
      }}
    >
      <OrgChartPerson node={node} theme={theme} isRoot={isRoot} />
      {hasChildren ? (
        <ul
          className="rh-org-tree__children"
          style={{
            "--org-line": theme.line,
            "--org-line-from": theme.line,
            "--org-line-to": firstChildTheme?.line || theme.lineAlt || theme.line,
          }}
        >
          {children.map((child, index) => {
            const childTheme = isRoot
              ? getOrgChartTheme(index, false)
              : branchTheme;
            return (
              <OrgTreeNode
                key={child.id}
                node={child}
                branchTheme={childTheme}
                parentLine={theme.line}
              />
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

export default function DepartementOrgChart({ tree }) {
  if (!tree) return null;

  return (
    <div className="rh-org-chart">
      <ul className="rh-org-tree">
        <OrgTreeNode node={tree} isRoot />
      </ul>
    </div>
  );
}
