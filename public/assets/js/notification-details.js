document.addEventListener('DOMContentLoaded', async () => {
  'use strict';

  const content = document.querySelector(
    '#notification-details-content'
  );

  const backLink = document.querySelector(
    '#back-to-notifications'
  );

  if (!content) return;

  // =====================================
  // CONFIGURATION
  // =====================================

  const API_URL = '/api/notifications';

  const READ_KEY = 'veltron:notification-read:v1';

  const params = new URLSearchParams(
    window.location.search
  );

  const notificationId = params.get('id');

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
      dateStyle: 'full',
      timeStyle: 'short',
      timeZone: 'Asia/Dhaka'
    }).format(date);
  }

  // =====================================
  // MARK AS READ
  // =====================================

  function markAsRead(id) {
    try {
      const stored = JSON.parse(
        localStorage.getItem(READ_KEY) || '[]'
      );

      const readIds = new Set(
        Array.isArray(stored)
          ? stored.filter(value => typeof value === 'string')
          : []
      );

      readIds.add(id);

      localStorage.setItem(
        READ_KEY,
        JSON.stringify([...readIds])
      );

      return true;

    } catch {
      return false;
    }
  }

  // =====================================
  // CREATE TEXT ELEMENT
  // =====================================

  function make(tag, className, value) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (value !== undefined) {
      element.textContent = value;
    }

    return element;
  }

  // =====================================
  // SHOW ERROR
  // =====================================

  function showMessage(message) {
    content.replaceChildren(
      make(
        'div',
        'notification-details-state',
        message
      )
    );

    document.title = 'Notification unavailable | VELTRON';
  }

  // =====================================
  // VALIDATE NOTIFICATION ID
  // =====================================

  if (!notificationId) {
    showMessage(
      'No notification was selected. Please return to the notification list.'
    );

    return;
  }

  // =====================================
  // LOAD NOTIFICATION FROM PUBLIC API
  // =====================================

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
        result.error || 'Unable to load notification.'
      );
    }

    const notifications = Array.isArray(result.notifications)
      ? result.notifications
      : [];

    const item = notifications.find(
      notification => notification.id === notificationId
    );

    if (!item) {
      showMessage(
        'This notification is no longer available. It may have expired or been archived.'
      );

      return;
    }

    // =====================================
    // MARK NOTIFICATION AS READ
    // =====================================

    markAsRead(item.id);

    // =====================================
    // UPDATE PAGE TITLE
    // =====================================

    document.title = `${item.title} | VELTRON Notifications`;

    // =====================================
    // BUILD DETAILS INTERFACE
    // =====================================

    const sourceLabel =
      item.source === 'daily_news'
        ? 'Daily News'
        : 'VELTRON Notice';

    const header = make(
      'div',
      'notification-details-header'
    );

    header.append(
      make(
        'span',
        'notification-details-source',
        sourceLabel
      )
    );

    const title = make(
      'h1',
      'notification-details-title',
      item.title
    );

    const meta = make(
      'div',
      'notification-details-meta'
    );

    const published = make('div');

    published.append(
      make('span', 'notification-details-label', 'Published'),
      make(
        'span',
        'notification-details-value',
        formatDate(item.created_at)
      )
    );

    const expiry = make('div');

    expiry.append(
      make('span', 'notification-details-label', 'Expires'),
      make(
        'span',
        'notification-details-value',
        formatDate(item.expire_at)
      )
    );

    meta.append(published, expiry);

    const divider = make(
      'div',
      'notification-details-divider'
    );

    const messageLabel = make(
      'h2',
      'notification-details-message-heading',
      'Notification Message'
    );

    const message = make(
      'div',
      'notification-details-message',
      item.message
    );

    // Build the page safely using textContent.
    content.replaceChildren(
      header,
      title,
      meta,
      divider,
      messageLabel,
      message
    );

  } catch (error) {
    showMessage(
      'Could not load this notification. Please try again.'
    );
  }

});
