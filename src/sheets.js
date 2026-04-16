'use strict';

const { google } = require('googleapis');
const config = require('./config');

function getAuthClient() {
  return new google.auth.GoogleAuth({
    keyFile: config.google.keyPath,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
}

function colIndexToLetter(index) {
  let letter = '';
  let n = index + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function normalizePhone(raw) {
  const digits = String(raw).replace(/\D/g, '');
  const countryCode = config.app.defaultCountryCode;

  if (countryCode && digits.startsWith('0')) {
    return `${countryCode}${digits.slice(1)}@c.us`;
  }
  return `${digits}@c.us`;
}

async function getWorkers() {
  const auth = await getAuthClient().getClient();
  const sheets = google.sheets({ version: 'v4', auth });

  const response = await sheets.spreadsheets.values.get({
    spreadsheetId: config.google.spreadsheetId,
    range: `${config.google.sheetName}!A:Z`,
  });

  const rows = response.data.values || [];
  const dataRows = rows.slice(1);

  return dataRows
    .filter(row => row[config.google.cols.phone])
    .map((row, i) => ({
      rowIndex: i + 2,
      name: (row[config.google.cols.name] || '').trim(),
      phone: normalizePhone(row[config.google.cols.phone]),
      status: (row[config.google.cols.status] || '').trim(),
    }));
}

async function updateWorkerStatus(rowIndex, status) {
  const auth = await getAuthClient().getClient();
  const sheets = google.sheets({ version: 'v4', auth });

  const col = colIndexToLetter(config.google.cols.status);
  const range = `${config.google.sheetName}!${col}${rowIndex}`;

  await sheets.spreadsheets.values.update({
    spreadsheetId: config.google.spreadsheetId,
    range,
    valueInputOption: 'RAW',
    requestBody: { values: [[status]] },
  });
}

module.exports = { getWorkers, updateWorkerStatus };
