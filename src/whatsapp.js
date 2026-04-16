'use strict';

const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const { broadcastSSE } = require('./events');

let status = 'DISCONNECTED';
let currentQR = null;
const messageHandlers = [];

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: '.wwebjs_auth' }),
  puppeteer: {
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  },
});

client.on('qr', async (qr) => {
  try {
    currentQR = await qrcode.toDataURL(qr);
    status = 'QR_PENDING';
    broadcastSSE({ type: 'whatsapp_status', status });
    console.log('WhatsApp QR ready — open http://localhost:3000 to scan');
  } catch (err) {
    console.error('Failed to generate QR image:', err.message);
  }
});

client.on('ready', () => {
  status = 'READY';
  currentQR = null;
  broadcastSSE({ type: 'whatsapp_status', status });
  console.log('WhatsApp connected and ready');
});

client.on('disconnected', (reason) => {
  status = 'DISCONNECTED';
  currentQR = null;
  broadcastSSE({ type: 'whatsapp_status', status });
  console.log('WhatsApp disconnected:', reason);
});

client.on('message', (msg) => {
  for (const handler of messageHandlers) {
    handler(msg);
  }
});

function getStatus() {
  return { status, qr: currentQR };
}

async function sendMessage(whatsappId, text) {
  if (status !== 'READY') {
    throw new Error('WhatsApp is not connected');
  }
  await client.sendMessage(whatsappId, text);
}

function onMessage(handler) {
  messageHandlers.push(handler);
}

async function init() {
  console.log('Initializing WhatsApp client...');
  await client.initialize();
}

module.exports = { init, getStatus, sendMessage, onMessage };
