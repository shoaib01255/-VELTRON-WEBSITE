"use strict";

// =====================================
// VELTRON SERVICE WORKER
// Desktop, Laptop and Mobile Web Push
// =====================================

const DEFAULT_TITLE = "VELTRON";

const DEFAULT_ICON =
  "/assets/images/veltron-logo-4k.png";

const DEFAULT_BADGE =
  "/assets/images/favicon.png";

const DEFAULT_FALLBACK_URL =
  "/home.html?showNotifications=1#notifications";

// =====================================
// INSTALL EVENT
// =====================================

self.addEventListener("install", event => {
  event.waitUntil(self.skipWaiting());
});

// =====================================
// ACTIVATE EVENT
// =====================================

self.addEventListener("activate", event => {
  event.waitUntil(self.clients.claim());
});

// =====================================
// SAFE NOTIFICATION URL
// =====================================

function getSafeNotificationUrl(rawUrl, notificationId) {
  let candidate = "";

  if (
    typeof rawUrl === "string" &&
    rawUrl.trim()
  ) {
    candidate = rawUrl.trim();

  } else if (
    typeof notificationId === "string" &&
    notificationId.trim()
  ) {
    candidate =
      "/notification.html?id=" +
      encodeURIComponent(notificationId.trim());
  } else {
    candidate = DEFAULT_FALLBACK_URL;
  }

  try {
    const url = new URL(candidate, self.location.origin);

    // Only allow URLs from the VELTRON website.
    if (url.origin !== self.location.origin) {
      throw new Error("External notification URL rejected.");
    }

    if (
      url.protocol !== "https:" &&
      url.protocol !== "http:"
    ) {
      throw new Error("Invalid notification URL protocol.");
    }

    return url.href;

  } catch {
    return new URL(
      DEFAULT_FALLBACK_URL,
      self.location.origin
    ).href;
  }
}

// =====================================
// PARSE PUSH PAYLOAD
// =====================================

function parsePushPayload(event) {
  if (!event.data) {
    return {};
  }

  try {
    const payload = event.data.json();

    if (
      payload &&
      typeof payload === "object" &&
      !Array.isArray(payload)
    ) {
      return payload;
    }

    return {};

  } catch {
    try {
      return {
        body: event.data.text()
      };
    } catch {
      return {};
    }
  }
}

// =====================================
// RECEIVE PUSH NOTIFICATION
// =====================================

self.addEventListener("push", event => {

  event.waitUntil(
    (async () => {

      const payload = parsePushPayload(event);

      const title =
        typeof payload.title === "string" &&
        payload.title.trim()
          ? payload.title.trim().slice(0, 150)
          : DEFAULT_TITLE;

      const message =
        typeof payload.body === "string"
          ? payload.body
          : typeof payload.message === "string"
            ? payload.message
            : "A new VELTRON update is available.";

      const body = message.slice(0, 5000);

      const notificationId =
        typeof payload.notificationId === "string"
          ? payload.notificationId
          : typeof payload.id === "string"
            ? payload.id
            : "";

      const notificationUrl =
        getSafeNotificationUrl(
          payload.url,
          notificationId
        );

      const options = {
        body,

        icon: DEFAULT_ICON,

        badge: DEFAULT_BADGE,

        data: {
          url: notificationUrl,
          notificationId: notificationId || null
        },

        renotify: false
      };

      if (notificationId) {
        options.tag =
          "veltron-" + notificationId.slice(0, 100);
      }

      await self.registration.showNotification(
        title,
        options
      );

    })()
  );

});

// =====================================
// CLICK NOTIFICATION
// =====================================

self.addEventListener("notificationclick", event => {

  event.notification.close();

  const notificationData =
    event.notification.data || {};

  const destination =
    getSafeNotificationUrl(
      notificationData.url,
      notificationData.notificationId
    );

  event.waitUntil(
    (async () => {

      const windowClients =
        await self.clients.matchAll({
          type: "window",
          includeUncontrolled: true
        });

      // Try to navigate an existing VELTRON tab.
      for (const client of windowClients) {

        try {
          const clientUrl = new URL(client.url);

          if (clientUrl.origin !== self.location.origin) {
            continue;
          }

          if (typeof client.navigate === "function") {

            const navigatedClient =
              await client.navigate(destination);

            if (navigatedClient) {
              return await navigatedClient.focus();
            }
          }

          if (client.url === destination) {
            return await client.focus();
          }

        } catch {
          // Continue searching for another available tab.
        }
      }

      // Open a new VELTRON tab if needed.
      if (self.clients.openWindow) {
        return await self.clients.openWindow(destination);
      }

    })()
  );

});
