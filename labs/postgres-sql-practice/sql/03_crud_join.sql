BEGIN;
INSERT INTO members(email) VALUES ('temporary@example.test');
SELECT email FROM members WHERE email='temporary@example.test';
UPDATE members SET email='updated@example.test' WHERE email='temporary@example.test';
DELETE FROM members WHERE email='updated@example.test';
SELECT e.slug,m.email FROM registrations r JOIN events e ON e.id=r.event_id JOIN members m ON m.id=r.member_id ORDER BY e.slug,m.email;
ROLLBACK;
