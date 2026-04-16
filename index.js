'use strict';

require('./src/config');

const { init: initWhatsApp } = require('./src/whatsapp');
const { app } = require('./src/server');
const config = require('./src/config');

// Register inbound message handler
require('./src/checkin');

const PORT = config.app.port;

app.listen(PORT, '0.0.0.0', () => {
  const { networkInterfaces } = require('os');
  const nets = networkInterfaces();
  let lanIP = null;
  for (const ifaces of Object.values(nets)) {
    for (const iface of ifaces) {
      if (iface.family === 'IPv4' && !iface.internal) {
        lanIP = iface.address;
        break;
      }
    }
    if (lanIP) break;
  }

  console.log(`\nGreen Eyes is running`);
  console.log(`  Local:   http://localhost:${PORT}`);
  if (lanIP) console.log(`  Network: http://${lanIP}:${PORT}  ← open this on your phone`);
  console.log('');
});

initWhatsApp().catch((err) => {
  console.error('Failed to initialize WhatsApp:', err.message);
  process.exit(1);
});
