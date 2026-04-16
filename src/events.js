'use strict';

const clients = new Set();

function addSSEClient(res) {
  clients.add(res);
}

function removeSSEClient(res) {
  clients.delete(res);
}

function broadcastSSE(data) {
  const payload = `data: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) {
    res.write(payload);
  }
}

module.exports = { addSSEClient, removeSSEClient, broadcastSSE };
