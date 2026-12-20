// Hulpfuncties voor alle pagina's.
function byId(id) {
  return document.getElementById(id);
}

// Zonder gegevens halen we iets op. Met gegevens sturen we een formulier op.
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
  if (!user) return;
  byId("greeting").textContent = "Hoi " + user.name + " · " + user.role;
  byId("logout").hidden = false;
  if (byId("login")) {
    byId("login").hidden = true;
    byId("register").hidden = true;
    byId("workspace").hidden = user.role === "klant";
    byId("workspace").href = "/" + user.role;
  }
}

byId("logout").onclick = async () => {
  try { await api("logout", {}); location.replace("/"); }
  catch { alert("Uitloggen mislukt. Controleer de verbinding."); }
};
window.addEventListener("pageshow", event => {
  if (event.persisted) location.reload();
});
if (location.protocol !== "file:") api("me").then(account).catch(() => {
  byId("greeting").textContent = "Start node server.js om in te loggen.";
});

const euro = new Intl.NumberFormat("nl-NL", {style: "currency", currency: "EUR"});

// Kopieer de HTML van één kaart of beheerrij.
function gerecht(template, item) {
  const kaart = byId(template).content.firstElementChild.cloneNode(true);
  kaart.querySelector("h3").textContent = item.name;
  kaart.querySelector("img").src = item.photoKey ? "/foto/" + item.photoKey : "/images/geen-foto.svg";
  return kaart;
}
