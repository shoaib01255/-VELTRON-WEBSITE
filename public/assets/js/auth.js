document.addEventListener("DOMContentLoaded", () => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);

  async function currentSession() {
    try {
      const response = await fetch("/api/auth/session", {
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Accept": "application/json" }
      });
      if (!response.ok) return false;
      const data = await response.json();
      return data.authenticated === true;
    } catch {
      return false;
    }
  }

  currentSession().then(authenticated => {
    if (authenticated) window.location.replace("/index.html");
  });

  const loginForm = $("#login-form");
  if (loginForm) {
    const submit = $("#login-submit");
    const status = $("#login-status");
    loginForm.addEventListener("submit", async event => {
      event.preventDefault();
      status.textContent = "";
      status.classList.remove("error");

      const identity = loginForm.elements.identity.value.trim();
      const password = loginForm.elements.password.value;
      submit.disabled = true;
      submit.textContent = "Signing in…";

      try {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          },
          body: JSON.stringify({ identity, password })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Sign in failed.");

        loginForm.elements.password.value = "";
        status.textContent = "Signed in. Opening the website…";
        window.location.replace("/index.html");
      } catch (error) {
        status.textContent = error.message || "Unable to sign in. Please try again.";
        status.classList.add("error");
        submit.disabled = false;
        submit.innerHTML = 'Log in <span>→</span>';
      }
    });
  }

  const registerForm = $("#register-form");
  if (registerForm) {
    const submit = $("#register-submit");
    const status = $("#register-status");
    registerForm.addEventListener("submit", async event => {
      event.preventDefault();
      status.textContent = "";
      status.classList.remove("error");

      const fullName = registerForm.elements.fullName.value.trim();
      const username = registerForm.elements.username.value.trim();
      const email = registerForm.elements.email.value.trim();
      const password = registerForm.elements.password.value;
      const confirmPassword = registerForm.elements.confirmPassword.value;
      const termsAccepted = registerForm.elements.termsAccepted.checked;

      if (password !== confirmPassword) {
        status.textContent = "The passwords do not match.";
        status.classList.add("error");
        return;
      }
      if (!termsAccepted) {
        status.textContent = "Please accept the Terms of Use and Privacy Policy.";
        status.classList.add("error");
        return;
      }

      submit.disabled = true;
      submit.textContent = "Creating account…";

      try {
        const response = await fetch("/api/auth/register", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "Content-Type": "application/json",
            "Accept": "application/json"
          },
          body: JSON.stringify({
            fullName,
            username,
            email,
            password,
            confirmPassword,
            termsAccepted
          })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || "Registration failed.");

        registerForm.reset();
        status.textContent = "Registration successful. Please log in with your username or email.";
        submit.textContent = "Registered";
        window.setTimeout(() => window.location.assign("/login.html"), 1400);
      } catch (error) {
        status.textContent = error.message || "Unable to register. Please try again.";
        status.classList.add("error");
        submit.disabled = false;
        submit.innerHTML = 'Register account <span>→</span>';
      }
    });
  }
});
