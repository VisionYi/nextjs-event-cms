#!/bin/sh
set -eu
cd "$(dirname "$0")"
dc() { docker compose "$@"; }
psql() { dc exec -T postgres psql -X -U memoir_p2 -d memoir_p2 -v ON_ERROR_STOP=1 "$@"; }
psql < sql/01_schema.sql
psql < sql/02_seed.sql
psql < sql/02_seed.sql
counts=$(psql -Atc "SELECT (SELECT count(*) FROM events)||','||(SELECT count(*) FROM members)||','||(SELECT count(*) FROM registrations)")
[ "$counts" = '3,3,3' ] || { echo "unexpected counts: $counts"; exit 1; }
echo "seed counts: $counts"
psql < sql/03_crud_join.sql
count=$(psql -Atc "SELECT count(*) FROM registrations r JOIN events e ON e.id=r.event_id WHERE e.slug='forest'")
[ "$count" = 2 ] || exit 1
echo "forest registrations: $count"
if output=$(psql -c 'INSERT INTO registrations(event_id,member_id) SELECT event_id,member_id FROM registrations LIMIT 1' 2>&1); then echo 'duplicate unexpectedly succeeded'; exit 1; fi
printf '%s\n' "$output"
printf '%s\n' "$output" | grep -q 'registrations_event_id_member_id_key' || exit 1
if output=$(psql -c 'INSERT INTO registrations(event_id,member_id) SELECT -1,id FROM members LIMIT 1' 2>&1); then echo 'foreign key unexpectedly succeeded'; exit 1; fi
printf '%s\n' "$output"
printf '%s\n' "$output" | grep -q 'registrations_event_id_fkey' || exit 1
psql -c "BEGIN; INSERT INTO members(email) VALUES ('commit@example.test'); COMMIT;"
count=$(psql -Atc "SELECT count(*) FROM members WHERE email='commit@example.test'")
[ "$count" = 1 ] || { echo "commit failed"; exit 1; }
psql -c "DELETE FROM members WHERE email='commit@example.test'"
echo "commit verified: inserted member persisted"
if output=$(psql < sql/05_transaction.sql 2>&1); then echo 'transaction unexpectedly succeeded'; exit 1; fi
printf '%s\n' "$output"
printf '%s\n' "$output" | grep -q 'registrations_event_id_member_id_key' || exit 1
count=$(psql -Atc "SELECT count(*) FROM registrations r JOIN events e ON e.id=r.event_id WHERE e.slug='craft'")
[ "$count" = 0 ] || { echo 'rollback failed'; exit 1; }
echo 'rollback verified: craft registrations 0'
psql < sql/06_explain.sql
