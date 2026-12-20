// Dezelfde verzendstappen voor inloggen, registreren en personeel.
const setupCode = new URLSearchParams(location.hash.slice(1)).get("setup");

for (const form of document.querySelectorAll("form[data-account]")) {
  const mode = form.dataset.account;
  const dialog = form.closest("dialog");
  const message = form.querySelector("output");
  const submit = form.querySelector("button[type=submit]");

  byId(mode).onclick = () => dialog.showModal();
  form.querySelector(".close").onclick = () => dialog.close();
  dialog.onclose = () => {
    form.reset();
    message.textContent = "";
    if (mode === "register") {
      form.dataset.account = "register";
      byId("registerTitle").textContent = "Account maken";
    }
  };

  form.onsubmit = async event => {
    event.preventDefault();
    const action = form.dataset.account;
    const data = Object.fromEntries(new FormData(form));
    if (action === "setup") data.code = setupCode;
    submit.disabled = true;
    try {
      const user = await api(action, data);
      if (action === "login") {
        location.replace("/" + user.role);
      } else if (action === "staff") {
        form.reset();
        message.textContent = "Medewerker toegevoegd.";
      } else {
        dialog.close();
        const login = byId("loginDialog");
        login.querySelector("input[type=email]").value = data.email;
        login.querySelector("output").textContent = "Account gemaakt. Je kunt nu inloggen.";
        login.showModal();
      }
    } catch (error) {
      message.textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
}

// De privélink uit de terminal gebruikt het registratieformulier.
if (setupCode && byId("registerDialog")) {
  history.replaceState(null, "", location.pathname);
  byId("registerTitle").textContent = "Eigenaar aanmaken";
  byId("registerDialog").querySelector("form").dataset.account = "setup";
  byId("registerDialog").showModal();
}
