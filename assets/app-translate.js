/* Translate: a small client for the free MyMemory API. Text is sent to that
 * service only when Translate is pressed; nothing is stored in the account. */
(() => {
  const LANGUAGES = [
    ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'],
    ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'], ['pl', 'Polish'],
    ['ru', 'Russian'], ['uk', 'Ukrainian'], ['tr', 'Turkish'], ['ar', 'Arabic'],
    ['fa', 'Persian'], ['hi', 'Hindi'], ['bn', 'Bengali'], ['ur', 'Urdu'],
    ['zh', 'Chinese'], ['ja', 'Japanese'], ['ko', 'Korean'], ['vi', 'Vietnamese'],
    ['th', 'Thai'], ['id', 'Indonesian'], ['ms', 'Malay'], ['tl', 'Filipino'],
    ['sw', 'Swahili'], ['ro', 'Romanian'], ['sv', 'Swedish'], ['da', 'Danish'],
    ['fi', 'Finnish'], ['cs', 'Czech'], ['el', 'Greek'], ['hu', 'Hungarian'],
  ];
  const API = 'https://api.mymemory.translated.net/get';
  const sourceLang = document.getElementById('source-lang');
  const targetLang = document.getElementById('target-lang');
  const sourceText = document.getElementById('source-text');
  const targetText = document.getElementById('target-text');
  const sourceCount = document.getElementById('source-count');
  const status = document.getElementById('translate-status');
  const translateButton = document.getElementById('translate');
  const copyButton = document.getElementById('copy');
  let busy = false;

  const nameOf = code => {
    const hit = LANGUAGES.find(([id]) => id === code);
    return hit ? hit[1] : code ? code.toUpperCase() : 'the source language';
  };

  function fillLanguages() {
    sourceLang.innerHTML = '<option value="">Detect language</option>'
      + LANGUAGES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
    targetLang.innerHTML = LANGUAGES.map(([id, label]) => `<option value="${id}">${label}</option>`).join('');
    sourceLang.value = 'en';
    targetLang.value = 'es';
  }

  function setStatus(message, kind) {
    status.textContent = message || '';
    status.className = 'translate-status' + (kind ? ' ' + kind : '');
  }

  function updateCount() {
    sourceCount.textContent = sourceText.value.length + ' / 500';
    copyButton.disabled = !targetText.value;
  }

  function clear() {
    sourceText.value = '';
    targetText.value = '';
    setStatus('');
    updateCount();
    sourceText.focus();
  }

  function swap() {
    const from = sourceLang.value;
    const to = targetLang.value;
    if (!from) {
      sourceLang.value = to;
      targetLang.value = to === 'en' ? 'es' : 'en';
    } else {
      sourceLang.value = to;
      targetLang.value = from;
    }
    const text = sourceText.value;
    sourceText.value = targetText.value;
    targetText.value = text;
    setStatus('');
    updateCount();
  }

  async function translate() {
    if (busy) return;
    const text = sourceText.value.trim();
    if (!text) {
      setStatus('Enter some text first.', 'error');
      sourceText.focus();
      return;
    }
    const from = sourceLang.value || 'Autodetect';
    const to = targetLang.value;
    if (from !== 'Autodetect' && from === to) {
      setStatus('Choose two different languages.', 'error');
      return;
    }

    busy = true;
    translateButton.disabled = true;
    translateButton.textContent = 'Translating…';
    setStatus('Translating…');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const query = new URLSearchParams({ q: text, langpair: from + '|' + to });
      const response = await fetch(API + '?' + query, { signal: controller.signal, headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('The translation service did not answer.');
      const data = await response.json();
      const translated = data && data.responseData && data.responseData.translatedText;
      if (!translated) throw new Error(data && data.responseDetails ? data.responseDetails : 'No translation came back.');
      targetText.value = translated;
      const detected = data.responseData.detectedLanguage;
      setStatus(detected ? 'Detected ' + nameOf(detected) + '.' : 'Translated.', 'ok');
    } catch (err) {
      targetText.value = '';
      setStatus(err.name === 'AbortError' ? 'The service took too long. Try again.' : err.message, 'error');
    } finally {
      clearTimeout(timer);
      busy = false;
      translateButton.disabled = false;
      translateButton.textContent = 'Translate';
      updateCount();
    }
  }

  async function copy() {
    if (!targetText.value) return;
    try {
      await navigator.clipboard.writeText(targetText.value);
      UI.toast('Translation copied.');
    } catch (_) {
      UI.toast('Could not copy the translation.');
    }
  }

  UI.boot({ active: 'translate' }).then(() => {
    document.getElementById('back').innerHTML = UI.icon('back');
    document.getElementById('swap').innerHTML = UI.icon('swap');
    copyButton.innerHTML = UI.icon('copy', 15) + 'Copy';
    translateButton.textContent = 'Translate';
    fillLanguages();
    updateCount();

    document.getElementById('clear').addEventListener('click', clear);
    document.getElementById('swap').addEventListener('click', swap);
    translateButton.addEventListener('click', translate);
    copyButton.addEventListener('click', copy);
    sourceText.addEventListener('input', updateCount);
    sourceText.addEventListener('keydown', event => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        translate();
      }
    });
  });
})();
