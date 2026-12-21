document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  const bell = document.querySelector('#notification-bell');
  const panel = document.querySelector('#notification-panel');
  const closeButton = document.querySelector('#notification-close');
  const list = document.querySelector('#notification-list');
  const count = document.querySelector('.notification-count');
  const summary = document.querySelector('#notification-summary');
  const area = document.querySelector('.notification-area');

  if (!bell || !panel || !list || !area) return;

  // =====================================
  // PUBLIC NOTIFICATION API
  // =====================================

  const API_URL = '/api/notifications';

  let notifications = [];
  let loading = false;

  // =====================================
  // LOCAL READ STATUS
  // =====================================

  const READ_KEY = 'veltron:notification-read:v1';

  function loadReadIds() {
    try {
      const stored = JSON.parse(
        localStorage.getItem(READ_KEY) || '[]'
      );

      return new Set(
        Array.isArray(stored)
          ? stored.filter(id => typeof id === 'string')
          : []
      );

    } catch {
      return new Set();
    }
  }

  const readIds = loadReadIds();

  function markNotificationRead(id) {
    readIds.add(id);

    try {
      localStorage.setItem(
        READ_KEY,
        JSON.stringify([...readIds])
      );
    } catch {
      // Read status remains in memory for this page session.
    }

    renderNotifications();
  }

  // =====================================
  // DATE FORMAT
  // =====================================

  function formatDate(value) {
    if (value === null || value === undefined) {
      return 'No expiry';
    }

    const date = new Date(Number(value) * 1000);

    if (Number.isNaN(date.getTime())) {
      return 'Date unavailable';
    }

    return new Intl.DateTimeFormat('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: 'Asia/Dhaka'
    }).format(date);
  }

  // =====================================
  // GET ACTIVE UNREAD NOTIFICATIONS
  // =====================================

  function getVisibleNotifications() {
    const now = Math.floor(Date.now() / 1000);

    return notifications
      .filter(item => {
        const start = Number(item.start_at);

        const expire = item.expire_at === null
          ? null
          : Number(item.expire_at);

        const started =
          Number.isFinite(start) && start <= now;

        const notExpired =
          expire === null ||
          (Number.isFinite(expire) && expire > now);

        const unread = !readIds.has(item.id);

        return started && notExpired && unread;
      })
      .sort((a, b) =>
        Number(b.created_at) - Number(a.created_at)
      );
  }

  // =====================================
  // UPDATE BELL COUNT
  // =====================================

  function updateCount(items) {
    count.textContent =
      items.length > 99
        ? '99+'
        : String(items.length);

    count.hidden = items.length === 0;
  }

  // =====================================
  // CREATE NOTIFICATION CARD
  // =====================================

  function createCard(item) {
    const card = document.createElement('article');

    card.className = 'notification-card unread';

    const top = document.createElement('div');
    top.className = 'notification-card-top';

    const title = document.createElement('h3');
    title.textContent = item.title;

    const badge = document.createElement('span');
    badge.className = 'notification-badge';
    badge.textContent = 'NEW';

    top.append(title, badge);

    const date = document.createElement('p');
    date.className = 'notification-card-date';

    date.textContent =
      'Published: ' + formatDate(item.created_at);

    const message = document.createElement('p');
    message.className = 'notification-card-message';
    message.textContent = item.message;

    const expiry = document.createElement('small');
    expiry.className = 'notification-card-expiry';

    expiry.textContent =
      'Expires: ' + formatDate(item.expire_at);

    const markRead = document.createElement('button');

    markRead.type = 'button';
    markRead.className = 'notification-mark-read';
    markRead.textContent = 'Mark as read';

    markRead.addEventListener('click', () => {
      markNotificationRead(item.id);
    });

    card.append(
      top,
      date,
      message,
      expiry,
      markRead
    );

    return card;
  }

  // =====================================
  // RENDER NOTIFICATIONS
  // =====================================

  function renderNotifications() {
    list.replaceChildren();

    const visibleItems = getVisibleNotifications();

    updateCount(visibleItems);

    if (visibleItems.length === 0) {
      const empty = document.createElement('div');

      empty.className = 'notification-empty';
      empty.textContent = 'No new notifications right now.';

      list.append(empty);

      summary.textContent = '0 unread notifications';

      return;
    }

    visibleItems.forEach(item => {
      list.append(createCard(item));
    });

    summary.textContent =
      `${visibleItems.length} unread notifications`;
  }

  // =====================================
  // LOAD NOTIFICATIONS FROM D1 PUBLIC API
  // =====================================

  async function loadNotifications() {
    if (loading) return;

    loading = true;

    try {
      const response = await fetch(API_URL, {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          Accept: 'application/json'
        }
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || result.ok !== true) {
        throw new Error(
          result.error || 'Could not load notifications.'
        );
      }

      notifications = Array.isArray(result.notifications)
        ? result.notifications
        : [];

      renderNotifications();

    } catch (error) {
      list.replaceChildren();

      const errorMessage = document.createElement('div');

      errorMessage.className = 'notification-empty';
      errorMessage.textContent =
        'Unable to load notifications. Please try again.';

      list.append(errorMessage);

      count.hidden = true;

      summary.textContent = error.message;

    } finally {
      loading = false;
    }
  }

  // =====================================
  // OPEN / CLOSE NOTIFICATION PANEL
  // =====================================

  function closePanel() {
    panel.hidden = true;

    bell.setAttribute(
      'aria-expanded',
      'false'
    );
  }

  bell.addEventListener('click', async () => {
    const willOpen = panel.hidden;

    panel.hidden = !willOpen;

    bell.setAttribute(
      'aria-expanded',
      String(willOpen)
    );

    if (willOpen) {
      await loadNotifications();
    }
  });

  // =====================================
  // CLOSE BUTTON
  // =====================================

  if (closeButton) {
    closeButton.addEventListener(
      'click',
      closePanel
    );
  }

  // =====================================
  // CLICK OUTSIDE TO CLOSE
  // =====================================

  document.addEventListener('click', event => {
    if (!area.contains(event.target)) {
      closePanel();
    }
  });

  // =====================================
  // ESCAPE KEY
  // =====================================

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closePanel();
    }
  });

  // =====================================
  // AUTOMATIC REFRESH
  // =====================================

  // Check for new or expired notifications every minute.

  setInterval(() => {
    loadNotifications();
  }, 60000);

  // =====================================
  // INITIAL LOAD
  // =====================================

  loadNotifications();

});

