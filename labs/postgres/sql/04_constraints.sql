-- Individual failing statements: run separately with ON_ERROR_STOP.
INSERT INTO registrations(event_id,member_id) SELECT event_id,member_id FROM registrations LIMIT 1;
INSERT INTO registrations(event_id,member_id) SELECT -1,id FROM members LIMIT 1;
