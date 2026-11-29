#!/usr/bin/env bash
# Local, throwaway database test for the SQL migrations (audit 29 Nov 2026).
# Spins up NOTHING remote: needs a local PostgreSQL 15+ server you can reach
# as a superuser (PGHOST/PGPORT/PGUSER env, default local socket + postgres).
# Creates a scratch database, applies every migration except the demo seed,
# then runs the *.test.sql files in this folder. Never point it at prod.
#
#   PGHOST=/tmp PGPORT=55432 supabase/tests/local/run.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
MIG="$HERE/../../migrations"
DB="${TEST_DB:-affilayer_migration_test}"
PSQL=(psql -X -q -v ON_ERROR_STOP=0 -U "${PGUSER:-postgres}")

"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB" >/dev/null
"${PSQL[@]}" -d postgres -c "ALTER DATABASE $DB SET search_path = \"\$user\", public, extensions" >/dev/null
for r in anon authenticated service_role; do
  "${PSQL[@]}" -d postgres -c "DO \$\$BEGIN CREATE ROLE $r NOLOGIN; EXCEPTION WHEN duplicate_object THEN NULL; END\$\$" >/dev/null
done
"${PSQL[@]}" -d "$DB" -f "$HERE/supabase-stub.sql" >/dev/null 2>&1

# Two historical migrations carry one-off data fixes for rows that only
# exist in production (023: a specific conversion id; 033: an org id).
# Their errors are expected here and ignored; any OTHER error fails.
EXPECTED_DATA_ERRORS='023_reject_ledgerless|033_gambling_smartlink'
fail=0
for f in "$MIG"/0*.sql; do
  case "$(basename "$f")" in 004_seed.sql) continue;; esac
  out="$("${PSQL[@]}" -d "$DB" -f "$f" 2>&1 | grep -E 'ERROR' || true)"
  if [ -n "$out" ] && ! basename "$f" | grep -Eq "$EXPECTED_DATA_ERRORS"; then
    echo "MIGRATION ERROR in $(basename "$f"):"; echo "$out"; fail=1
  fi
done
[ "$fail" = 0 ] || exit 1
echo "migrations applied"

status=0
for t in "$HERE"/*.test.sql; do
  echo "== $(basename "$t")"
  if ! psql -X -q -v ON_ERROR_STOP=1 -U "${PGUSER:-postgres}" -d "$DB" -f "$t" >/dev/null; then status=1; fi
done
[ "$status" = 0 ] && echo "ALL DB TESTS PASSED" || echo "DB TESTS FAILED"
exit $status
