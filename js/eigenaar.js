const feedback = byId("feedback");
let editingId;

// Open een leeg formulier of vul een bestaand gerecht in.
function edit(item) {
  editingId = item?.id;
  dishForm.reset();
  resetPhoto(item);
  errorBox.textContent = "";
  byId("editorTitle").textContent = item ? "Gerecht aanpassen" : "Gerecht toevoegen";
  if (item) {
    fields.dish.value = item.name;
    fields.price.value = (item.cents / 100).toFixed(2).replace(".", ",");
    fields.description.value = item.description;
    fields.category.value = item.category;
    fields.active.checked = !!item.active;
  }
  editor.showModal();
}
byId("addDish").onclick = () => edit();
editor.querySelector(".close").onclick = () => editor.close();

// Vul de beheerrijen uit eigenaar.html met de gerechten uit SQLite.
async function loadDishes() {
  try {
    const items = await api("dishes");
    const list = byId("dishes");
    list.replaceChildren();
    for (const item of items) {
      const row = gerecht("beheerRij", item);
      const category = item.category === "pasta" ? "Pasta" : "Drinken";
      const status = item.active ? "Zichtbaar" : "Uitgeschakeld";
      row.querySelector("p").textContent = [category, euro.format(item.cents / 100), status].join(" · ");
      row.querySelector(".edit").onclick = () => edit(item);
      const toggle = row.querySelector(".toggle");
      toggle.textContent = item.active ? "Uitzetten" : "Aanzetten";
      toggle.onclick = async () => {
        toggle.disabled = true;
        try {
          await api("dishes",{id:item.id, toggle:true, active:!item.active});
          feedback.textContent = item.name + (item.active ? " is uitgezet." : " is aangezet.");
          await loadDishes();
        } catch (error) {
          feedback.textContent = error.message;
          toggle.disabled = false;
        }
      };
      list.append(row);
    }
  } catch (error) {
    feedback.textContent = error.message;
  }
}

// Sla prijzen op in hele centen.
dishForm.onsubmit = async event => {
  event.preventDefault();
  const price = fields.price.value.trim().replace(",", ".");
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(price)) {
    errorBox.textContent = "Vul een prijs in van 0 tot 9999,99, bijvoorbeeld 12,50.";
    return;
  }
  const save = dishForm.querySelector("button");
  save.disabled = true;
  try {
    await api("dishes", {
      id: editingId, name: fields.dish.value, category: fields.category.value,
      description: fields.description.value, cents: Math.round(Number(price) * 100),
      active: fields.active.checked, photo: selectedPhoto
    });
    editor.close();
    feedback.textContent = "Gerecht opgeslagen.";
    await loadDishes();
  } catch (error) {
    errorBox.textContent = error.message;
  } finally {
    save.disabled = false;
  }
};
loadDishes();
