(() => {
  "use strict";

  // =====================================
  // SELECT FORM ELEMENTS
  // =====================================

  const form = document.getElementById("registration-form");
  const statusBox = document.getElementById("registration-status");
  const submitButton = document.getElementById("register-button");

  const notificationConsent =
    document.getElementById("notification-consent");

  const notificationPermissionStatus =
    document.getElementById("notification-permission-status");

  if (!form || !statusBox || !submitButton) {
    return;
  }

  // =====================================
  // MESSAGE HELPER
  // =====================================

  function showMessage(message, type) {
    statusBox.textContent = message;
    statusBox.className = "auth-status " + type;
  }

  function showPermissionMessage(message) {
    if (notificationPermissionStatus) {
      notificationPermissionStatus.textContent = message;
    }
  }

  // =====================================
  // NOTIFICATION PERMISSION STATE
  // =====================================

  let permissionRequest = Promise.resolve(false);

  if (notificationConsent) {
    notificationConsent.addEventListener("change", () => {

      // User disabled notification consent.
      if (!notificationConsent.checked) {
        permissionRequest = Promise.resolve(false);
        showPermissionMessage("");
        return;
      }

      // Check secure context.
      if (!window.isSecureContext) {
        notificationConsent.checked = false;

        permissionRequest = Promise.resolve(false);

        showPermissionMessage(
          "Notifications require a secure HTTPS connection."
        );

        return;
      }

      // Check browser support.
      if (!("Notification" in window)) {
        notificationConsent.checked = false;

        permissionRequest = Promise.resolve(false);

        showPermissionMessage(
          "Notifications are not supported by this browser."
        );

        return;
      }

      // Request browser permission.
      permissionRequest = (async () => {
        try {
          let permission = Notification.permission;

          if (permission === "default") {
            permission = await Notification.requestPermission();
          }

          if (permission === "granted") {
            showPermissionMessage(
              "VELTRON notification permission granted."
            );

            return true;
          }

          notificationConsent.checked = false;

          showPermissionMessage(
            "Notification permission was not granted. You can still register."
          );

          return false;

        } catch (error) {
          notificationConsent.checked = false;

          showPermissionMessage(
            "Unable to enable notifications in this browser."
          );

          return false;
        }
      })();
    });
  }

  // =====================================
  // REGISTRATION FORM
  // =====================================

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    statusBox.textContent = "";
    statusBox.className = "auth-status";

    if (!form.reportValidity()) {
      return;
    }

    // =====================================
    // READ REGISTRATION INFORMATION
    // =====================================

    const fullName =
      document.getElementById("full-name").value.trim();

    const username =
      document.getElementById("username").value.trim();

    const email =
      document.getElementById("email").value.trim();

    const password =
      document.getElementById("password").value;

    const confirmPassword =
      document.getElementById("confirm-password").value;

    const termsAccepted =
      document.getElementById("terms-accepted").checked;

    // =====================================
    // PASSWORD VALIDATION
    // =====================================

    if (password !== confirmPassword) {
      showMessage("Passwords do not match.", "error");
      return;
    }

    // =====================================
    // TERMS VALIDATION
    // =====================================

    if (!termsAccepted) {
      showMessage(
        "Please accept the terms before registering.",
        "error"
      );

      return;
    }

    // =====================================
    // WAIT FOR NOTIFICATION PERMISSION
    // =====================================

    if (notificationConsent?.checked) {
      const permissionGranted = await permissionRequest;

      if (
        !permissionGranted ||
        !("Notification" in window) ||
        Notification.permission !== "granted"
      ) {
        notificationConsent.checked = false;

        showPermissionMessage(
          "Browser notification permission is unavailable. You can still register."
        );
      }
    }

    // =====================================
    // DETERMINE USER CONSENT
    // =====================================

    const wantsNotifications = Boolean(
      notificationConsent &&
      notificationConsent.checked &&
      "Notification" in window &&
      Notification.permission === "granted"
    );

    // =====================================
    // DISABLE SUBMIT BUTTON
    // =====================================

    submitButton.disabled = true;
    submitButton.textContent = "Creating Account...";

    try {

      // =====================================
      // SEND REGISTRATION REQUEST
      // =====================================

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
          termsAccepted: true,
          notificationConsent: wantsNotifications
        })
      });

      // =====================================
      // READ SERVER RESPONSE
      // =====================================

      let result = {};

      try {
        result = await response.json();
      } catch {
        throw new Error(
          "The registration server returned an invalid response."
        );
      }

      if (!response.ok) {
        const errorMessages = {
          USERNAME_TAKEN:
            "This username is already registered.",

          EMAIL_TAKEN:
            "This email address is already registered.",

          VALIDATION_ERROR:
            "Please check your registration details.",

          RATE_LIMITED:
            "Too many attempts. Please try again later."
        };

        const message =
          errorMessages[result.code] ||
          result.message ||
          "Registration failed. Please try again.";

        showMessage(message, "error");
        return;
      }

      // =====================================
      // REGISTRATION SUCCESS
      // =====================================

      showMessage(
        "Your account has been created. You can now log in.",
        "success"
      );

      showPermissionMessage(
        wantsNotifications
          ? "Notification consent saved successfully."
          : ""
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
