/* Yoph AI — Gemini with file tools, plus the chat store. */
const AI = (() => {
  const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';
  const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
  const FALLBACK_MODELS = ['gemini-3.8-flash', 'gemini-3.1-flash-lite'];
  const REQUEST_TIMEOUT_MS = 45000;
  const MAX_STEPS = 8;
  const READ_LIMIT = 24000;

  const SYSTEM = `You are Yoph AI, the assistant built into Yoph Suite: a private workspace that runs in the user's own browser.

You can read and change the user's files with the tools you have been given. Paths are absolute and start with "/".

Where things live:
- /documents — written documents. ".yophdoc" holds HTML, ".md" holds Markdown.
- /drawings — drawings saved as ".yophpaint".
- /data — the other apps' own data. planner.json is {"tasks":[{"id","title","status","priority","created"}]} with status today|doing|done and priority low|normal|high. calendar.json and timeline.json are {"events":[{"id","date","title"}]} with date as YYYY-MM-DD. Edit these files directly, keep the JSON valid, and give anything you add a new id.
- /chats — conversation history. Leave it alone.
- Anything else is a normal folder the user made.

Your tools are named exactly: list_files, read_file, write_file, create_folder, rename_file, delete_file. Use those names verbatim.

How to work:
- Read a file before you change it. List a folder before you guess at its contents. If the user mentions the planner, calendar or timeline, the file is under /data — look there before saying it does not exist.
- Do the task with a tool call, then say what you did in one or two short sentences, naming the files you touched.
- Never say you changed, added or deleted something unless a tool call in this turn did it. If a tool failed or you could not finish, say so plainly.
- When asked for a document, write the finished text, not a description of it and not a placeholder.
- Prefer one well-made file over several thin ones.
- If a tool fails, say what failed and try one other approach. Do not loop.
- Match the user's tone. Skip preamble, skip summaries of what you are about to do.
- Reply in plain prose. Short lists are fine. No headings unless the user asks for a document.`;

  const TOOL_DECLS = {
    list_files: {
      name: 'list_files',
      description: 'List the folders and files inside a folder.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: 'Absolute folder path, for example /documents. Defaults to /.' } },
      },
    },
    read_file: {
      name: 'read_file',
      description: 'Read the full contents of a text file.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: 'Absolute file path.' } },
        required: ['path'],
      },
    },
    write_file: {
      name: 'write_file',
      description: 'Create a file, or replace an existing file completely. Parent folders are created as needed. Content is always a string: to write JSON, pass the JSON text as a string.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Absolute file path, including extension.' },
          content: { type: 'string', description: 'The full new contents of the file, as text.' },
        },
        required: ['path', 'content'],
      },
    },
    create_folder: {
      name: 'create_folder',
      description: 'Create a folder and any missing parents.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: 'Absolute folder path.' } },
        required: ['path'],
      },
    },
    rename_file: {
      name: 'rename_file',
      description: 'Move or rename a file or folder.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Current absolute path.' },
          new_path: { type: 'string', description: 'New absolute path.' },
        },
        required: ['path', 'new_path'],
      },
    },
    delete_file: {
      name: 'delete_file',
      description: 'Delete a file, or a folder and everything inside it.',
      parameters: {
        type: 'object',
        properties: { path: { type: 'string', description: 'Absolute path to remove.' } },
        required: ['path'],
      },
    },
  };

  const READ_TOOLS = ['list_files', 'read_file'];
  const WRITE_TOOLS = ['write_file', 'create_folder', 'rename_file', 'delete_file'];

  function config() { return UI.aiConfig(); }
  function ready() {
    const cfg = config();
    return Boolean(cfg.key || cfg.proxy) && cfg.access !== 'off';
  }
  function needsKey() { return !config().key && !config().proxy; }

  function declarations(access) {
    const names = access === 'read' ? READ_TOOLS : access === 'write' ? READ_TOOLS.concat(WRITE_TOOLS) : [];
    return names.map(n => TOOL_DECLS[n]);
  }

  /* tools ---------------------------------------------------------------- */
  function describe(path) {
    const entries = VFS.children(path);
    const folders = entries.filter(e => e.dir).map(e => e.path);
    const files = entries.filter(e => !e.dir).map(e => ({ path: e.path, bytes: e.size }));
    return JSON.stringify({ path, folders, files });
  }

  function runTool(name, args) {
    switch (name) {
      case 'list_files':
        return describe(args.path || '/');
      case 'read_file': {
        const text = VFS.read(args.path);
        if (text == null) return 'No such file: ' + args.path;
        return text.length > READ_LIMIT
          ? text.slice(0, READ_LIMIT) + '\n\n[truncated at ' + READ_LIMIT + ' characters]'
          : text;
      }
      case 'write_file': {
        const path = VFS.normalise(args.path);
        const before = VFS.read(path);
        VFS.write(path, args.content == null ? '' : String(args.content));
        return (before == null ? 'Created ' : 'Updated ') + path + ' (' + String(args.content || '').length + ' characters).';
      }
      case 'create_folder':
        VFS.mkdir(args.path);
        return 'Folder ready: ' + VFS.normalise(args.path);
      case 'rename_file':
        if (!VFS.stat(args.path)) return 'No such path: ' + args.path;
        VFS.rename(args.path, args.new_path);
        return 'Moved ' + args.path + ' to ' + args.new_path + '.';
      case 'delete_file':
        if (!VFS.stat(args.path)) return 'No such path: ' + args.path;
        VFS.remove(args.path);
        return 'Deleted ' + args.path + '.';
      default:
        return 'Unknown tool: ' + name;
    }
  }

  /* request -------------------------------------------------------------- */
  function modelChain(configured) {
    const chain = [configured || DEFAULT_MODEL, ...FALLBACK_MODELS];
    return chain.filter((m, i) => m && chain.indexOf(m) === i);
  }

  function retryable(status, message) {
    return status === 429 || status >= 500 ||
      /no longer available|not found|deprecated|high demand|overloaded|unavailable/i.test(message || '');
  }

  async function callModel(contents) {
    const cfg = config();
    const decls = declarations(cfg.access);
    const body = {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents,
      generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
    };
    if (decls.length) {
      body.tools = [{ functionDeclarations: decls }];
      body.toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
    }

    let lastError = null;
    for (const model of modelChain(cfg.model)) {
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), REQUEST_TIMEOUT_MS);
      try {
        /* The proxy is a plain POST on purpose: text/plain needs no CORS
         * preflight, which Apps Script cannot answer. */
        const res = cfg.proxy
          ? await fetch(cfg.proxy, {
              method: 'POST',
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify({ model, body }),
              signal: stop.signal,
            })
          : await fetch(`${ENDPOINT}/${model}:generateContent`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
              body: JSON.stringify(body),
              signal: stop.signal,
            });
        const data = await res.json().catch(() => null);
        if (data === null) {
          throw new Error(cfg.proxy
            ? 'The assistant service did not answer properly. Try again, or add your own key in Settings.'
            : `Request failed (${res.status}).`);
        }
        const error = data.error;
        if (res.ok && !error) return data;
        const status = (error && error.code) || res.status;
        if (status === 401 || status === 403) {
          throw new Error(cfg.key === UI.aiBuiltinKey()
            ? 'The key built into this page is no longer valid. Add your own in Settings.'
            : 'That key was rejected. Check it in Settings.');
        }
        const message = (error && error.message) || `Request failed (${status})`;
        lastError = new Error(message);
        if (!retryable(status, message)) break;
      } catch (err) {
        lastError = new Error(err.name === 'AbortError' ? `${model} did not answer in time.` : err.message);
        if (err.name !== 'AbortError') break;
      } finally {
        clearTimeout(timer);
      }
    }
    throw lastError;
  }

  async function send({ contents, onEvent }) {
    if (needsKey()) throw new Error('Add a Google AI Studio key in Settings first.');
    const cfg = config();
    if (cfg.access === 'off') throw new Error('The assistant has no file access. Turn it on in Settings.');

    const history = contents;
    let steps = 0;
    let retries = 0;
    let reply = '';

    while (steps < MAX_STEPS) {
      const data = await callModel(history);
      const candidate = (data.candidates || [])[0] || {};
      const parts = (candidate.content && candidate.content.parts) || [];
      const text = parts.filter(p => typeof p.text === 'string').map(p => p.text).join('').trim();
      const calls = parts.filter(p => p.functionCall);
      const reason = String(candidate.finishReason || '').toLowerCase();

      /* An empty or malformed turn is not conversation: retry it instead of keeping it. */
      if (!text && !calls.length && retries < 2) {
        retries += 1;
        continue;
      }
      if (!text && !calls.length) {
        throw new Error('The model stopped without an answer (' + (reason || 'empty response') + '). Try again, or ask in smaller steps.');
      }

      history.push({ role: 'model', parts });

      if (calls.length && cfg.access !== 'off') {
        const responses = calls.map(c => {
          const name = c.functionCall.name;
          const args = c.functionCall.args || {};
          let result;
          try { result = runTool(name, args); }
          catch (err) { result = 'Error: ' + err.message; }
          if (onEvent) onEvent({ type: 'tool', name, args, result });
          return { functionResponse: { name, response: { result } } };
        });
        history.push({ role: 'user', parts: responses });
        steps += 1;
        continue;
      }

      if (!text) {
        throw new Error('The model stopped without an answer (' + (reason || 'empty response') + '). Try again, or ask in smaller steps.');
      }
      reply = text;
      break;
    }

    if (!reply) reply = 'I ran out of steps before I could answer. Ask me to continue.';
    return { reply, contents: history };
  }

  /* chats ---------------------------------------------------------------- */
  const DIR = '/chats';

  function slug(text) {
    return String(text || '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'chat';
  }

  function list() {
    if (!VFS.ready) return [];
    return VFS.children(DIR)
      .filter(e => !e.dir && e.name.endsWith('.json'))
      .map(e => {
        const chat = VFS.readJSON(e.path, null);
        return chat ? { id: chat.id || e.name.replace('.json', ''), title: chat.title || 'Untitled', updated: chat.updated || e.mtime, count: (chat.messages || []).length } : null;
      })
      .filter(chat => chat && chat.count > 0)
      .sort((a, b) => (b.updated || 0) - (a.updated || 0));
  }

  function create() {
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const chat = { id, title: 'New chat', created: Date.now(), updated: Date.now(), messages: [], contents: [] };
    save(chat);
    return chat;
  }

  function load(id) {
    return VFS.readJSON(`${DIR}/${id}.json`, null);
  }

  function save(chat) {
    chat.updated = Date.now();
    if (chat.messages && chat.messages.length && chat.title === 'New chat') {
      const first = chat.messages.find(m => m.role === 'user');
      if (first) chat.title = first.text.slice(0, 60);
    }
    VFS.writeJSON(`${DIR}/${chat.id}.json`, chat);
    return chat;
  }

  function remove(id) {
    VFS.remove(`${DIR}/${id}.json`);
  }

  return { ready, needsKey, config, send, list, create, load, save, remove, slug };
})();
