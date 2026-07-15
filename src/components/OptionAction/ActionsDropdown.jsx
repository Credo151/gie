import React from "react";
import { DropdownMenu } from "../ui";
import "./actions-dropdown.css";

/**
 * Menu d'actions réutilisable.
 * @param {Object} props
 * @param {Array} props.actions - Config actions [{ id, icon, label, variant?: 'danger' }]
 * @param {Object} props.item - L'élément associé (ex: facture)
 * @param {Function} props.onAction - (actionId, item) => void
 * @param {string} props.align - 'left' | 'right'
 */
export default function ActionsDropdown({
  actions = [],
  item,
  onAction,
  align = "right",
}) {
  const trigger = (
    <button
      type="button"
      className="actions-dropdown-trigger"
      aria-label="Actions"
    >
      ⋮
    </button>
  );

  const items = actions.map((action) => {
    const Icon = action.icon;
    return {
      label: action.label,
      icon: Icon ? <Icon /> : null,
      danger: action.variant === "danger",
      onClick: () => onAction?.(action.id, item),
    };
  });

  return (
    <DropdownMenu
      trigger={trigger}
      items={items}
      align={align}
      menuClassName="actions-dropdown"
    />
  );
}
