'use strict';

require('dotenv').config();

const required = ['GOOGLE_SERVICE_ACCOUNT_KEY_PATH', 'SPREADSHEET_ID'];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(
      `Missing required environment variable: ${key}\n` +
      `Copy .env.example to .env and fill in your values.`
    );
  }
}

module.exports = {
  google: {
    keyPath: process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH,
    spreadsheetId: process.env.SPREADSHEET_ID,
    sheetName: process.env.SHEET_NAME || 'Sheet1',
    cols: {
      name:   parseInt(process.env.COL_NAME   || '1', 10) - 1,
      phone:  parseInt(process.env.COL_PHONE  || '2', 10) - 1,
      status: parseInt(process.env.COL_STATUS || '3', 10) - 1,
    },
  },
  app: {
    port: parseInt(process.env.PORT || '3000', 10),
    defaultCountryCode: (process.env.DEFAULT_COUNTRY_CODE || '').trim(),
    checkInMessage:
      process.env.CHECK_IN_MESSAGE ||
      "Hi {name}! Time for check-in. Reply 1 if you're OK.",
  },
};
