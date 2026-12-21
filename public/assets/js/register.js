(() => {
  "use strict";

  // =====================================
  // SELECT REGISTRATION ELEMENTS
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
  // MESSAGE HELPERS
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
  // PUSH PERMISSION STATE
  // =====================================

  let permissionPromise = Promise.resolve(false);
  let permissionAttempt = 0;

  // =====================================
  // NOTIFICATION CONSENT CHANGE
  // =====================================

  if (notificationConsent) {
    notificationConsent.addEventListener("change", () => {

      const currentAttempt = ++permissionAttempt;

      // User disabled notification consent.
      if (!notificationConsent.checked) {

        permissionPromise = Promise.resolve(false);

        showPermissionMessage("");

        return;
      }

      // Check HTTPS.
      if (!window.isSecureContext) {

        notificationConsent.checked = false;

        permissionPromise = Promise.resolve(false);

        showPermissionMessage(
          "Notifications require a secure HTTPS connection."
        );

        return;
      }

      // Check browser support.
      if (!window.VELTRON_PUSH?.isSupported()) {

        notificationConsent.checked = false;

        permissionPromise = Promise.resolve(false);

        showPermissionMessage(
          "Push notifications are not supported by this browser."
        );

        return;
      }

      // =====================================
      // REQUEST BROWSER PERMISSION
      // =====================================

      permissionPromise = (async () => {

        try {

          let permission = Notification.permission;

          if (permission === "default") {
            permission = await Notification.requestPermission();
          }

          // Ignore outdated permission attempts.
          if (currentAttempt !== permissionAttempt) {
            return false;
          }

          if (permission !== "granted") {

            notificationConsent.checked = false;

            showPermissionMessage(
              "Notification permission was not granted. You can still register."
            );

            return false;
          }

          showPermissionMessage(
            "Permission granted. Preparing VELTRON notifications..."
          );

          // =====================================
          // CREATE LOCAL PUSH SUBSCRIPTION
          // =====================================

          try {

            const subscription =
              await window.VELTRON_PUSH.createSubscription();

            // Ignore outdated attempts.
            if (currentAttempt !== permissionAttempt) {

              await window.VELTRON_PUSH
                .removeSubscription()
                .catch(() => {});

              return false;
            }

            if (!subscription) {
              throw new Error(
                "Push subscription could not be created."
              );
            }

            showPermissionMessage(
              "VELTRON notifications are enabled on this device. Finish registration and log in to connect your account."
            );

          } catch (error) {

            // Permission is still valid.
            // Subscription can be retried after configuration.

            console.warn(
              "VELTRON Push setup:",
              error
            );

            showPermissionMessage(
              "Browser permission granted. Device setup will be completed when Push configuration is ready."
            );
          }

          return true;

        } catch (error) {

          if (currentAttempt === permissionAttempt) {

            notificationConsent.checked = false;

            showPermissionMessage(
              "Unable to enable notifications in this browser."
            );
          }

          return false;
        }

      })();

    });
  }

  // =====================================
  // REGISTRATION FORM SUBMISSION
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

      showMessage(
        "Passwords do not match.",
        "error"
      );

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
    // WAIT FOR PERMISSION REQUEST
    // =====================================

    if (notificationConsent?.checked) {
      await permissionPromise;
    }

    // =====================================
    // DETERMINE EXPLICIT CONSENT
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

      form.reset();

      permissionPromise = Promise.resolve(false);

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
