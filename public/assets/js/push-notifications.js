(() => {
  "use strict";

  // =====================================
  // VELTRON PUSH NOTIFICATION CLIENT
  // Desktop, Laptop and Mobile
  // =====================================

  const SERVICE_WORKER_URL = "/sw.js";
  const SERVICE_WORKER_SCOPE = "/";

  const CONFIG_URL = "/api/push/config";
  const SUBSCRIBE_URL = "/api/push/subscribe";
  const UNSUBSCRIBE_URL = "/api/push/unsubscribe";

  // =====================================
  // CHECK BROWSER SUPPORT
  // =====================================

  function isSupported() {
    return (
      window.isSecureContext &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window
    );
  }

  // =====================================
  // CONVERT BASE64URL PUBLIC KEY
  // =====================================

  function urlBase64ToUint8Array(base64String) {
    if (typeof base64String !== "string") {
      throw new Error("Invalid VAPID public key.");
    }

    const padding =
      "=".repeat((4 - (base64String.length % 4)) % 4);

    const base64 = (base64String + padding)
      .replace(/-/g, "+")
      .replace(/_/g, "/");

    const rawData = window.atob(base64);

    const output = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; i++) {
      output[i] = rawData.charCodeAt(i);
    }

    if (output.length !== 65 || output[0] !== 4) {
      throw new Error("Invalid VAPID public key format.");
    }

    return output;
  }

  // =====================================
  // GET PUBLIC VAPID KEY
  // =====================================

  async function getPublicVapidKey() {
    const response = await fetch(CONFIG_URL, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json"
      }
    });

    const result = await response.json().catch(() => null);

    if (
      !response.ok ||
      !result ||
      result.ok !== true ||
      typeof result.publicKey !== "string"
    ) {
      throw new Error(
        result?.error ||
        "Unable to load VELTRON Push configuration."
      );
    }

    return urlBase64ToUint8Array(result.publicKey);
  }

  // =====================================
  // REGISTER SERVICE WORKER
  // =====================================

  async function registerServiceWorker() {
    if (!isSupported()) {
      throw new Error(
        "Web Push is not supported by this browser."
      );
    }

    const registration =
      await navigator.serviceWorker.register(
        SERVICE_WORKER_URL,
        {
          scope: SERVICE_WORKER_SCOPE,
          updateViaCache: "none"
        }
      );

    await navigator.serviceWorker.ready;

    return registration;
  }

  // =====================================
  // CREATE OR REUSE PUSH SUBSCRIPTION
  // =====================================

  async function createSubscription() {
    if (!isSupported()) {
      throw new Error(
        "This device or browser does not support Web Push."
      );
    }

    if (Notification.permission !== "granted") {
      throw new Error(
        "Browser notification permission has not been granted."
      );
    }

    const applicationServerKey =
      await getPublicVapidKey();

    const registration =
      await registerServiceWorker();

    let subscription =
      await registration.pushManager.getSubscription();

    if (!subscription) {
      subscription =
        await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey
        });
    }

    if (!subscription) {
      throw new Error(
        "Unable to create Push Subscription."
      );
    }

    return subscription.toJSON();
  }

  // =====================================
  // SAVE SUBSCRIPTION TO USER ACCOUNT
  // =====================================

  async function syncSubscription() {
    if (!isSupported()) {
      throw new Error(
        "Web Push is not supported by this browser."
      );
    }

    if (Notification.permission !== "granted") {
      return {
        ok: false,
        skipped: true,
        message: "Notification permission is not granted."
      };
    }

    const registration =
      await navigator.serviceWorker.getRegistration(
        SERVICE_WORKER_SCOPE
      );

    if (!registration) {
      return {
        ok: false,
        skipped: true,
        message: "Service Worker is not registered."
      };
    }

    const subscription =
      await registration.pushManager.getSubscription();

    if (!subscription) {
      return {
        ok: false,
        skipped: true,
        message: "No Push Subscription exists."
      };
    }

    const response = await fetch(SUBSCRIBE_URL, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        subscription: subscription.toJSON()
      })
    });

    const result =
      await response.json().catch(() => null);

    if (!response.ok || !result || result.ok !== true) {
      throw new Error(
        result?.error ||
        "Could not save the Push Subscription."
      );
    }

    return {
      ok: true,
      message: "Push Subscription saved successfully."
    };
  }

  // =====================================
  // REMOVE PUSH SUBSCRIPTION
  // =====================================

  async function removeSubscription() {
    if (!("serviceWorker" in navigator)) {
      return false;
    }

    const registration =
      await navigator.serviceWorker.getRegistration(
        SERVICE_WORKER_SCOPE
      );

    if (!registration) {
      return false;
    }

    const subscription =
      await registration.pushManager.getSubscription();

    if (!subscription) {
      return false;
    }

    const endpoint = subscription.endpoint;

    let serverError = null;

    try {
      const response = await fetch(UNSUBSCRIBE_URL, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json"
        },
        body: JSON.stringify({ endpoint })
      });

      const result =
        await response.json().catch(() => null);

      if (!response.ok || !result || result.ok !== true) {
        serverError = new Error(
          result?.error ||
          "Could not update the server subscription."
        );
      }

    } catch (error) {
      serverError = error;
    }

    // Always attempt to disable the local subscription.
    const unsubscribed =
      await subscription.unsubscribe();

    if (serverError) {
      throw serverError;
    }

    return unsubscribed;
  }

  // =====================================
  // PUBLIC VELTRON PUSH API
  // =====================================

  window.VELTRON_PUSH = Object.freeze({
    isSupported,
    registerServiceWorker,
    createSubscription,
    syncSubscription,
    removeSubscription
  });

})();
