BEGIN;
INSERT INTO registrations(event_id,member_id) SELECT e.id,m.id FROM events e,members m WHERE e.slug='craft' AND m.email='alice@example.test';
INSERT INTO registrations(event_id,member_id) SELECT e.id,m.id FROM events e,members m WHERE e.slug='forest' AND m.email='alice@example.test';
ROLLBACK;
