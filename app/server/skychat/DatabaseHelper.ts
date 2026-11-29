import pg from 'pg';

const INSTALL_QUERY = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  username varchar(32) NOT NULL,
  username_custom varchar(32) NOT NULL,
  email varchar(128),
  password varchar(256) NOT NULL,
  money int NOT NULL,
  xp int NOT NULL,
  "right" int NOT NULL,
  data varchar(4096) NOT NULL,
  storage text DEFAULT '{}' NOT NULL,
  tms_created int NOT NULL,
  tms_last_seen int NOT NULL,
  CONSTRAINT username_unique UNIQUE(username)
);

CREATE TABLE IF NOT EXISTS messages (
  id SERIAL PRIMARY KEY,
  room_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  quoted_message_id INTEGER DEFAULT NULL,
  content text NOT NULL,
  date timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
  ip text DEFAULT NULL,
  storage text DEFAULT '{}' NOT NULL
);

-- Add index on room_id and id in descending order, if it doesn't exist
CREATE INDEX IF NOT EXISTS room_id_id_index ON messages (room_id, id DESC);

-- Enable trigram extension for fast text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Add trigram index on content for fast ILIKE queries
CREATE INDEX IF NOT EXISTS messages_content_trgm_idx ON messages USING GIN (content gin_trgm_ops);

CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  name varchar(256) NOT NULL,
  "order" int DEFAULT 0 NOT NULL,
  plugin_group_names jsonb DEFAULT '["core"]'::jsonb NOT NULL,
  is_private boolean DEFAULT false NOT NULL,
  whitelist jsonb DEFAULT '[]'::jsonb NOT NULL,
  is_main boolean DEFAULT false NOT NULL,
  created_at timestamptz DEFAULT NOW() NOT NULL,
  updated_at timestamptz DEFAULT NOW() NOT NULL,
  deleted_at timestamptz DEFAULT NULL
);

-- Partial index: only query active rooms
CREATE INDEX IF NOT EXISTS rooms_active_idx ON rooms (id) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS state_counters (
  key varchar(64) PRIMARY KEY,
  value int NOT NULL
);

-- Every change to a user's money: their history in Preferences, and the games in the daily summary
CREATE TABLE IF NOT EXISTS money_changes (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL,
  amount int NOT NULL,
  kind varchar(8) NOT NULL,
  reason text NOT NULL,
  date timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS money_changes_date_index ON money_changes (date);
CREATE INDEX IF NOT EXISTS money_changes_user_index ON money_changes (user_id, id);

-- Invite links, used when INVITE_ONLY is on. used_at is set first to claim one, used_by once the account exists
CREATE TABLE IF NOT EXISTS invites (
  code varchar(32) PRIMARY KEY,
  created_by INTEGER NOT NULL,
  created_at timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
  used_by INTEGER DEFAULT NULL,
  used_at timestamp DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS invites_created_by_index ON invites (created_by);
`;

/**
 * Helper class to interact with the database
 */
export class DatabaseHelper {
    /**
     * DB instance
     */
    static db: pg.Client;

    /**
     * Connect to the database
     */
    static async load(): Promise<void> {
        const db = new pg.Client({
            user: process.env.POSTGRES_USER,
            password: process.env.POSTGRES_PASSWORD,
            database: process.env.POSTGRES_DB,
            host: 'skychat_db',
            port: 5432,
        });
        await db.connect();
        await db.query(INSTALL_QUERY);

        DatabaseHelper.db = db;
    }
}
