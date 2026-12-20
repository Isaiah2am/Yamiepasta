const pasta = [
  ["Pasta Carbonara", 12.50, "Spaghetti, spek, ei, pecorino en zwarte peper"],
  ["Pasta Pesto", 11.50, "Trofie, basilicum, pijnboompitten en Parmezaanse kaas"],
  ["Pasta Pomodoro", 10.50, "Spaghetti, tomaat, knoflook en verse basilicum"]
];

const drinken = [
  ["Limonata", 3.50, "Citroenlimonade met munt en ijs"],
  ["Aranciata", 3.50, "Bruisende sinaasappellimonade met ijs"],
  ["IJsthee", 3, "Zwarte thee met perzik en ijs"]
];

const euro = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });

function toonKaarten(id, producten) {
  document.getElementById(id).innerHTML = producten.map(([naam, prijs, uitleg]) => `
    <article>
      <img src="geen-foto.svg" alt="" width="108" height="108">
      <div>
        <h3>${naam}</h3>
        <p>${uitleg}</p>
        <strong>${euro.format(prijs)}</strong>
      </div>
    </article>`).join("");
}

if (document.getElementById("pasta")) {
  toonKaarten("pasta", pasta);
  toonKaarten("drinken", drinken);
}

const knoppen = document.querySelectorAll("[aria-pressed]");
for (const knop of knoppen) {
  knop.addEventListener("click", () => {
    for (const optie of knoppen) optie.setAttribute("aria-pressed", optie === knop);
    for (const groep of document.querySelectorAll("section")) {
      groep.hidden = knop.textContent !== "Alles" && groep.querySelector("h2").textContent !== knop.textContent;
    }
  });
}

const dialog = document.querySelector("dialog");
const form = dialog.querySelector("form");
const field = name => form.elements.namedItem(name);
const byId = id => document.getElementById(id);
const message = form.querySelector("output");
const submit = form.querySelector("button");
let action;

async function api(route, data) {
  if (location.protocol === "file:") throw Error("Start node server.js en open http://127.0.0.1:3000/");
  const response = await fetch("/api/" + route, data && {
    method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw Error(result);
  return result;
}

function account(user) {
  byId("greeting").textContent = user ? "Hoi " + user.name + " · " + user.role : "";
  byId("login").hidden = byId("register").hidden = !!user;
  byId("logout").hidden = !user;
  const link = byId("workspace");
  link.hidden = !user || user.role === "klant" || !byId("pasta");
  if (user) link.href = "/" + user.role;
}

function openForm(mode) {
  action = mode;
  form.reset();
  message.textContent = "";
  const login = mode === "login";
  field("name").parentElement.hidden = field("name").disabled = login;
  field("role").parentElement.hidden = field("role").disabled = mode !== "staff";
  field("password").minLength = login ? 1 : 12;
  field("password").autocomplete = login ? "current-password" : "new-password";
  form.querySelector("small").hidden = login;
  byId("title").textContent = mode === "setup" ? "Eigenaar aanmaken" : byId(mode).textContent;
  submit.textContent = login ? "Inloggen" : "Account maken";
  dialog.showModal();
}

const setupCode = new URLSearchParams(location.hash.slice(1)).get("setup");
if (setupCode) {
  history.replaceState(null, "", location.pathname);
  openForm("setup");
}
for (const mode of ["login","register","staff"]) {
  byId(mode)?.addEventListener("click", () => openForm(mode));
}
byId("cancel").onclick = () => dialog.close();
dialog.onclose = () => form.reset();
byId("logout").onclick = async () => {
  try { await api("logout", {}); location.replace("/"); }
  catch { alert("Uitloggen mislukt. Controleer de verbinding."); }
};
form.onsubmit = async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  if (action === "setup") data.code = setupCode;
  submit.disabled = true;
  try {
    const user = await api(action, data);
    if (action === "staff") {
      form.reset();
      message.textContent = "Medewerker toegevoegd.";
    } else if (action === "login") {
      location.replace("/" + user.role);
    } else {
      openForm("login");
      field("email").value = data.email;
      message.textContent = "Account gemaakt. Je kunt nu inloggen.";
    }
  } catch (error) {
    message.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
};
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
if (location.protocol !== "file:") api("me").then(account).catch(() => {
  byId("greeting").textContent = "Start node server.js om in te loggen.";
});
