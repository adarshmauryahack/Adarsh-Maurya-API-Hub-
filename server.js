require("dotenv").config();
require("express-async-errors");
const express = require("express");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const { Pool } = require("pg");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
const port = Number(process.env.PORT || 3000);
if (process.env.NODE_ENV === "production" && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error("SESSION_SECRET must be configured with at least 32 characters in production.");
}
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false
});

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(session({
  store: new PgSession({ pool, createTableIfMissing: true }),
  secret: process.env.SESSION_SECRET || "development-only-change-me",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false }));

const uploadDir = path.join(__dirname, "uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.mimetype)) return cb(new Error("Only PNG, JPEG, and WebP images are allowed."));
    cb(null, true);
  }
});

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'developer',
      wallet_balance NUMERIC(12,2) NOT NULL DEFAULT 0, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS api_catalog (
      id SERIAL PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General', endpoint TEXT NOT NULL DEFAULT '/api/demo',
      price_per_1000 NUMERIC(10,2) NOT NULL DEFAULT 0, active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS user_apis (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      api_id INTEGER REFERENCES api_catalog(id) ON DELETE CASCADE,
      api_key_hash TEXT NOT NULL, api_key_prefix TEXT NOT NULL,
      active BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL, amount NUMERIC(12,2) NOT NULL, status TEXT NOT NULL DEFAULT 'completed',
      note TEXT NOT NULL DEFAULT '', created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS payment_requests (
      id SERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      amount NUMERIC(12,2) NOT NULL CHECK (amount > 0), screenshot_path TEXT,
      status TEXT NOT NULL DEFAULT 'pending', created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS api_usage (
      id BIGSERIAL PRIMARY KEY, user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      api_id INTEGER REFERENCES api_catalog(id) ON DELETE SET NULL,
      status_code INTEGER NOT NULL DEFAULT 200, created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword && adminPassword !== "change-this-before-deploy") {
    const existing = await pool.query("SELECT id FROM users WHERE email=$1", [adminEmail.toLowerCase()]);
    if (!existing.rowCount) {
      const hash = await bcrypt.hash(adminPassword, 12);
      await pool.query("INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,'admin')",
        ["Adarsh Maurya Admin", adminEmail.toLowerCase(), hash]);
    }
  }
  const count = await pool.query("SELECT COUNT(*)::int AS n FROM api_catalog");
  if (count.rows[0].n === 0) {
    await pool.query(
      `INSERT INTO api_catalog(name,description,category,endpoint,price_per_1000) VALUES
       ('Text Utility API','Demo endpoint for text cleanup and formatting.','Utilities','/api/demo/text',0),
       ('JSON Validator API','Demo endpoint for validating JSON payloads.','Developer Tools','/api/demo/validate',0),
       ('Status Check API','Simple health and status endpoint.','System','/api/health',0)`
    );
  }
}

function requireAuth(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: "Please sign in first." });
  next();
}
function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== "admin") return res.status(403).json({ error: "Admin access required." });
  next();
}
function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, walletBalance: Number(user.wallet_balance || 0) };
}
function makeApiKey() { return "adarsh_" + crypto.randomBytes(24).toString("hex"); }
function hashKey(key) { return crypto.createHash("sha256").update(key).digest("hex"); }

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "Adarsh Maurya API Hub", time: new Date().toISOString() }));

app.post("/api/auth/register", async (req, res) => {
  try {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password || password.length < 10) return res.status(400).json({ error: "Name, email and a password of at least 10 characters are required." });
    const hash = await bcrypt.hash(password, 12);
    const result = await pool.query("INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) RETURNING *",
      [String(name).trim().slice(0,80), String(email).trim().toLowerCase(), hash]);
    req.session.user = safeUser(result.rows[0]);
    res.json({ user: req.session.user });
  } catch (e) { res.status(e.code === "23505" ? 409 : 500).json({ error: e.code === "23505" ? "Email already registered." : "Could not create account." }); }
});
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  const result = await pool.query("SELECT * FROM users WHERE email=$1", [String(email || "").trim().toLowerCase()]);
  if (!result.rowCount || !(await bcrypt.compare(password || "", result.rows[0].password_hash))) return res.status(401).json({ error: "Incorrect email or password." });
  req.session.user = safeUser(result.rows[0]);
  res.json({ user: req.session.user });
});
app.post("/api/auth/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get("/api/me", requireAuth, async (req, res) => {
  const result = await pool.query("SELECT * FROM users WHERE id=$1", [req.session.user.id]);
  if (!result.rowCount) return res.status(401).json({ error: "Session expired." });
  req.session.user = safeUser(result.rows[0]);
  res.json({ user: req.session.user });
});

