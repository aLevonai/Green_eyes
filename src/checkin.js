'use strict';

const config = require('./config');
const { getWorkers, updateWorkerStatus } = require('./sheets');
const { sendMessage, onMessage } = require('./whatsapp');
const { broadcastSSE } = require('./events');

// phone@c.us → { rowIndex, name, sentAt }
const pending = new Map();

const STATUS_MAP = {
  '1': 'OK',
};

async function startCheckin() {
  const workers = await getWorkers();
  pending.clear();

  const template = config.app.checkInMessage;
  let sent = 0;

  for (const worker of workers) {
    const text = template.replace('{name}', worker.name);
    try {
      await sendMessage(worker.phone, text);
      pending.set(worker.phone, {
        rowIndex: worker.rowIndex,
        name: worker.name,
        sentAt: new Date(),
      });
      sent++;
    } catch (err) {
      console.error(`Failed to send to ${worker.name} (${worker.phone}): ${err.message}`);
    }
  }

  broadcastSSE({ type: 'checkin_started', sent, total: workers.length });
  return { sent, total: workers.length };
}

async function handleInboundMessage(msg) {
  const senderId = msg.from;
  if (!pending.has(senderId)) return;

  const reply = msg.body.trim();
  const statusText = STATUS_MAP[reply];
  if (!statusText) return;

  const { rowIndex, name } = pending.get(senderId);

  try {
    await updateWorkerStatus(rowIndex, statusText);
    pending.delete(senderId);
    broadcastSSE({ type: 'status_update', name, status: statusText, pending: pending.size });
    console.log(`${name} checked in: ${statusText}`);
  } catch (err) {
    console.error(`Failed to update sheet for ${name}: ${err.message}`);
  }
}

function getPendingCount() {
  return pending.size;
}

onMessage(handleInboundMessage);

module.exports = { startCheckin, getPendingCount };
