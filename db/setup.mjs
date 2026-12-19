import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const { Client } = pg;

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl || databaseUrl.includes("YOUR_POSTGRES_PASSWORD")) {
  console.error(
    "Missing DATABASE_URL in .env. Set DATABASE_URL=postgresql://postgres:<password>@localhost:5432/amazon_goods_services and re-run npm run db:setup."
  );
  process.exit(1);
}

const parsed = new URL(databaseUrl);
const dbName = parsed.pathname.replace(/^\//, "") || "amazon_goods_services";
const adminUrl = new URL(databaseUrl);
adminUrl.pathname = "/postgres";

async function run() {
  const adminClient = new Client({ connectionString: adminUrl.toString() });
  await adminClient.connect();

  const existsRes = await adminClient.query(
    "select 1 from pg_database where datname = $1",
    [dbName]
  );
  if (existsRes.rowCount === 0) {
    console.log(`Creating database "${dbName}"...`);
    await adminClient.query(`create database "${dbName.replace(/"/g, '""')}"`);
  } else {
    console.log(`Database "${dbName}" already exists.`);
  }
  await adminClient.end();

  const dbClient = new Client({ connectionString: databaseUrl });
  await dbClient.connect();

  const schemaSql = fs.readFileSync(
    path.join(process.cwd(), "db", "schema.sql"),
    "utf8"
  );
  const seedSql = fs.readFileSync(
    path.join(process.cwd(), "db", "seed.sql"),
    "utf8"
  );

  console.log("Applying schema.sql...");
  await dbClient.query(schemaSql);
  console.log("Applying seed.sql...");
  await dbClient.query(seedSql);

  await dbClient.end();
  console.log(`Done! "${dbName}" is migrated and seeded (default company: AGS / 988573).`);
}

run().catch((err) => {
  console.error("Database setup failed:", err.message);
  process.exit(1);
});
