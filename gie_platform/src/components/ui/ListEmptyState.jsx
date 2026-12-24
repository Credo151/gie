import EmptyState from "./EmptyState";

/** État vide placé à l'intérieur d'une carte de tableau (listes produits). */
export default function ListEmptyState({ className = "", ...props }) {
  return <EmptyState {...props} className={`ui-empty--embedded ${className}`.trim()} />;
}
