document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  // Mobile navigation
  const toggle = document.querySelector('.menu-btn');
  const links = document.querySelector('.navlinks');

  if (toggle && links) {
    toggle.addEventListener('click', () => {
      const open = links.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
  }

  // Copy buttons
  document.querySelectorAll('[data-copy]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const value = btn.getAttribute('data-copy');

      try {
        await navigator.clipboard.writeText(value);
        const old = btn.textContent;
        btn.textContent = 'Copied';
        setTimeout(() => btn.textContent = old, 1400);
      } catch (error) {
        btn.textContent = 'Copy unavailable';
      }
    });
  });

  // Contact form
  const contactForm = document.querySelector('#contact-form');

  if (contactForm) {
    const submit = contactForm.querySelector('#comment-submit');
    const status = contactForm.querySelector('#contact-status');

    contactForm.addEventListener('submit', async event => {
      event.preventDefault();
      status.textContent = 'Sending…';
      submit.disabled = true;

      const payload = {
        name: contactForm.querySelector('[name="name"]').value.trim(),
        email: contactForm.querySelector('[name="email"]').value.trim(),
        message: contactForm.querySelector('[name="message"]').value.trim(),
        company: contactForm.querySelector('[name="company"]').value.trim()
      };

      try {
        const response = await fetch('/api/comments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(result.error || 'The message could not be sent.');
        }

        contactForm.reset();
        status.textContent = 'Thank you. Your message has been submitted.';
      } catch (error) {
        status.textContent = error.message || 'Unable to send your message. Please try again.';
      } finally {
        submit.disabled = false;
      }
    });
  }

  // Public CMS Reader
  async function loadCMSContent() {
    const page = document.body.dataset.cmsPage;

    if (!page) return;

    try {
      const response = await fetch(
        '/api/content?page=' + encodeURIComponent(page),
        {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'Accept': 'application/json' }
        }
      );

      if (!response.ok) {
        throw new Error('CMS request failed: ' + response.status);
      }

      const result = await response.json();
      const content = result.content || {};

      const structuredRendered =
        window.VELTRON_CMS_RENDERER &&
        window.VELTRON_CMS_RENDERER.render(page, content);

      if (structuredRendered) {
        console.info('VELTRON structured CMS rendered:', page);
        return;
      }

      document.querySelectorAll('[data-cms-field]').forEach(element => {
        const key = element.dataset.cmsField;

        if (
          Object.prototype.hasOwnProperty.call(content, key) &&
          typeof content[key] === 'string'
        ) {
          element.textContent = content[key];
        }
      });

      console.info('VELTRON CMS loaded:', page);
    } catch (error) {
      console.warn('VELTRON CMS could not load:', error);
    }
  }

  loadCMSContent();

  // Footer year
  const year = document.querySelector('[data-year]');

  if (year) {
    year.textContent = new Date().getFullYear();
  }
});


// VELTRON public-member idle session: log out after 10 minutes without user activity.
(() => {
  "use strict";

  const IDLE_LIMIT_MS = 20 * 60 * 1000;
  const HEARTBEAT_INTERVAL_MS = 15 * 1000;
  const ACTIVITY_KEY = "veltron:lastActivityAt";
  const MEMBER_KEY = "veltron:memberSeen";

  let memoryActivityAt = 0;
  let lastHeartbeatAt = 0;
  let heartbeatInFlight = false;
  let endingSession = false;
  let idleTimer = null;

  function readLastActivity() {
    let stored = 0;
    try {
      stored = Number(localStorage.getItem(ACTIVITY_KEY)) || 0;
    } catch (error) {
      // Continue with the in-memory timestamp if browser storage is unavailable.
    }
    return Math.max(memoryActivityAt, stored);
  }

  function writeLastActivity(value) {
    memoryActivityAt = value;
    try {
      localStorage.setItem(ACTIVITY_KEY, String(value));
      localStorage.setItem(MEMBER_KEY, "1");
    } catch (error) {
      // The server-side expiry remains the security boundary.
    }
  }

  function endSession() {
    if (endingSession) return;
    endingSession = true;

    if (idleTimer) clearTimeout(idleTimer);

    fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: "{}"
    }).catch(() => {});

    window.location.replace("/login.html?reason=idle");
  }

  async function refreshServerSession() {
    if (endingSession || heartbeatInFlight) return;

    const now = Date.now();
    if (now - readLastActivity() >= IDLE_LIMIT_MS) {
      endSession();
      return;
    }

    if (now - lastHeartbeatAt < HEARTBEAT_INTERVAL_MS) return;

    heartbeatInFlight = true;
    lastHeartbeatAt = now;

    try {
      const response = await fetch("/api/auth/session", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: "{}"
      });

      if (response.status === 401) {
        endSession();
        return;
      }

      if (!response.ok) {
        lastHeartbeatAt = 0;
      }
    } catch (error) {
      lastHeartbeatAt = 0;
    } finally {
      heartbeatInFlight = false;
    }
  }

  function scheduleIdleCheck() {
    if (idleTimer) clearTimeout(idleTimer);

    const remaining = IDLE_LIMIT_MS - (Date.now() - readLastActivity());

    if (remaining <= 0) {
      endSession();
      return;
    }

    idleTimer = setTimeout(scheduleIdleCheck, remaining + 50);
  }

  function recordActivity() {
    if (endingSession) return;

    const now = Date.now();
    const previous = readLastActivity();

    if (!previous || now - previous >= IDLE_LIMIT_MS) {
      endSession();
      return;
    }

    if (now - previous >= 1000) {
      writeLastActivity(now);
    }

    scheduleIdleCheck();
    refreshServerSession();
  }

  // A valid protected page proves the member is signed in.
  try {
    localStorage.setItem(MEMBER_KEY, "1");
  } catch (error) {}

  const initialActivity = readLastActivity();

  if (!initialActivity) {
    writeLastActivity(Date.now());
  } else {
    memoryActivityAt = initialActivity;
    if (Date.now() - initialActivity >= IDLE_LIMIT_MS) {
      endSession();
      return;
    }
  }

  scheduleIdleCheck();

  ["pointerdown", "pointermove", "keydown", "click", "scroll", "touchstart", "input"].forEach(eventName => {
    window.addEventListener(eventName, recordActivity, { passive: true });
  });

  window.addEventListener("storage", event => {
    if (event.key === ACTIVITY_KEY && event.newValue) {
      const sharedTime = Number(event.newValue) || 0;
      if (sharedTime > memoryActivityAt) {
        memoryActivityAt = sharedTime;
        scheduleIdleCheck();
      }
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) scheduleIdleCheck();
  });

  window.addEventListener("pageshow", scheduleIdleCheck);
})();
