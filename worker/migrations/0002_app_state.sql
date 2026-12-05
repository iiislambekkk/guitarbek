CREATE TABLE app_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  revision INTEGER NOT NULL,
  payload TEXT
);

INSERT INTO app_state (id, revision) VALUES (1, 0);
