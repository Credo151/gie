#!/usr/bin/env bash
# Reseed la base PostgreSQL de la démo Vercel (gie-demo).
#
# Deux modes :
#   1) HTTP (recommandé après déploiement) — nécessite DEMO_RESET_SECRET sur Vercel
#   2) CLI local contre DATABASE_URL — pull des env Vercel puis npm run demo:reset
#
# Usage :
#   ./scripts/demo-reset-vercel.sh              # mode HTTP si DEMO_RESET_SECRET est exporté
#   ./scripts/demo-reset-vercel.sh --http
#   ./scripts/demo-reset-vercel.sh --cli         # DATABASE_URL obligatoire
#   DEMO_URL=https://gie-demo.vercel.app DEMO_RESET_SECRET=… ./scripts/demo-reset-vercel.sh
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MODE="auto"
DEMO_URL="${DEMO_URL:-https://gie-demo.vercel.app}"

for arg in "$@"; do
  case "$arg" in
    --http) MODE="http" ;;
    --cli) MODE="cli" ;;
    -h|--help)
      sed -n '2,14p' "$0"
      exit 0
      ;;
    *)
      echo "Option inconnue : $arg (utilisez --http ou --cli)" >&2
      exit 1
      ;;
  esac
done

if [[ "$MODE" == "auto" ]]; then
  if [[ -n "${DEMO_RESET_SECRET:-}" ]]; then
    MODE="http"
  elif [[ -n "${DATABASE_URL:-}" ]]; then
    MODE="cli"
  else
    echo "Indiquez DEMO_RESET_SECRET (mode HTTP) ou DATABASE_URL (mode CLI)." >&2
    echo "Doc : gie_platform/src/docs/DEPLOY_DEMO.md" >&2
    exit 1
  fi
fi

if [[ "$MODE" == "http" ]]; then
  if [[ -z "${DEMO_RESET_SECRET:-}" ]]; then
    echo "DEMO_RESET_SECRET manquant." >&2
    exit 1
  fi
  echo "→ POST ${DEMO_URL}/api/demo/reset"
  curl -fsS -X POST "${DEMO_URL}/api/demo/reset" \
    -H "Authorization: Bearer ${DEMO_RESET_SECRET}" \
    -H "Content-Type: application/json" \
    | tee /dev/stderr
  echo
  echo "OK — recharger /gestion-projets (projets), /crm, /paie, etc."
  exit 0
fi

# Mode CLI
if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL manquant. Exemple (base gie-demo UNIQUEMENT, jamais la prod) :" >&2
  echo "  ALLOW_DESTRUCTIVE_SEED=yes NODE_ENV=development DATABASE_URL=postgres://… ./scripts/demo-reset-vercel.sh --cli" >&2
  exit 1
fi

if [[ "${ALLOW_DESTRUCTIVE_SEED:-}" != "yes" ]]; then
  echo "Refusé : définissez ALLOW_DESTRUCTIVE_SEED=yes après avoir vérifié que DATABASE_URL pointe vers gie-demo (et non la production)." >&2
  exit 1
fi

cd "$ROOT/gie_api"
echo "→ npm run demo:reset (PostgreSQL — démo)"
NODE_ENV=development ALLOW_DESTRUCTIVE_SEED=yes npm run demo:reset
echo "OK — recharger la démo."
