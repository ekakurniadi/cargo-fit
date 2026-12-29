BEGIN;

REVOKE ALL ON DATABASE vso FROM PUBLIC;
GRANT CONNECT ON DATABASE vso TO cargofit_app;

CREATE SCHEMA cargo;
CREATE TABLE cargo.workspaces (
  token_hash text PRIMARY KEY,
  content json NOT NULL,
  revision bigint NOT NULL DEFAULT 1 CHECK (revision BETWEEN 1 AND 9007199254740991)
);
CREATE TABLE cargo.migrations (
  name text PRIMARY KEY
);

GRANT USAGE ON SCHEMA cargo TO cargofit_app;
GRANT SELECT, INSERT ON cargo.workspaces, cargo.migrations TO cargofit_app;
GRANT UPDATE (content, revision) ON cargo.workspaces TO cargofit_app;

COMMIT;
