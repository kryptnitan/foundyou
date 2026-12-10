#!/usr/bin/env bash
# Applies all migrations to a throwaway database and runs the SQL tests.
# Usage: DATABASE_URL=postgres://postgres@localhost:5432/postgres pnpm test:db
set -euo pipefail
ADMIN_URL="${DATABASE_URL:-postgres://postgres@localhost:5432/postgres}"
DB="foundyou_test_$$"
psql "$ADMIN_URL" -qc "create database $DB" >/dev/null
trap 'psql "$ADMIN_URL" -qc "drop database if exists $DB" >/dev/null' EXIT
BASE="${ADMIN_URL%%\?*}"; QUERY="${ADMIN_URL#"$BASE"}"
TEST_URL="${BASE%/*}/$DB$QUERY"
psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f "$f"; done
for f in supabase/tests/[0-9][1-9]_*.test.sql; do psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f "$f"; done
