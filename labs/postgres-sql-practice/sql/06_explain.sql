EXPLAIN SELECT e.slug,m.email FROM registrations r JOIN events e ON e.id=r.event_id JOIN members m ON m.id=r.member_id WHERE m.email='alice@example.test';
