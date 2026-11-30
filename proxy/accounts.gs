/**
 * Account API for Yoph Suite — the completed version of the script you pasted.
 *
 * Same contract: POST {call, username, email, password, displayname}, answers
 * {status, code, message} with HTTP 200 (Apps Script cannot set a status code, so the
 * client reads `status`, never the HTTP code).
 *
 * What this adds to yours: the sheet write you left out, a lock around the
 * check-then-append (two people signing up at once otherwise both pass the duplicate
 * test), an email format check, a password length floor, a duplicate email check, and
 * doGet so you can see from a browser that the deployment is alive.
 *
 * Sheet layout, "Accounts Overveiw", row 1 is the header:
 *   A created (ISO)   B username   C email   D display name   E salt   F hash   G rounds
 *
 * Codes: 1 no/invalid payload, 2 no call type, 3 sheet not found, 4 unknown call,
 * 5 missing fields, 6 username taken, 7 busy, 8 email taken, 9 email malformed,
 * 10 password too short.
 */

const SPREADSHEET_ID = '1M76I9tsJpl2e5RRmTuPMxjvfYG5MVksFF4xJwqS9kK0';
const ACCOUNTS_SHEET_NAME = 'Accounts Overveiw';
const COLUMNS = 7;
const HASH_ROUNDS = 20000;
const MIN_PASSWORD = 8;

function doGet() {
  return sendJson({ status: 'success', message: 'Account API is up.' });
}

function doPost(e) {
  if (!e || !e.postData || !e.postData.contents) return fail(1, 'No parameters provided.');

  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return fail(1, 'Invalid JSON payload.');
  }

  if (!data.call) return fail(2, 'No call type.');

  let ss;
  try {
    ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  } catch (err) {
    return fail(3, 'Yoph Data failed to load.');
  }

  switch (data.call) {
    case 'Create-Account':
      return handleCreateAccount(ss, data);
    default:
      return fail(4, 'Call type invalid.');
  }
}

function handleCreateAccount(ss, data) {
  const username = String(data.username || '').trim();
  const email = String(data.email || '').trim();
  const password = String(data.password || '');
  const displayName = String(data.displayname || '').trim();

  if (!username || !email || !password || !displayName) return fail(5, 'Parameters for call not met.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail(9, 'That email does not look right.');
  if (password.length < MIN_PASSWORD) return fail(10, 'Password must be at least ' + MIN_PASSWORD + ' characters.');

  const sheet = ss.getSheetByName(ACCOUNTS_SHEET_NAME);
  if (!sheet) return fail(3, 'Accounts sheet not found.');

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return fail(7, 'Busy. Try again in a moment.');

  try {
    const rows = readAccounts(sheet);
    const name = username.toLowerCase();
    const mail = email.toLowerCase();
    if (rows.some(row => row.username === name)) return fail(6, 'Username already exists.');
    if (rows.some(row => row.email === mail)) return fail(8, 'That email already has an account.');

    const salt = Utilities.getUuid();
    sheet.appendRow([
      new Date().toISOString(),
      username,
      email,
      displayName,
      salt,
      hashPassword(password, salt),
      HASH_ROUNDS,
    ]);
    return sendJson({ status: 'success', message: 'Account created successfully.' });
  } finally {
    lock.releaseLock();
  }
}

function readAccounts(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  return sheet
    .getRange(2, 1, lastRow - 1, COLUMNS)
    .getValues()
    .map(row => ({
      username: String(row[1] || '').trim().toLowerCase(),
      email: String(row[2] || '').trim().toLowerCase(),
    }));
}

/**
 * Salted SHA-256, stretched. Apps Script has no PBKDF2 or bcrypt, so this is the
 * strongest thing available without shipping a library. Rounds are stored per row, so
 * raising HASH_ROUNDS later does not invalidate existing accounts.
 */
function hashPassword(password, salt) {
  let bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + password,
    Utilities.Charset.UTF_8
  );
  for (let i = 0; i < HASH_ROUNDS; i++) {
    bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes, Utilities.Charset.UTF_8);
  }
  return bytes.map(byte => (byte < 0 ? 256 + byte : byte).toString(16).padStart(2, '0')).join('');
}

function fail(code, message) {
  return sendJson({ status: 'error', code: code, message: message });
}

function sendJson(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
