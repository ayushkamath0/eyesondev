CREATE TABLE IF NOT EXISTS sources (
  name text PRIMARY KEY,
  revision bigint NOT NULL DEFAULT 0,
  etag text, modified text,
  checked timestamptz, success timestamptz, failure text
);

CREATE TABLE IF NOT EXISTS articles (
  url text PRIMARY KEY,
  source text NOT NULL REFERENCES sources(name),
  title text NOT NULL,
  author text NOT NULL,
  published timestamptz NOT NULL,
  updated timestamptz NOT NULL,
  digest text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recent ON articles (source, published DESC, url);
