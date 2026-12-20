(() => {
  "use strict";

  const form = document.getElementById("registration-form");
  const statusBox = document.getElementById("registration-status");
  const submitButton = document.getElementById("register-button");

  if (!form || !statusBox || !submitButton) {
    return;
  }
// VELTRON Notification Permission

const notificationConsent =
  document.getElementById("notification-consent");

const notificationPermissionStatus =
  document.getElementById("notification-permission-status");

if (notificationConsent) {

  notificationConsent.addEventListener("change", async () => {

    if (!notificationConsent.checked) {
      notificationPermissionStatus.textContent = "";
      return;
    }

    if (!("Notification" in window)) {
      notificationConsent.checked = false;

      notificationPermissionStatus.textContent =
        "Notifications are not supported by this browser.";

      return;
    }

    try {

      let permission = Notification.permission;

      if (permission === "default") {
        permission = await Notification.requestPermission();
      }

      if (permission === "granted") {

        notificationPermissionStatus.textContent =
          "VELTRON notification permission granted.";

      } else {

        notificationConsent.checked = false;

        notificationPermissionStatus.textContent =
          "Notification permission was not granted. You can still register.";

      }

    } catch (error) {

      notificationConsent.checked = false;

      notificationPermissionStatus.textContent =
        "Unable to enable notifications in this browser.";

    }

  });

}
  
  function showMessage(message, type) {
    statusBox.textContent = message;
    statusBox.className = "auth-status " + type;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    statusBox.textContent = "";
    statusBox.className = "auth-status";

    if (!form.reportValidity()) {
      return;
    }

    const fullName = document.getElementById("full-name").value.trim();
    const username = document.getElementById("username").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword =
      document.getElementById("confirm-password").value;

    const termsAccepted =
      document.getElementById("terms-accepted").checked;

    if (password !== confirmPassword) {
      showMessage("Passwords do not match.", "error");
      return;
    }

    if (!termsAccepted) {
      showMessage("Please accept the terms before registering.", "error");
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = "Creating Account...";

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "same-origin",
        body: JSON.stringify({
          fullName,
          username,
          email,
          password,
          termsAccepted: true
        })
      });

      let result = {};

      try {
        result = await response.json();
      } catch {
        throw new Error("The registration server returned an invalid response.");
      }

      if (!response.ok) {
        const errorMessages = {
          USERNAME_TAKEN: "This username is already registered.",
          EMAIL_TAKEN: "This email address is already registered.",
          VALIDATION_ERROR: "Please check your registration details.",
          RATE_LIMITED: "Too many attempts. Please try again later."
        };

        const message =
          errorMessages[result.code] ||
          result.message ||
          "Registration failed. Please try again.";

        showMessage(message, "error");
        return;
      }

      showMessage(
        "Your account has been created. You can now log in.",
        "success"
      );

      form.reset();

    } catch (error) {
      showMessage(
        "Registration service is unavailable. Please try again later.",
        "error"
      );

    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Create Account";
    }
  });

})();
