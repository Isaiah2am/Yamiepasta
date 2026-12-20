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
      <img src="geen-foto.svg" alt="" width="600" height="400">
      <h3>${naam} <span>${euro.format(prijs)}</span></h3>
      <p>${uitleg}</p>
    </article>`).join("");
}

toonKaarten("pasta", pasta);
toonKaarten("drinken", drinken);

const knoppen = document.querySelectorAll("button");
for (const knop of knoppen) {
  knop.addEventListener("click", () => {
    for (const optie of knoppen) optie.setAttribute("aria-pressed", optie === knop);
    for (const groep of document.querySelectorAll("section")) {
      groep.hidden = knop.textContent !== "Alles" && groep.querySelector("h2").textContent !== knop.textContent;
    }
  });
}
