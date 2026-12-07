/* eslint-disable no-undef */
// Firebase Cloud Messaging Background Service Worker for Rehan Smart Soundbox
// Scope: /firebase-cloud-messaging-push-scope

importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js');

// Initialize Firebase Messaging using public non-secret web config from firebase-applet-config.json
fetch('/firebase-applet-config.json')
  .then((res) => (res.ok ? res.json() : null))
  .then((config) => {
    if (!config || !config.apiKey || !config.messagingSenderId) return;
    if (!firebase.apps.length) {
      firebase.initializeApp({
        apiKey: config.apiKey,
        authDomain: config.authDomain,
        projectId: config.projectId,
        storageBucket: config.storageBucket,
        messagingSenderId: config.messagingSenderId,
        appId: config.appId,
      });
    }

    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const data = payload?.data || {};
      // Only surface notifications explicitly tagged as backend-verified
      if (data.verificationStatus && data.verificationStatus !== 'verified') {
        return;
      }

      const amount = data.amount || '';
      const sender = data.senderInfo || 'UPI Customer';
      const ref = data.transactionRef || '';
      const title =
        payload?.notification?.title ||
        (amount ? `VERIFIED PAYMENT: ₹${amount}` : 'Rehan Smart Soundbox Alert');
      const body =
        payload?.notification?.body ||
        `Received from ${sender}${ref ? ` · Ref: ${ref}` : ''}`;

      return self.registration.showNotification(title, {
        body,
        icon: '/soundbox-192x192.png',
        badge: '/soundbox-192x192.png',
        tag: ref ? `rehan-verified-${ref}` : 'rehan-verified-alert',
        renotify: true,
        vibrate: [200, 80, 200],
        data: {
          url: '/',
          transactionRef: ref,
        },
      });
    });
  })
  .catch(() => {
    // Silent fallback when offline or config unavailable
  });

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
