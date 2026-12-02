import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import config from "./config.js";
import { relations } from "./schema/relations.js";

const pool = new Pool({
  connectionString: config.DATABASE_URL,
  // Fail fast when every connection is busy or the database can't be reached,
  connectionTimeoutMillis: 5_000,
  // Sets a maximum time to wait for a query to complete before aborting it.
  statement_timeout: 10_000,
  // Keep connections alive
  keepAlive: true
});

// `pg` requires an 'error' listener on the pool. Idle clients can error out
// asynchronously (e.g. the DB restarts); without this listener Node treats it
// as an unhandled 'error' event and crashes the process. The pool reconnects
// on the next query.
pool.on("error", err => {
  console.error("[db] idle client error:", err.message);
});

const db = drizzle({ client: pool, relations });

export { db };
