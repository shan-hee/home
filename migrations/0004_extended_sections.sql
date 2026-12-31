INSERT OR IGNORE INTO content_sections (
  section_key, content_json, revision, updated_at, updated_by_device
) VALUES
  ('countdowns', '[]', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('privateLinks', '[]', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL),
  ('ownerNotes', '{"text":"","todos":[]}', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), NULL);
