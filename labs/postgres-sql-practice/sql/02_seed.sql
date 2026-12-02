INSERT INTO events (slug,title,event_date,article_title,article_author,article_html) VALUES
 ('forest','森林散步','2026-10-03','森林紀錄','假作者甲','<p>森林假文章</p>'),
 ('hiking','山徑健走','2026-09-18','健走紀錄','假作者乙','<p>山徑假文章</p>'),
 ('craft','手作體驗','2026-05-15','手作紀錄','假作者丙','<p>手作假文章</p>')
ON CONFLICT (slug) DO UPDATE SET title=excluded.title,event_date=excluded.event_date,article_title=excluded.article_title,article_author=excluded.article_author,article_html=excluded.article_html;
INSERT INTO members(email) VALUES ('alice@example.test'),('bob@example.test'),('carol@example.test') ON CONFLICT(email) DO NOTHING;
INSERT INTO registrations(event_id,member_id)
SELECT e.id,m.id FROM (VALUES ('forest','alice@example.test'),('forest','bob@example.test'),('hiking','carol@example.test')) AS v(slug,email)
JOIN events e ON e.slug=v.slug JOIN members m ON m.email=v.email ON CONFLICT(event_id,member_id) DO NOTHING;
