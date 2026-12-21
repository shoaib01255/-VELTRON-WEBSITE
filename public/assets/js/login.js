(() => {
  "use strict";

  // =====================================
  // SELECT LOGIN ELEMENTS
  // =====================================

  const form = document.getElementById("login-form");

  const identifierInput =
    document.getElementById("login-identifier");

  const passwordInput =
    document.getElementById("login-password");

  const statusBox =
    document.getElementById("login-status");

  const submitButton =
    document.getElementById("login-button");

  if (
    !form ||
    !identifierInput ||
    !passwordInput ||
    !statusBox ||
    !submitButton
  ) {
    return;
  }

  // =====================================
  // DISPLAY LOGIN MESSAGES
  // =====================================

  function showMessage(message, type) {
    statusBox.textContent = message;
    statusBox.className = "auth-status " + type;
  }

  // =====================================
  // CONNECT VELTRON PUSH SUBSCRIPTION
  // =====================================

  async function connectPushSubscription(consent) {

    // Do not create subscriptions without account consent.
    if (consent !== true) {
      return;
    }

    // Browser support check.
    if (
      !("Notification" in window) ||
      Notification.permission !== "granted"
    ) {
      return;
    }

    const push = window.VELTRON_PUSH;

    if (
      !push ||
      typeof push.createSubscription !== "function" ||
      typeof push.syncSubscription !== "function"
    ) {
      console.warn(
        "VELTRON Push client is not available."
      );

      return;
    }

    try {

      // Create or reuse this browser's subscription.
      await push.createSubscription();

      // Save subscription against the authenticated account.
      const result = await push.syncSubscription();

      if (!result || result.ok !== true) {
        console.warn(
          "VELTRON Push subscription was not synchronized.",
          result
        );

        return;
      }

      console.info(
        "VELTRON Push subscription connected successfully."
      );

    } catch (error) {

      // Push failure must never prevent account login.
      console.warn(
        "VELTRON Push setup could not be completed:",
        error
      );

    }
  }

  // =====================================
  // HANDLE LOGIN SUBMISSION
  // =====================================

  form.addEventListener("submit", async (event) => {

    event.preventDefault();

    statusBox.textContent = "";
    statusBox.className = "auth-status";

    if (!form.reportValidity()) {
      return;
    }

    const identifier =
      identifierInput.value.trim();

    const password =
      passwordInput.value;

    if (!identifier || !password) {

      showMessage(
        "Please enter your username/email and password.",
        "error"
      );

      return;
    }

    submitButton.disabled = true;

    submitButton.textContent = "Checking Account...";

    try {

      // =====================================
      // AUTHENTICATE USER
      // =====================================

      const response = await fetch("/api/auth/login", {

        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        credentials: "same-origin",

        body: JSON.stringify({
          identifier,
          password
        })

      });

      // =====================================
      // READ SERVER RESPONSE
      // =====================================

      let result = {};

      try {

        result = await response.json();

      } catch {

        if (response.status === 404) {
          throw new Error("LOGIN_SERVICE_NOT_READY");
        }

        throw new Error("INVALID_SERVER_RESPONSE");

      }

      if (!response.ok) {

        const messages = {

          INVALID_CREDENTIALS:
            "Username/email or password is incorrect.",

          ACCOUNT_DISABLED:
            "This account is currently unavailable.",

          RATE_LIMITED:
            "Too many login attempts. Please try again later."

        };

        const message =
          messages[result.code] ||
          result.message ||
          "Login failed. Please try again.";

        showMessage(message, "error");

        return;
      }

      if (result.ok !== true) {

        showMessage(
          "Unable to verify your login.",
          "error"
        );

        return;
      }

      // =====================================
      // LOGIN SUCCESS
      // =====================================

      showMessage(
        "Login successful. Opening VELTRON...",
        "success"
      );

      // =====================================
      // UPDATE MEMBER ACTIVITY
      // =====================================

      try {

        localStorage.setItem(
          "veltron:memberSeen",
          "1"
        );

        localStorage.setItem(
          "veltron:lastActivityAt",
          String(Date.now())
        );

      } catch (error) {

        // Server-side session remains authoritative.

      }

      // =====================================
      // CONNECT PUSH SUBSCRIPTION
      // =====================================

      await connectPushSubscription(
        result.notificationConsent === true
      );

      // =====================================
      // OPEN MAIN WEBSITE
      // =====================================

      window.location.assign("/home.html");

    } catch (error) {

      if (
        error.message === "LOGIN_SERVICE_NOT_READY"
      ) {

        showMessage(
          "Login service is not available yet.",
          "error"
        );

      } else {

        showMessage(
          "Unable to connect to the login service. Please try again.",
          "error"
        );

      }

    } finally {

      submitButton.disabled = false;

      submitButton.textContent = "Login to Account";

    }

  });

})();
