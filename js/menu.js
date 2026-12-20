// Laat alleen de gekozen categorie zien.
const knoppen = document.querySelectorAll("[aria-pressed]");
for (const knop of knoppen) {
  knop.addEventListener("click", () => {
    for (const optie of knoppen) optie.setAttribute("aria-pressed", optie === knop);
    for (const groep of document.querySelectorAll("section")) {
      groep.hidden = knop.textContent !== "Alles" && groep.querySelector("h2").textContent !== knop.textContent;
    }
  });
}

// De kaart zelf staat onderaan index.html.
function renderMenu(items) {
  for (const category of ["pasta", "drinken"]) {
    const list = byId(category);
    list.replaceChildren();
    for (const item of items) {
      if (item.category !== category) continue;
      const card = gerecht("kaart", item);
      card.querySelector("p").textContent = item.description;
      card.querySelector("strong").textContent = euro.format(item.cents / 100);
      list.append(card);
    }
    if (!list.childElementCount) list.textContent = "Momenteel niet beschikbaar.";
  }
}

// Controleer elke twee seconden of de eigenaar iets veranderd heeft.
let previous;
async function refreshMenu() {
  try {
    const items = await api("menu");
    const snapshot = JSON.stringify(items);
    if (snapshot !== previous) renderMenu(items);
    previous = snapshot;
  } catch (error) {
    previous = null;
    for (const id of ["pasta","drinken"]) byId(id).textContent =
      location.protocol === "file:" ? error.message : "Menu tijdelijk niet bereikbaar.";
  }
  setTimeout(refreshMenu, 2000);
}
refreshMenu();
