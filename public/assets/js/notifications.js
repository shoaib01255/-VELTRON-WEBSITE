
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
  // NOTIFICATION DATA
  // =====================================

  // No sample messages.
  // Real notifications will come from the Admin Backend API later.

  let notifications = [];

  // =====================================
  // DATE FORMAT
  // =====================================

  function formatDate(value) {
    const date = new Date(value);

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
  // ACTIVE NOTIFICATIONS ONLY
  // =====================================

  function getActiveNotifications() {
    const now = Date.now();

    return notifications
      .filter(item => {
        const start = new Date(item.startAt).getTime();
        const expire = new Date(item.expiresAt).getTime();

        return (
          !item.read &&
          Number.isFinite(start) &&
          Number.isFinite(expire) &&
          start <= now &&
          now < expire
        );
      })
      .sort((a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt)
      );
  }

  // =====================================
  // UPDATE BELL COUNT
  // =====================================

  function updateCount(activeItems) {
    const unread = activeItems.length;

    count.textContent = unread > 99
      ? '99+'
      : String(unread);

    count.hidden = unread === 0;
  }

  // =====================================
  // MARK NOTIFICATION AS READ
  // =====================================

  function markNotificationRead(id) {
    const item = notifications.find(
      notification => notification.id === id
    );

    if (!item || item.read) return;

    item.read = true;

    renderNotifications();
  }

  // =====================================
  // CREATE NOTIFICATION CARD
  // =====================================

  function createCard(item) {
    const card = document.createElement('article');

    card.className = 'notification-card';

    if (!item.read) {
      card.classList.add('unread');
    }

    const top = document.createElement('div');
    top.className = 'notification-card-top';

    const title = document.createElement('h3');
    title.textContent = item.title;

    top.append(title);

    if (!item.read) {
      const badge = document.createElement('span');

      badge.className = 'notification-badge';
      badge.textContent = 'NEW';

      top.append(badge);
    }

    const date = document.createElement('p');

    date.className = 'notification-card-date';
    date.textContent =
      'Published: ' + formatDate(item.createdAt);

    const message = document.createElement('p');

    message.className = 'notification-card-message';
    message.textContent = item.message;

    const expiry = document.createElement('small');

    expiry.className = 'notification-card-expiry';
    expiry.textContent =
      'Expires: ' + formatDate(item.expiresAt);

    card.append(
      top,
      date,
      message,
      expiry
    );

    // MARK AS READ
    if (!item.read) {
      const markRead = document.createElement('button');

      markRead.type = 'button';
      markRead.className = 'notification-mark-read';

      markRead.textContent = 'Mark as read';

      markRead.addEventListener('click', () => {
        markNotificationRead(item.id);
      });

      card.append(markRead);
    }

    return card;
  }

  // =====================================
  // RENDER NOTIFICATION LIST
  // =====================================

  function renderNotifications() {
    list.replaceChildren();

    const activeItems = getActiveNotifications();

    updateCount(activeItems);

    if (activeItems.length === 0) {
      const empty = document.createElement('div');

      empty.className = 'notification-empty';
      empty.textContent = 'No new notifications right now.';

      list.append(empty);

      summary.textContent = '0 active notifications';

      return;
    }

    activeItems.forEach(item => {
      list.append(createCard(item));
    });

    summary.textContent =
      `${activeItems.length} unread notifications`;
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

  bell.addEventListener('click', () => {
    const willOpen = panel.hidden;

    panel.hidden = !willOpen;

    bell.setAttribute(
      'aria-expanded',
      String(willOpen)
    );

    if (willOpen) {
      renderNotifications();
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
  // CLOSE WHEN CLICKING OUTSIDE
  // =====================================

  document.addEventListener('click', event => {
    if (!area.contains(event.target)) {
      closePanel();
    }
  });

  // =====================================
  // CLOSE WITH ESCAPE KEY
  // =====================================

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closePanel();
    }
  });

  // =====================================
  // AUTOMATIC EXPIRY DISPLAY CHECK
  // =====================================

  setInterval(() => {
    renderNotifications();
  }, 30000);

  // =====================================
  // INITIAL RENDER
  // =====================================

  renderNotifications();

});