/* =========================================
   VELTRON NOTIFICATION DETAILS PAGE
========================================= */

.notification-details-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #070b16;
}

.notification-page-header {
  border-bottom: 1px solid rgba(255,255,255,.10);
  background: rgba(7,11,22,.96);
}

.notification-page-nav {
  min-height: 76px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.notification-details-main {
  width: 100%;
  max-width: 900px;
  flex: 1;
  padding-top: 45px;
  padding-bottom: 70px;
}

.notification-back {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 22px;

  color: #8fc4ff;
  font-size: 14px;
  font-weight: 600;
  text-decoration: none;
}

.notification-back:hover {
  color: #ffffff;
}

.notification-details-card {
  padding: 34px;

  background: linear-gradient(
    145deg,
    rgba(22,39,70,.85),
    rgba(11,19,36,.98)
  );

  border: 1px solid rgba(255,255,255,.12);
  border-radius: 20px;

  box-shadow: 0 20px 60px rgba(0,0,0,.25);
}

.notification-details-header {
  margin-bottom: 16px;
}

.notification-details-source {
  display: inline-block;
  padding: 6px 10px;

  color: #9acbff;
  background: rgba(70,137,255,.12);

  border: 1px solid rgba(100,160,255,.20);
  border-radius: 30px;

  font-size: 11px;
  font-weight: 700;
  letter-spacing: .5px;
  text-transform: uppercase;
}

.notification-details-title {
  margin: 10px 0 22px;

  color: #f4f7ff;
  font-size: clamp(27px, 5vw, 40px);
  line-height: 1.3;
  overflow-wrap: anywhere;
}

.notification-details-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.notification-details-meta > div {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.notification-details-label {
  color: #8e9db7;
  font-size: 12px;
}

.notification-details-value {
  color: #d9e5f8;
  font-size: 13px;
  line-height: 1.6;
}

.notification-details-divider {
  height: 1px;
  margin: 28px 0;

  background: rgba(255,255,255,.12);
}

.notification-details-message-heading {
  margin: 0 0 16px;
  color: #f0f5ff;
  font-size: 18px;
}

.notification-details-message {
  color: #c5d2e8;
  font-size: 15px;
  line-height: 1.95;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.notification-details-state {
  padding: 45px 20px;
  color: #aab8ce;
  text-align: center;
  line-height: 1.8;
  font-size: 14px;
}

/* MOBILE */

@media (max-width: 600px) {
  .notification-page-nav {
    min-height: 65px;
  }

  .notification-details-main {
    padding-top: 25px;
    padding-bottom: 40px;
  }

  .notification-details-card {
    padding: 22px 18px;
    border-radius: 15px;
  }

  .notification-details-meta {
    grid-template-columns: 1fr;
    gap: 14px;
  }

  .notification-details-message {
    font-size: 14px;
  }
}