app.get("/api/dashboard", requireAuth, async (req, res) => {
  const id = req.session.user.id;
  const [user, requests, active, spend, transactions] = await Promise.all([
    pool.query("SELECT wallet_balance FROM users WHERE id=$1", [id]),
    pool.query("SELECT COUNT(*)::int AS n FROM api_usage WHERE user_id=$1", [id]),
    pool.query("SELECT COUNT(*)::int AS n FROM user_apis WHERE user_id=$1 AND active=true", [id]),
    pool.query("SELECT COALESCE(SUM(amount),0) AS total FROM transactions WHERE user_id=$1 AND type='usage'", [id]),
    pool.query("SELECT id,type,amount,status,note,created_at FROM transactions WHERE user_id=$1 ORDER BY id DESC LIMIT 6", [id])
  ]);
  res.json({ walletBalance: Number(user.rows[0].wallet_balance), totalRequests: requests.rows[0].n,
    activeApis: active.rows[0].n, totalSpend: Number(spend.rows[0].total), transactions: transactions.rows });
});

app.get("/api/catalog", async (_req, res) => {
  const result = await pool.query("SELECT id,name,description,category,endpoint,price_per_1000 FROM api_catalog WHERE active=true ORDER BY id");
  res.json({ apis: result.rows });
});
app.get("/api/my-apis", requireAuth, async (req, res) => {
  const result = await pool.query(`SELECT ua.id,ua.api_key_prefix,ua.active,ua.created_at,a.name,a.category,a.endpoint
    FROM user_apis ua JOIN api_catalog a ON a.id=ua.api_id WHERE ua.user_id=$1 ORDER BY ua.id DESC`, [req.session.user.id]);
  res.json({ apis: result.rows });
});
app.post("/api/my-apis", requireAuth, async (req, res) => {
  const apiId = Number(req.body.apiId);
  const api = await pool.query("SELECT id FROM api_catalog WHERE id=$1 AND active=true", [apiId]);
  if (!api.rowCount) return res.status(404).json({ error: "API not found." });
  const key = makeApiKey();
  const result = await pool.query("INSERT INTO user_apis(user_id,api_id,api_key_hash,api_key_prefix) VALUES($1,$2,$3,$4) RETURNING id",
    [req.session.user.id, apiId, hashKey(key), key.slice(0, 12)]);
  res.json({ id: result.rows[0].id, apiKey: key, warning: "Copy this key now. It will not be shown again." });
});
app.patch("/api/my-apis/:id", requireAuth, async (req, res) => {
  const result = await pool.query("UPDATE user_apis SET active=NOT active WHERE id=$1 AND user_id=$2 RETURNING active",
    [Number(req.params.id), req.session.user.id]);
  if (!result.rowCount) return res.status(404).json({ error: "API key not found." });
  res.json({ active: result.rows[0].active });
});
app.delete("/api/my-apis/:id", requireAuth, async (req, res) => {
  await pool.query("DELETE FROM user_apis WHERE id=$1 AND user_id=$2", [Number(req.params.id), req.session.user.id]);
  res.json({ ok: true });
});

app.post("/api/demo/text", async (req, res) => {
  const key = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  if (!key) return res.status(401).json({ error: "Send your API key as Authorization: Bearer adarsh_..." });
  const found = await pool.query("SELECT user_id,api_id FROM user_apis WHERE api_key_hash=$1 AND active=true", [hashKey(key)]);
  if (!found.rowCount) return res.status(401).json({ error: "Invalid or disabled API key." });
  const text = String((req.body || {}).text || "");
  await pool.query("INSERT INTO api_usage(user_id,api_id,status_code) VALUES($1,$2,200)", [found.rows[0].user_id, found.rows[0].api_id]);
  res.json({ ok: true, result: text.trim().replace(/\s+/g, " "), characters: text.length });
});

