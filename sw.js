importScripts('https://www.gstatic.com/firebasejs/8.10.1/firebase-app.js');
importScripts('https://www.gstatic.com/firebasejs/8.10.1/firebase-messaging.js');

firebase.initializeApp({
  apiKey: "AIzaSyCky4oagSJTfXbPxPX9J4kdyEGweU-M8",
  authDomain: "case-6c.firebaseapp.com",
  databaseURL: "https://case-6c-default-rtdb.firebaseio.com",
  projectId: "case-6c",
  storageBucket: "case-6c.firebasestorage.app",
  messagingSenderId: "554722363818",
  appId: "1:554722363818:web:8288303fb810ff9154c3d3"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('Получено фоновое сообщение: ', payload);
  const d = payload.data || {};
  if (d.type === 'call') {
    self.registration.showNotification('📞 Входящий звонок', {
      body: d.body || 'Вам звонят',
      tag: 'call-' + d.callId,
      requireInteraction: true,
      vibrate: [500, 250, 500, 250, 500],
      data: { kind: 'call', callId: d.callId, caller: d.caller },
      actions: [
        { action: 'answer', title: '✅ Ответить' },
        { action: 'decline', title: '❌ Отклонить' }
      ]
    });
  }
});
/* ============================================================
   Casey Chat — Service Worker
   Принимает команды от index.html через postMessage
   и показывает системные уведомления с кнопками.
   ============================================================ */

const CACHE_NAME = 'casey-chat-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

/* ------------------------------------------------------------
   Сообщения от страницы
   ------------------------------------------------------------ */
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SHOW_CALL_NOTIFICATION') {
    event.waitUntil(showCallNotification(data.payload));
  }
  if (data.type === 'SHOW_MESSAGE_NOTIFICATION') {
    event.waitUntil(showMessageNotification(data.payload));
  }
  if (data.type === 'CLOSE_CALL_NOTIFICATION') {
    event.waitUntil(closeCallNotification(data.payload));
  }
});

/* ------------------------------------------------------------
   Входящий звонок
   ------------------------------------------------------------ */
async function showCallNotification(payload) {
  const { callId, caller, video } = payload || {};
  if (!callId || !caller) return;

  const existing = await self.registration.getNotifications({ tag: 'call-' + callId });
  if (existing && existing.length) return;

  await self.registration.showNotification(
    video ? '📹 Видеозвонок' : '📞 Входящий звонок',
    {
      tag: 'call-' + callId,
      renotify: true,
      requireInteraction: true,
      silent: false,
      vibrate: [500, 250, 500, 250, 500, 250, 500],
      body: '@' + caller + ' звонит вам…',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { kind: 'call', callId, caller, video: !!video, url: '/' },
      actions: [
        { action: 'answer',  title: '✅ Ответить'  },
        { action: 'decline', title: '❌ Отклонить' }
      ]
    }
  );
}

async function closeCallNotification(payload) {
  const callId = payload && payload.callId;
  if (!callId) return;
  const list = await self.registration.getNotifications({ tag: 'call-' + callId });
  list.forEach(n => n.close());
}

/* ------------------------------------------------------------
   Новое сообщение
   ------------------------------------------------------------ */
async function showMessageNotification(payload) {
  const { chatId, from, text } = payload || {};
  if (!chatId || !from) return;

  await self.registration.showNotification(
    '💬 @' + from,
    {
      tag: 'msg-' + chatId,
      renotify: true,
      silent: false,
      vibrate: [120],
      body: String(text || '').slice(0, 160),
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      data: { kind: 'msg', chatId, from, url: '/' }
    }
  );
}

/* ------------------------------------------------------------
   Клик по уведомлению / кнопке
   ------------------------------------------------------------ */
self.addEventListener('notificationclick', (event) => {
  const notif = event.notification;
  const d = notif.data || {};
  const action = event.action;

  event.notification.close();

  event.waitUntil((async () => {
    const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });

    if (allClients.length) {
      const client = allClients[0];

      if (action === 'answer' && d.kind === 'call') {
        client.postMessage({ type: 'CALL_ANSWER_FROM_NOTIFICATION', callId: d.callId, caller: d.caller });
        return client.focus();
      }
      if (action === 'decline' && d.kind === 'call') {
        client.postMessage({ type: 'CALL_DECLINE_FROM_NOTIFICATION', callId: d.callId });
        return;
      }
      if (d.kind === 'msg') {
        client.postMessage({ type: 'OPEN_CHAT_FROM_NOTIFICATION', chatId: d.chatId, from: d.from });
        return client.focus();
      }
      return client.focus();
    }

    if (action === 'answer' && d.kind === 'call') {
      return self.clients.openWindow('/?action=answer&callId=' + encodeURIComponent(d.callId));
    }
    if (action === 'decline' && d.kind === 'call') {
      return;
    }
    return self.clients.openWindow('/');
  })());
});
