/* Forms are one JSON file each in /Forms. The file holds the questions and
 * every response, so a form link can stay a normal Yoph file share while a
 * separate completion link never exposes the response list. */
const FormStore = (() => {
  const DIR = '/Forms';
  const APP = 'yoph-form';
  const uid = prefix => prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  function normalise(raw, path) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const questions = Array.isArray(data.questions) ? data.questions.map((item, index) => {
      const type = item && item.type === 'text' ? 'text' : 'choice';
      return {
        id: String(item && item.id || uid('q')),
        type,
        label: String(item && item.label || 'Question ' + (index + 1)),
        required: Boolean(item && item.required),
        multiple: type === 'choice' && Boolean(item && item.multiple),
        options: type === 'choice' && Array.isArray(item && item.options)
          ? item.options.map(option => String(option || '')).filter(Boolean)
          : [],
        placeholder: String(item && item.placeholder || ''),
        multiline: Boolean(item && item.multiline),
      };
    }) : [];
    const responses = Array.isArray(data.responses) ? data.responses.map(item => {
      const answers = {};
      const source = item && item.answers && typeof item.answers === 'object' ? item.answers : {};
      Object.keys(source).forEach(key => {
        const value = source[key];
        answers[key] = Array.isArray(value) ? value.map(String) : String(value == null ? '' : value);
      });
      return {
        id: String(item && item.id || uid('r')),
        at: String(item && item.at || new Date().toISOString()),
        user: item && item.user && item.user.username ? item.user : null,
        answers,
      };
    }) : [];
    const name = path ? path.split('/').pop().replace(/\.yophform$/i, '') : '';
    return {
      app: APP,
      version: 1,
      id: String(data.id || uid('f')),
      title: String(data.title || name || 'Untitled form'),
      description: String(data.description || ''),
      accepting: data.accepting !== false,
      questions,
      responses,
      createdAt: Number(data.createdAt) || Date.now(),
      updatedAt: Number(data.updatedAt) || Date.now(),
    };
  }

  function blank() {
    return {
      app: APP, version: 1, id: uid('f'), title: '', description: '', accepting: true,
      questions: [], responses: [], createdAt: Date.now(), updatedAt: Date.now(),
    };
  }

  function read(path) {
    const raw = VFS.readJSON(path, null);
    return raw ? normalise(raw, path) : null;
  }

  function canEdit(path) { return VFS.canWrite(path); }

  function shared(path) {
    const meta = VFS.meta(path);
    return meta && meta.access && meta.access !== 'owner' ? meta : null;
  }

  function list() {
    const own = VFS.children(DIR).filter(entry => !entry.dir && /\.yophform$/i.test(entry.name)).map(entry => entry.path);
    const sharedPaths = VFS.files().filter(path => /\.yophform$/i.test(path) && shared(path));
    return [...new Set(own.concat(sharedPaths))]
      .map(path => {
        const form = read(path);
        const stat = VFS.stat(path) || {};
        const meta = VFS.meta(path);
        return {
          path,
          name: path.split('/').pop().replace(/\.yophform$/i, ''),
          form: form || normalise({ title: path.split('/').pop().replace(/\.yophform$/i, '') }, path),
          mtime: stat.mtime || 0,
          size: stat.size || 0,
          writable: canEdit(path),
          sharedBy: meta && meta.access !== 'owner' && meta.owner ? (meta.owner.displayName || meta.owner.username) : '',
        };
      })
      .sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
  }

  async function load(path) {
    if (!path) return null;
    if (VFS.read(path)) return read(path);
    const meta = VFS.meta(path);
    if (!meta || !meta.id) return null;
    const data = await Cloud.call('forms.get', { fileId: meta.id });
    return data && data.form ? normalise(data.form, path) : null;
  }

  function uniquePath(title) {
    const clean = String(title || '').replace(/[\\/:*?"<>|]/g, '').trim() || 'Untitled form';
    let name = clean;
    let n = 2;
    while (VFS.stat(DIR + '/' + name + '.yophform')) name = clean + ' ' + n++;
    return DIR + '/' + name + '.yophform';
  }

  async function save(path, form) {
    const target = path || uniquePath(form.title);
    const next = normalise(Object.assign({}, form, { updatedAt: Date.now() }), target);
    await VFS.writeJSON(target, next);
    return target;
  }

  function question(id, type) {
    return {
      id: id || uid('q'),
      type: type === 'text' ? 'text' : 'choice',
      label: type === 'text' ? 'Your answer' : 'Choose one',
      required: false,
      multiple: false,
      options: type === 'text' ? [] : ['Option 1', 'Option 2'],
      placeholder: '',
      multiline: false,
    };
  }

  function answerText(value) {
    return Array.isArray(value) ? value.join(', ') : String(value == null ? '' : value);
  }

  function responseName(response) {
    return response && response.user ? (response.user.displayName || response.user.username) : 'No login';
  }

  function responseUser(response) {
    return response && response.user ? response.user.username : '';
  }

  function csv(form) {
    const questions = form.questions || [];
    const header = ['Submitted', 'Display name', 'Username', ...questions.map(item => item.label)];
    const rows = (form.responses || []).map(response => [
      response.at,
      responseName(response),
      responseUser(response) || 'No login',
      ...questions.map(item => answerText(response.answers && response.answers[item.id])),
    ]);
    const quote = value => '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
    return [header, ...rows].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n';
  }

  return {
    DIR, APP, blank, normalise, read, load, list, canEdit, uniquePath, save,
    question, answerText, responseName, responseUser, csv,
  };
})();
