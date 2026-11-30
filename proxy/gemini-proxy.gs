/**
 * Gemini proxy for Yoph Suite.
 *
 * The page posts {model, body} here and this script forwards it to the
 * Generative Language API, so the key stays on Google's side and no visitor
 * needs one. Deploy it as a web app — Execute as: me, Who has access: anyone —
 * then paste the /exec URL into AI_PROXY in assets/ui.js.
 */

const API_KEY = '';

// Models the page may ask for. Anything else is refused, so a stray caller
// cannot spend this key on something expensive.
const ALLOWED = [
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
];

const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/';
const MAX_BODY = 200000;   // characters of JSON accepted from the page
const DAILY_LIMIT = 3000;  // generateContent calls per day, across everyone

function json(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function fail(message, code) {
  return json({ error: { code: code || 400, message: message, status: 'PROXY' } });
}

/** Counts calls per day so a runaway visitor cannot drain the key. */
function underLimit() {
  const props = PropertiesService.getScriptProperties();
  const today = Utilities.formatDate(new Date(), 'UTC', 'yyyy-MM-dd');
  const used = Number(props.getProperty('calls:' + today) || 0);
  if (used >= DAILY_LIMIT) return false;
  props.setProperty('calls:' + today, String(used + 1));
  return true;
}

function doGet() {
  return json({ ok: true, models: ALLOWED, dailyLimit: DAILY_LIMIT });
}

function doPost(e) {
  if (!API_KEY) return fail('No API key set in the script.', 500);
  if (!e || !e.postData || !e.postData.contents) return fail('Empty request.');

  const raw = e.postData.contents;
  if (raw.length > MAX_BODY) return fail('Request too large.', 413);

  let request;
  try { request = JSON.parse(raw); } catch (err) { return fail('Body was not JSON.'); }

  const model = String(request.model || '');
  if (ALLOWED.indexOf(model) === -1) return fail('Model not allowed: ' + model);
  if (!request.body || typeof request.body !== 'object') return fail('Missing body.');
  if (!underLimit()) return fail('Daily limit reached. Try again tomorrow.', 429);

  let response;
  try {
    response = UrlFetchApp.fetch(ENDPOINT + model + ':generateContent', {
      method: 'post',
      contentType: 'application/json',
      headers: { 'x-goog-api-key': API_KEY },
      payload: JSON.stringify(request.body),
      muteHttpExceptions: true,
    });
  } catch (err) {
    return fail('Could not reach Google: ' + err.message, 502);
  }

  try {
    return json(JSON.parse(response.getContentText()));
  } catch (err) {
    return fail('Google answered with ' + response.getResponseCode() + '.', 502);
  }
}
