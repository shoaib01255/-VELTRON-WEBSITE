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

  // Public member sign-out control.
  if (links && !links.querySelector('[data-user-logout]')) {
    const signOut = document.createElement('button');
    signOut.type = 'button';
    signOut.className = 'nav-signout';
    signOut.dataset.userLogout = 'true';
    signOut.textContent = 'Sign out';
    signOut.addEventListener('click', async () => {
      signOut.disabled = true;
      try {
        const response = await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store'
        });
        if (!response.ok) throw new Error('Sign out failed.');
        window.location.replace('/auth.html');
      } catch {
        signOut.disabled = false;
        signOut.textContent = 'Try sign out again';
      }
    });
    links.append(signOut);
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
