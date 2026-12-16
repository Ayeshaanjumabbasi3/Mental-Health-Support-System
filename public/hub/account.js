const form = document.querySelector("#account");
const statusBox = document.querySelector("#status");
const signup = new URLSearchParams(location.search).has("signup");
if (signup) {
  document.querySelector("#new").hidden = false;
  form.elements.name.disabled = false;
  form.elements.name.required = true;
  form.elements.password.minLength = 8;
  form.elements.password.autocomplete = "new-password";
  form.elements.password.placeholder = "At least 8 characters";
  document.querySelector("#title").textContent = "Create account";
  form.querySelector("button").textContent = "Sign up";
  document.querySelector("#toggle").href = "/registration";
  document.querySelector("#toggle").textContent = "Already registered? Sign in →";
} else if (location.search === "?created") {
  statusBox.textContent = "Account created. Sign in to continue.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = form.querySelector("button");
  button.disabled = true;
  try {
    const res = await fetch(signup ? "/api/signup" : "/api/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.fromEntries(new FormData(form))),
    });
    const result = await res.json();
    if (!res.ok) return void (statusBox.textContent = result.message);
    try {
      localStorage.removeItem("jwtToken");
    } catch {
      /* cookies still work */
    }
    location.replace(
      signup ? "/registration?created" : result.role === "User" ? "/dashboard" : "/adminDashboard",
    );
  } catch {
    statusBox.textContent = "Could not connect. Please try again.";
  } finally {
    button.disabled = false;
  }
});
