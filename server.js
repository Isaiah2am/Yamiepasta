const http = require("node:http");
const { DatabaseSync } = require("node:sqlite");
const { randomBytes, scrypt, timingSafeEqual, createHash } = require("node:crypto");
const { promisify } = require("node:util");
const { readFileSync } = require("node:fs");
const path = require("node:path");

const db = new DatabaseSync(path.join(__dirname, "yamie.sqlite"));
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('klant','eigenaar','keuken','bezorger')),
    salt TEXT NOT NULL, hash BLOB NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS owner ON users(role) WHERE role='eigenaar';
  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY, userId INTEGER REFERENCES users(id), expires INTEGER
  );
`);
const token = () => randomBytes(32).toString("hex");
const digest = value => createHash("sha256").update(value).digest("hex");
const derive = (password, salt) => promisify(scrypt)(password, salt, 64,
  { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 });
let setup = db.prepare("SELECT id FROM users WHERE role='eigenaar'").get() ? null : token();
const files = new Map([
  ["/", ["index.html","text/html"]], ["/index.html", ["index.html","text/html"]],
  ["/style.css", ["style.css","text/css"]], ["/main.js", ["main.js","text/javascript"]],
  ["/geen-foto.svg", ["geen-foto.svg","image/svg+xml"]]
]);

const screens = new Map([
  ["/klant", "Ons menu"], ["/eigenaar", "Eigenaar"],
  ["/keuken", "Keuken"], ["/bezorger", "Bezorger"]
]);

function showScreen(res, route, user) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!user || route !== "/" + user.role) {
    res.statusCode = 403;
    return res.end(`<!doctype html><html lang="nl"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Geen toegang</title><link rel="stylesheet" href="/style.css">
      <main class="panel"><h2>Hier mag je niet komen.</h2><a href="/">Terug naar het menu</a></main></html>`);
  }
  let page = readFileSync(path.join(__dirname, "index.html"), "utf8")
    .replace("<head>", '<head><base href="/">');
  if (user.role !== "klant") {
    const title = screens.get(route);
    const content = user.role === "eigenaar"
      ? '<h2>Personeel</h2><p>Maak een account voor de keuken of een bezorger.</p><button id="staff">Medewerker toevoegen</button>'
      : user.role === "keuken" ? "Nog geen bestellingen." : "Nog geen bezorgingen.";
    page = page.replace("Menu |", title + " |").replace(/<main>[\s\S]*?<\/main>/,
      `<main><div class="banner"><h1>${title}</h1></div>
       <div class="panel">${content}</div><a href="/">Bekijk het menu</a></main>`);
  }
  res.end(page);
}

const server = http.createServer(async (req, res) => {
  const send = (status, data) => {
    res.writeHead(status, {"Content-Type":"application/json; charset=utf-8"});
    res.end(JSON.stringify(data));
  };
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Frame-Options", "DENY");
  try {
    const route = req.url.split("?")[0].replace(/\/+$/, "") || "/";
    if (req.method === "GET" && files.has(route)) {
      const [file, type] = files.get(route);
      res.setHeader("Content-Type", type + "; charset=utf-8");
      return res.end(readFileSync(path.join(__dirname, file)));
    }
    const key = digest(req.headers.cookie?.match(/(?:^|; *)yamie=([a-f0-9]{64})(?:;|$)/)?.[1] || "");
    db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
    const user = db.prepare("SELECT name,role FROM users JOIN sessions ON users.id=sessions.userId WHERE token=?").get(key);
    if (req.method === "GET" && screens.has(route)) return showScreen(res, route, user);
    if (route === "/api/me" && req.method === "GET") return send(200, user || null);
    if (req.method !== "POST") return send(404, "Niet gevonden.");
    if (req.headers.origin !== "http://" + req.headers.host || req.headers["content-type"] !== "application/json")
      return send(403, "Hier mag je niet komen.");
    if (route === "/api/staff" && user?.role !== "eigenaar") return send(403, "Hier mag je niet komen.");
    const cookie = (value, age) => res.setHeader("Set-Cookie",
      `yamie=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}`);
    const logout = () => db.prepare("DELETE FROM sessions WHERE token=?").run(key);
    if (route === "/api/logout") {
      logout();
      cookie("", 0);
      return send(200, null);
    }
    let body = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 4096) return send(413, "Te veel gegevens.");
    }
    const data = JSON.parse(body) || {};
    const email = String(data.email || "").trim().toLowerCase();
    const name = String(data.name || "").trim();
    const password = data.password;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 ||
        typeof password !== "string" || !password || password.length > 256)
      return send(400, "Controleer je e-mailadres en wachtwoord.");
    if (route === "/api/login") {
      const row = db.prepare("SELECT * FROM users WHERE email=?").get(email);
      const hash = await derive(password, row?.salt || token());
      if (!row || !timingSafeEqual(hash, row.hash)) return send(401, "E-mailadres of wachtwoord klopt niet.");
      logout();
      const session = token();
      db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(digest(session), row.id, Date.now()+86400000);
      cookie(session, 86400);
      return send(200, { name: row.name, role: row.role });
    }
    let role;
    if (route === "/api/register") role = "klant";
    else if (route === "/api/staff" && ["keuken","bezorger"].includes(data.role)) role = data.role;
    else if (route === "/api/setup" && setup && data.code === setup) role = "eigenaar";
    else return send(403, "Hier mag je niet komen.");
    if (!name || name.length > 60 || password.length < 12)
      return send(400, "Vul een naam en een wachtwoord van minstens 12 tekens in.");
    const salt = token();
    const hash = await derive(password, salt);
    const result = db.prepare("INSERT OR IGNORE INTO users(name,email,role,salt,hash) VALUES(?,?,?,?,?)")
      .run(name,email,role,salt,hash);
    if (!result.changes) return send(409, "Account bestaat al.");
    if (role === "eigenaar") setup = null;
    send(201, null);
  } catch (error) {
    send(error instanceof SyntaxError ? 400 : 500, "Aanvraag mislukt. Probeer opnieuw.");
  }
});
server.listen(3000, "127.0.0.1", () => {
  console.log("Menu: http://127.0.0.1:3000/");
  if (setup) console.log("Maak de eigenaar aan (privé): http://127.0.0.1:3000/#setup=" + setup);
});
