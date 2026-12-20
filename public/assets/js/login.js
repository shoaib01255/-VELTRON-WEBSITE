
(() => {
  "use strict";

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


  // Display login messages
  function showMessage(message, type) {

    statusBox.textContent = message;

    statusBox.className = "auth-status " + type;

  }


  // Handle login submission
  form.addEventListener("submit", async (event) => {

    event.preventDefault();

    statusBox.textContent = "";

    statusBox.className = "auth-status";


    if (!form.reportValidity()) {
      return;
    }


    const identifier = identifierInput.value.trim();

    const password = passwordInput.value;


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


      let result = {};

      try {

        result = await response.json();

      } catch {

        if (response.status === 404) {

          throw new Error(
            "LOGIN_SERVICE_NOT_READY"
          );

        }

        throw new Error(
          "INVALID_SERVER_RESPONSE"
        );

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


      showMessage(
        "Login successful. Opening VELTRON...",
        "success"
      );


      // Start the 10-minute idle session clock after successful authentication
      try {
        localStorage.setItem("veltron:memberSeen", "1");
        localStorage.setItem("veltron:lastActivityAt", String(Date.now()));
      } catch (error) {
        // The server-side session remains authoritative.
      }

      // Open the main website after successful authentication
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
