'use strict';

const express = require('express');
const { addSSEClient, removeSSEClient } = require('./events');
const { getStatus } = require('./whatsapp');
const { getWorkers } = require('./sheets');
const { startCheckin, getPendingCount } = require('./checkin');

const app = express();
app.use(express.json());

// ── SSE ──────────────────────────────────────────────────────────────────────

app.get('/api/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  addSSEClient(res);
  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 30_000);

  req.on('close', () => {
    removeSSEClient(res);
    clearInterval(heartbeat);
  });
});

// ── API ───────────────────────────────────────────────────────────────────────

app.get('/api/status', async (req, res) => {
  const { status } = getStatus();
  let workers = [];
  try {
    workers = await getWorkers();
  } catch (_) {}
  res.json({ whatsapp: status, workers, pending: getPendingCount() });
});

app.get('/qr', (req, res) => {
  const { qr } = getStatus();
  res.json({ qr });
});

app.post('/api/checkin', async (req, res) => {
  try {
    const result = await startCheckin();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ── Dashboard HTML ────────────────────────────────────────────────────────────

app.get('/', (req, res) => {
  res.setHeader('Content-Type', 'text/html');
  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Green Eyes — Check-in</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #f0f2f5;
      color: #111;
      min-height: 100vh;
    }

    header {
      background: #128c7e;
      color: #fff;
      padding: 16px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 10;
    }

    header h1 { font-size: 1.2rem; font-weight: 700; }

    #wa-badge {
      font-size: 0.75rem;
      font-weight: 600;
      padding: 4px 10px;
      border-radius: 999px;
      background: #555;
      color: #fff;
      transition: background 0.3s;
    }
    #wa-badge.READY       { background: #25d366; }
    #wa-badge.QR_PENDING  { background: #ffc107; color: #000; }
    #wa-badge.DISCONNECTED{ background: #e53935; }

    main { padding: 20px; max-width: 900px; margin: 0 auto; }

    #qr-section {
      display: none;
      text-align: center;
      margin: 24px 0;
      padding: 24px;
      background: #fff;
      border-radius: 12px;
      box-shadow: 0 1px 4px rgba(0,0,0,.1);
    }
    #qr-section p { margin-bottom: 12px; color: #555; font-size: 0.9rem; }
    #qr-img { width: 220px; height: 220px; }

    .controls {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 20px;
      flex-wrap: wrap;
    }

    #btn-checkin {
      background: #128c7e;
      color: #fff;
      border: none;
      padding: 12px 24px;
      border-radius: 8px;
      font-size: 1rem;
      font-weight: 600;
      cursor: pointer;
      transition: opacity 0.2s;
    }
    #btn-checkin:disabled { opacity: 0.5; cursor: not-allowed; }

    #pending-badge {
      display: none;
      background: #fff3cd;
      color: #856404;
      border: 1px solid #ffc107;
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 0.85rem;
      font-weight: 600;
    }

    #workers-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 12px;
    }

    .worker-card {
      background: #fff;
      border-radius: 10px;
      padding: 14px 16px;
      box-shadow: 0 1px 3px rgba(0,0,0,.08);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .worker-name { font-weight: 600; font-size: 0.95rem; }

    .status-pill {
      font-size: 0.75rem;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 999px;
      align-self: flex-start;
      background: #e0e0e0;
      color: #444;
    }
    .status-pill.OK          { background: #d4edda; color: #155724; }
    .status-pill.pending     { background: #fff3cd; color: #856404; }
    .status-pill.empty       { background: #e0e0e0; color: #444; }

    #empty-msg {
      color: #888;
      font-size: 0.9rem;
      margin-top: 8px;
    }
  </style>
</head>
<body>

<header>
  <h1>Green Eyes</h1>
  <span id="wa-badge" class="DISCONNECTED">Disconnected</span>
</header>

<main>
  <div id="qr-section">
    <p>Scan this QR code with WhatsApp on your phone.<br>
       <strong>WhatsApp &rarr; Linked Devices &rarr; Link a Device</strong></p>
    <img id="qr-img" src="" alt="WhatsApp QR Code" />
  </div>

  <div class="controls">
    <button id="btn-checkin" disabled>Send Check-in</button>
    <span id="pending-badge"></span>
  </div>

  <div id="workers-grid"></div>
  <p id="empty-msg" style="display:none">No workers found in the sheet. Make sure your sheet has at least one row with a name and phone number.</p>
</main>

<script>
  const waBadge     = document.getElementById('wa-badge');
  const qrSection   = document.getElementById('qr-section');
  const qrImg       = document.getElementById('qr-img');
  const btnCheckin  = document.getElementById('btn-checkin');
  const pendingBadge= document.getElementById('pending-badge');
  const grid        = document.getElementById('workers-grid');
  const emptyMsg    = document.getElementById('empty-msg');

  // ── Helpers ──────────────────────────────────────────────────────────────

  function setWAStatus(status) {
    const labels = { READY: 'Connected', QR_PENDING: 'Scan QR Code', DISCONNECTED: 'Disconnected' };
    waBadge.textContent = labels[status] || status;
    waBadge.className = status;
    btnCheckin.disabled = status !== 'READY';

    if (status === 'QR_PENDING') {
      fetchQR();
      qrSection.style.display = 'block';
    } else {
      qrSection.style.display = 'none';
    }
  }

  function fetchQR() {
    fetch('/qr').then(r => r.json()).then(d => {
      if (d.qr) qrImg.src = d.qr;
    });
  }

  function renderWorkers(workers) {
    grid.innerHTML = '';
    if (!workers || workers.length === 0) {
      emptyMsg.style.display = 'block';
      return;
    }
    emptyMsg.style.display = 'none';
    for (const w of workers) {
      const card = document.createElement('div');
      card.className = 'worker-card';
      card.dataset.phone = w.phone;
      const pillClass = w.status === 'OK' ? 'OK' : w.status ? 'empty' : 'empty';
      card.innerHTML = \`
        <span class="worker-name">\${escHtml(w.name)}</span>
        <span class="status-pill \${pillClass}">\${escHtml(w.status || '—')}</span>
      \`;
      grid.appendChild(card);
    }
  }

  function updateWorkerCard(name, status) {
    const cards = grid.querySelectorAll('.worker-card');
    for (const card of cards) {
      const nameEl = card.querySelector('.worker-name');
      if (nameEl && nameEl.textContent === name) {
        const pill = card.querySelector('.status-pill');
        pill.textContent = status;
        pill.className = 'status-pill ' + (status === 'OK' ? 'OK' : 'empty');
        return;
      }
    }
  }

  function updatePendingBadge(count) {
    if (count > 0) {
      pendingBadge.textContent = \`Awaiting \${count} \${count === 1 ? 'reply' : 'replies'}\`;
      pendingBadge.style.display = 'inline-block';
    } else {
      pendingBadge.style.display = 'none';
    }
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Initial load ─────────────────────────────────────────────────────────

  fetch('/api/status')
    .then(r => r.json())
    .then(data => {
      setWAStatus(data.whatsapp);
      renderWorkers(data.workers);
      updatePendingBadge(data.pending);
    })
    .catch(() => {});

  // ── SSE ───────────────────────────────────────────────────────────────────

  const evtSource = new EventSource('/api/events');
  evtSource.onmessage = (e) => {
    const data = JSON.parse(e.data);
    if (data.type === 'whatsapp_status') setWAStatus(data.status);
    if (data.type === 'checkin_started') updatePendingBadge(data.sent);
    if (data.type === 'status_update') {
      updateWorkerCard(data.name, data.status);
      updatePendingBadge(data.pending);
    }
  };

  // ── Send check-in ─────────────────────────────────────────────────────────

  btnCheckin.addEventListener('click', async () => {
    btnCheckin.disabled = true;
    btnCheckin.textContent = 'Sending…';
    try {
      const res = await fetch('/api/checkin', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unknown error');
      btnCheckin.textContent = \`Sent to \${data.sent}/\${data.total}\`;
      setTimeout(() => { btnCheckin.textContent = 'Send Check-in'; btnCheckin.disabled = false; }, 3000);
    } catch (err) {
      btnCheckin.textContent = 'Error — try again';
      setTimeout(() => { btnCheckin.textContent = 'Send Check-in'; btnCheckin.disabled = false; }, 3000);
      console.error(err);
    }
  });
</script>
</body>
</html>`);
});

module.exports = { app };
