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
db.exec(`CREATE TABLE IF NOT EXISTS dishes (
  id INTEGER PRIMARY KEY, category TEXT NOT NULL CHECK(category IN ('pasta','drinken')),
  name TEXT NOT NULL, description TEXT NOT NULL, cents INTEGER NOT NULL CHECK(cents>=0),
  active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1))
)`);
db.exec("BEGIN IMMEDIATE");
if (!db.prepare("PRAGMA table_info(dishes)").all().some(column => column.name === "photo")) {
  db.exec("ALTER TABLE dishes ADD COLUMN photo BLOB; ALTER TABLE dishes ADD COLUMN photoKey TEXT");
}
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS dish_photo ON dishes(photoKey)");
if (!db.prepare("SELECT 1 FROM dishes LIMIT 1").get()) {
  const insert = db.prepare("INSERT INTO dishes(category,name,description,cents) VALUES(?,?,?,?)");
  insert.run("pasta","Pasta Carbonara","Spaghetti, spek, ei, pecorino en zwarte peper",1250);
  insert.run("pasta","Pasta Pesto","Trofie, basilicum, pijnboompitten en Parmezaanse kaas",1150);
  insert.run("pasta","Pasta Pomodoro","Spaghetti, tomaat, knoflook en verse basilicum",1050);
  insert.run("drinken","Limonata","Citroenlimonade met munt en ijs",350);
  insert.run("drinken","Aranciata","Bruisende sinaasappellimonade met ijs",350);
  insert.run("drinken","IJsthee","Zwarte thee met perzik en ijs",300);
}
db.exec("COMMIT");

// Alleen deze bestanden mogen bezoekers rechtstreeks openen.
const files = new Map([
  ["/", ["html/index.html", "text/html"]],
  ["/index.html", ["html/index.html", "text/html"]],
  ["/css/style.css", ["css/style.css", "text/css"]],
  ["/images/geen-foto.svg", ["images/geen-foto.svg", "image/svg+xml"]]
]);

for (const script of ["main.js", "account.js", "menu.js", "foto.js", "eigenaar.js"]) {
  files.set("/js/" + script, ["js/" + script, "text/javascript"]);
}

// Controleer de rol voordat we een HTML-bestand versturen.
const screens = new Map([
  ["/klant", "index.html"], ["/eigenaar", "eigenaar.html"],
  ["/keuken", "keuken.html"], ["/bezorger", "bezorger.html"]
]);

function showScreen(res, route, user) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  if (!user || route !== "/" + user.role) {
    res.statusCode = 403;
    return res.end(readFileSync(path.join(__dirname, "html", "geen-toegang.html")));
  }
  res.end(readFileSync(path.join(__dirname, "html", screens.get(route))));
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
    if (route === "/api/menu" && req.method === "GET")
      return send(200, db.prepare("SELECT category,name,description,cents,photoKey FROM dishes WHERE active=1 ORDER BY id").all());
    const key = digest(req.headers.cookie?.match(/(?:^|; *)yamie=([a-f0-9]{64})(?:;|$)/)?.[1] || "");
    db.prepare("DELETE FROM sessions WHERE expires <= ?").run(Date.now());
    const user = db.prepare("SELECT name,role FROM users JOIN sessions ON users.id=sessions.userId WHERE token=?").get(key);
    const screen = route.replace(/\.html$/, "");
    if (req.method === "GET" && screens.has(screen)) return showScreen(res, screen, user);
    if (req.method === "GET" && /^\/foto\/[a-f0-9]{64}$/.test(route)) {
      const row = db.prepare("SELECT photo FROM dishes WHERE photoKey=? AND (active=1 OR ?='eigenaar')")
        .get(route.slice(6), user?.role || "");
      if (!row) return send(404, "Foto niet gevonden.");
      res.writeHead(200, {"Content-Type":"image/jpeg","X-Content-Type-Options":"nosniff"});
      return res.end(row.photo);
    }
    if (route === "/api/me" && req.method === "GET") return send(200, user || null);
    if (route === "/api/dishes") {
      if (user?.role !== "eigenaar") return send(403, "Hier mag je niet komen.");
      if (req.method === "GET") return send(200, db.prepare("SELECT id,category,name,description,cents,active,photoKey FROM dishes ORDER BY category DESC,id").all());
    }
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
      if (body.length > (route === "/api/dishes" ? 2800000 : 4096)) return send(413, "Te veel gegevens.");
    }
    const data = JSON.parse(body) || {};
    if (route === "/api/dishes") {
      const {id, category, name, description, cents, active} = data;
      if (typeof active !== "boolean" || (id !== undefined && !Number.isSafeInteger(id)))
        return send(400, "Ongeldige gegevens.");
      if (data.toggle === true) {
        const change = db.prepare("UPDATE dishes SET active=? WHERE id=?").run(Number(active),id);
        if (!change.changes) return send(404, "Gerecht niet gevonden.");
      } else {
        if (!["pasta","drinken"].includes(category) || typeof name !== "string" || !name.trim() ||
            name.length > 80 || typeof description !== "string" || description.length > 250 ||
            !Number.isSafeInteger(cents) || cents < 0 || cents > 999999)
          return send(400, "Controleer de naam, categorie en prijs.");
        const values = [category,name.trim(),description.trim(),cents,Number(active)];
        const replacePhoto = data.photo !== undefined;
        let photo = null;
        if (replacePhoto && data.photo !== null) {
          if (typeof data.photo !== "string") return send(400, "Ongeldige foto.");
          photo = Buffer.from(data.photo,"base64");
          if (photo.length < 20 || photo.length > 2000000 || photo.readUIntBE(0,3) !== 0xffd8ff ||
              photo.readUInt16BE(photo.length-2) !== 0xffd9) return send(400, "Ongeldige foto.");
        }
        const photoKey = photo ? token() : null;
        if (id === undefined) db.prepare("INSERT INTO dishes(category,name,description,cents,active,photo,photoKey) VALUES(?,?,?,?,?,?,?)")
          .run(...values,photo,photoKey);
        else if (!db.prepare(`UPDATE dishes SET category=?,name=?,description=?,cents=?,active=?,
          photo=CASE WHEN ? THEN ? ELSE photo END, photoKey=CASE WHEN ? THEN ? ELSE photoKey END WHERE id=?`)
          .run(...values,Number(replacePhoto),photo,Number(replacePhoto),photoKey,id).changes)
          return send(404, "Gerecht niet gevonden.");
      }
      return send(200, null);
    }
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