app.post("/api/wallet/request", requireAuth, upload.single("screenshot"), async (req, res) => {
  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return res.status(400).json({ error: "Enter a valid amount." });
  const screenshot = req.file ? `/uploads/${req.file.filename}` : null;
  const result = await pool.query("INSERT INTO payment_requests(user_id,amount,screenshot_path) VALUES($1,$2,$3) RETURNING id,status,amount,created_at",
    [req.session.user.id, amount, screenshot]);
  res.json({ request: result.rows[0], note: "Demo request submitted. No payment has been processed; wallet credit requires admin review." });
});
app.get("/api/wallet/requests", requireAuth, async (req, res) => {
  const result = await pool.query("SELECT id,amount,status,created_at FROM payment_requests WHERE user_id=$1 ORDER BY id DESC LIMIT 20", [req.session.user.id]);
  res.json({ requests: result.rows });
});
app.get("/api/transactions", requireAuth, async (req, res) => {
  const result = await pool.query("SELECT id,type,amount,status,note,created_at FROM transactions WHERE user_id=$1 ORDER BY id DESC LIMIT 100", [req.session.user.id]);
  res.json({ transactions: result.rows });
});

app.get("/api/admin/summary", requireAdmin, async (_req, res) => {
  const [users, requests, pending, apis] = await Promise.all([
    pool.query("SELECT COUNT(*)::int AS n FROM users"),
    pool.query("SELECT COUNT(*)::int AS n FROM api_usage"),
    pool.query("SELECT COUNT(*)::int AS n FROM payment_requests WHERE status='pending'"),
    pool.query("SELECT COUNT(*)::int AS n FROM api_catalog")
  ]);
  res.json({ users: users.rows[0].n, requests: requests.rows[0].n, pendingPayments: pending.rows[0].n, apis: apis.rows[0].n });
});
app.get("/api/admin/payments", requireAdmin, async (_req, res) => {
  const result = await pool.query(`SELECT p.id,p.amount,p.status,p.screenshot_path,p.created_at,u.name,u.email
    FROM payment_requests p JOIN users u ON u.id=p.user_id ORDER BY p.id DESC LIMIT 100`);
  res.json({ requests: result.rows });
});
app.post("/api/admin/payments/:id/approve", requireAdmin, async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const p = await client.query("SELECT * FROM payment_requests WHERE id=$1 FOR UPDATE", [Number(req.params.id)]);
    if (!p.rowCount || p.rows[0].status !== "pending") { await client.query("ROLLBACK"); return res.status(409).json({ error: "Request is missing or already reviewed." }); }
    await client.query("UPDATE payment_requests SET status='approved' WHERE id=$1", [p.rows[0].id]);
    await client.query("UPDATE users SET wallet_balance=wallet_balance+$1 WHERE id=$2", [p.rows[0].amount, p.rows[0].user_id]);
    await client.query("INSERT INTO transactions(user_id,type,amount,status,note) VALUES($1,'credit',$2,'completed','Admin-approved demo wallet credit')", [p.rows[0].user_id, p.rows[0].amount]);
    await client.query("COMMIT");
    res.json({ ok: true });
  } catch (e) { await client.query("ROLLBACK"); res.status(500).json({ error: "Could not approve request." }); }
  finally { client.release(); }
});
app.post("/api/admin/payments/:id/reject", requireAdmin, async (req, res) => {
  const result = await pool.query("UPDATE payment_requests SET status='rejected' WHERE id=$1 AND status='pending' RETURNING id", [Number(req.params.id)]);
  if (!result.rowCount) return res.status(404).json({ error: "Pending request not found." });
  res.json({ ok: true });
});
app.post("/api/admin/apis", requireAdmin, async (req, res) => {
  const { name, description, category, endpoint } = req.body || {};
  if (!name || !endpoint || !String(endpoint).startsWith("/")) return res.status(400).json({ error: "Name and a local endpoint path are required." });
  const result = await pool.query("INSERT INTO api_catalog(name,description,category,endpoint) VALUES($1,$2,$3,$4) RETURNING *",
    [String(name).slice(0,100), String(description || "").slice(0,500), String(category || "General").slice(0,60), String(endpoint).slice(0,200)]);
  res.json({ api: result.rows[0] });
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.use((err, _req, res, _next) => {
  console.error("Request failed:", err.message);
  if (res.headersSent) return;
  res.status(err instanceof multer.MulterError ? 400 : 500).json({ error: err instanceof multer.MulterError ? err.message : "Internal server error." });
});
initDb().then(() => app.listen(port, () => console.log(`Adarsh Maurya API Hub listening on ${port}`)))
  .catch(err => { console.error("Database initialization failed:", err); process.exit(1); });
