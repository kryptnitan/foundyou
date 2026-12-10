#!/usr/bin/env bash
# Concatenates all migrations into supabase/setup.sql: one file to paste into the Supabase SQL Editor.
set -euo pipefail
out=supabase/setup.sql
{
  echo "-- FoundYou: complete database setup. Paste ALL of this into Supabase → SQL Editor → Run."
  echo "-- Generated from supabase/migrations by scripts/build-setup-sql.sh. Don't edit by hand."
  for f in supabase/migrations/*.sql; do echo; echo "-- ═══════════ $(basename "$f")"; cat "$f"; done
} > "$out"
echo "wrote $out"
