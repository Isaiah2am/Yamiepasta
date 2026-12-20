// Voorbeeld en verkleining van de foto uit het gerechtformulier.
const editor = byId("editor");
const dishForm = editor.querySelector("form");
const fields = dishForm.elements;
const errorBox = editor.querySelector("output");
const preview = byId("preview");
let originalPhoto, selectedPhoto;

function showPhoto(src) {
  preview.hidden = !src;
  if (src) preview.src = src;
  else preview.removeAttribute("src");
}

fields.removePhoto.onchange = () => {
  fields.photo.value = "";
  selectedPhoto = fields.removePhoto.checked ? null : undefined;
  showPhoto(fields.removePhoto.checked ? null : originalPhoto);
};
fields.photo.onchange = async () => {
  const file = fields.photo.files[0];
  if (!file) return;
  const save = dishForm.querySelector("button");
  save.disabled = true;
  errorBox.textContent = "";
  try {
    if (file.size > 10000000 || !["image/jpeg","image/png","image/webp"].includes(file.type))
      throw Error();
    const bitmap = await createImageBitmap(file);
    if (fields.photo.files[0] !== file) { bitmap.close(); return; }
    const canvas = document.createElement("canvas");
    // De langste zijde wordt maximaal 960 pixels.
    const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const src = canvas.toDataURL("image/jpeg", 0.88);
    selectedPhoto = src.split(",")[1];
    fields.removePhoto.checked = false;
    showPhoto(src);
  } catch {
    fields.photo.value = "";
    errorBox.textContent = "Kies een geldige JPG, PNG of WebP van maximaal 10 MB.";
  } finally {
    save.disabled = false;
  }
};


function resetPhoto(item) {
  selectedPhoto = undefined;
  originalPhoto = item?.photoKey ? "/foto/" + item.photoKey : null;
  fields.removePhoto.parentElement.hidden = !originalPhoto;
  showPhoto(originalPhoto);
}
