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
- /data — the other apps' own data. Prefer the planner and calendar tools over editing these files by hand.
  planner.json is {"lists":[{"id","name"}],"tasks":[{"id","listId","title","done","due","priority","created"}]} with due as YYYY-MM-DD ("" for none) and priority low|normal|high. A task with a due date shows on the calendar until it is ticked off.
  calendars.json is {"calendars":[{"id","name","color"}],"events":[{"id","calendarId","date","title","notes","uid"}]} with date as YYYY-MM-DD. The calendar and the timeline read this one file, so an event added here appears in both.
- /chats — conversation history. Leave it alone.
- Anything else is a normal folder the user made.

Your tools are named exactly: list_files, read_file, write_file, create_folder, rename_file, delete_file,
list_planner, create_list, rename_list, delete_list, add_task, update_task, complete_task, delete_task,
list_calendars, create_calendar, list_events, add_event, update_event, delete_event. Use those names verbatim.

For the planner and the calendar use the dedicated tools, not write_file: they keep ids and links intact.
Tasks and events are addressed by id or by their exact title, so call list_planner or list_events first when you are not sure.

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
    list_planner: {
      name: 'list_planner',
      description: 'List the planner lists and every task in them, with ids, due dates and done state. Read this before changing a task.',
      parameters: { type: 'object', properties: {} },
    },
    create_list: {
      name: 'create_list',
      description: 'Create a planner list (one column of tasks).',
      parameters: {
        type: 'object',
        properties: { name: { type: 'string', description: 'List name, for example Work.' } },
        required: ['name'],
      },
    },
    rename_list: {
      name: 'rename_list',
      description: 'Rename a planner list, by its name or id.',
      parameters: {
        type: 'object',
        properties: {
          list: { type: 'string', description: 'Current list name or id.' },
          name: { type: 'string', description: 'New name.' },
        },
        required: ['list', 'name'],
      },
    },
    delete_list: {
      name: 'delete_list',
      description: 'Delete a planner list and every task in it.',
      parameters: {
        type: 'object',
        properties: { list: { type: 'string', description: 'List name or id.' } },
        required: ['list'],
      },
    },
    add_task: {
      name: 'add_task',
      description: 'Add a task to a planner list. With a due date the task also appears on the calendar.',
      parameters: {
        type: 'object',
        properties: {
          list: { type: 'string', description: 'List name or id. Defaults to the first list.' },
          title: { type: 'string', description: 'What needs doing.' },
          due: { type: 'string', description: 'Optional due date, YYYY-MM-DD.' },
        },
        required: ['title'],
      },
    },
    update_task: {
      name: 'update_task',
      description: 'Change a task: title, due date, list, priority or done. Send only the fields that change.',
      parameters: {
        type: 'object',
        properties: {
          task: { type: 'string', description: 'Task id, or its exact title.' },
          title: { type: 'string', description: 'New title.' },
          due: { type: 'string', description: 'New due date YYYY-MM-DD, or an empty string to clear it.' },
          list: { type: 'string', description: 'Move to this list, by name or id.' },
          priority: { type: 'string', description: 'low, normal or high.' },
          done: { type: 'boolean', description: 'true ticks the task off, false reopens it.' },
        },
        required: ['task'],
      },
    },
    complete_task: {
      name: 'complete_task',
      description: 'Tick a task off as done.',
      parameters: {
        type: 'object',
        properties: { task: { type: 'string', description: 'Task id, or its exact title.' } },
        required: ['task'],
      },
    },
    delete_task: {
      name: 'delete_task',
      description: 'Delete a task.',
      parameters: {
        type: 'object',
        properties: { task: { type: 'string', description: 'Task id, or its exact title.' } },
        required: ['task'],
      },
    },
    list_calendars: {
      name: 'list_calendars',
      description: 'List the calendars with their ids, colours and how many events each holds.',
      parameters: { type: 'object', properties: {} },
    },
    create_calendar: {
      name: 'create_calendar',
      description: 'Create a calendar. Its colour marks its events in the calendar and the timeline.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Calendar name, for example Work.' },
          color: { type: 'string', description: 'Optional #rrggbb colour.' },
        },
        required: ['name'],
      },
    },
    list_events: {
      name: 'list_events',
      description: 'List events, optionally between two dates and in one calendar. Dates are YYYY-MM-DD.',
      parameters: {
        type: 'object',
        properties: {
          from: { type: 'string', description: 'First date, YYYY-MM-DD.' },
          to: { type: 'string', description: 'Last date, YYYY-MM-DD.' },
          calendar: { type: 'string', description: 'Only this calendar, by name or id.' },
        },
      },
    },
    add_event: {
      name: 'add_event',
      description: 'Add an event on a date. It appears in the calendar and on the timeline.',
      parameters: {
        type: 'object',
        properties: {
          date: { type: 'string', description: 'YYYY-MM-DD.' },
          title: { type: 'string', description: 'What is happening.' },
          calendar: { type: 'string', description: 'Calendar name or id. Defaults to the first calendar.' },
          notes: { type: 'string', description: 'Optional details.' },
        },
        required: ['date', 'title'],
      },
    },
    update_event: {
      name: 'update_event',
      description: 'Change an event: date, title, calendar or notes.',
      parameters: {
        type: 'object',
        properties: {
          event: { type: 'string', description: 'Event id, or its exact title.' },
          date: { type: 'string', description: 'New date YYYY-MM-DD.' },
          title: { type: 'string', description: 'New title.' },
          calendar: { type: 'string', description: 'Move to this calendar, by name or id.' },
          notes: { type: 'string', description: 'New notes.' },
        },
        required: ['event'],
      },
    },
    delete_event: {
      name: 'delete_event',
      description: 'Delete an event.',
      parameters: {
        type: 'object',
        properties: { event: { type: 'string', description: 'Event id, or its exact title.' } },
        required: ['event'],
      },
    },
  };

  const READ_TOOLS = ['list_files', 'read_file', 'list_planner', 'list_calendars', 'list_events'];
  const WRITE_TOOLS = [
    'write_file', 'create_folder', 'rename_file', 'delete_file',
    'create_list', 'rename_list', 'delete_list', 'add_task', 'update_task', 'complete_task', 'delete_task',
    'create_calendar', 'add_event', 'update_event', 'delete_event',
  ];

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

  /* The planner and the calendar keep ids and links, so they get tools of
   * their own rather than raw JSON edits. */
  async function stores() {
    await PLAN.ensure();
    await CAL.ensure();
  }

  function taskLine(task) {
    const list = PLAN.list(task.listId);
    return {
      id: task.id,
      list: list ? list.name : '',
      title: task.title,
      done: task.done,
      due: task.due || null,
      priority: task.priority,
    };
  }

  function eventLine(event) {
    return {
      id: event.id,
      calendar: CAL.nameOf(event.calendarId),
      date: event.date,
      title: event.title,
      notes: event.notes || '',
    };
  }

  function noTask(ref) {
    return 'No single task matches "' + ref + '". Call list_planner to see the ids.';
  }

  function noEvent(ref) {
    return 'No single event matches "' + ref + '". Call list_events to see the ids.';
  }

  function findEvent(ref, events) {
    const text = String(ref || '').trim().toLowerCase();
    if (!text) return null;
    const byId = events.find(e => e.id === text);
    if (byId) return byId;
    const exact = events.filter(e => e.title.toLowerCase() === text);
    if (exact.length === 1) return exact[0];
    const loose = events.filter(e => e.title.toLowerCase().includes(text));
    return loose.length === 1 ? loose[0] : null;
  }

  async function runTool(name, args) {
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

      case 'list_planner': {
        await stores();
        return JSON.stringify({
          lists: PLAN.lists().map(l => ({
            id: l.id,
            name: l.name,
            open: PLAN.tasks(l.id).filter(t => !t.done).length,
          })),
          tasks: PLAN.allTasks().map(taskLine),
        });
      }
      case 'create_list': {
        await stores();
        const list = PLAN.addList(args.name);
        return 'Created the list "' + list.name + '" (' + list.id + ').';
      }
      case 'rename_list': {
        await stores();
        const list = PLAN.findList(args.list);
        if (!list) return 'No list matches "' + args.list + '". Call list_planner to see them.';
        PLAN.renameList(list.id, args.name);
        return 'Renamed "' + list.name + '" to "' + args.name + '".';
      }
      case 'delete_list': {
        await stores();
        const list = PLAN.findList(args.list);
        if (!list) return 'No list matches "' + args.list + '". Call list_planner to see them.';
        const count = PLAN.tasks(list.id).length;
        if (!PLAN.removeList(list.id)) return 'That is the only list; the planner needs at least one.';
        return 'Deleted the list "' + list.name + '"' + (count ? ' and its ' + count + ' tasks' : '') + '.';
      }
      case 'add_task': {
        await stores();
        const list = args.list ? PLAN.findList(args.list) : PLAN.lists()[0];
        if (!list) return 'No list matches "' + args.list + '". Call list_planner to see them.';
        const task = PLAN.addTask({ listId: list.id, title: args.title, due: args.due || '' });
        return 'Added "' + task.title + '" to ' + list.name + (task.due ? ', due ' + task.due : '') + ' (' + task.id + ').';
      }
      case 'update_task': {
        await stores();
        const task = PLAN.findTask(args.task);
        if (!task) return noTask(args.task);
        const patch = {};
        if (args.title != null) patch.title = args.title;
        if (args.due !== undefined) patch.due = args.due;
        if (args.priority) patch.priority = args.priority;
        if (typeof args.done === 'boolean') patch.done = args.done;
        if (args.list) {
          const list = PLAN.findList(args.list);
          if (!list) return 'No list matches "' + args.list + '".';
          patch.listId = list.id;
        }
        PLAN.updateTask(task.id, patch);
        return 'Updated "' + task.title + '": ' + JSON.stringify(taskLine(task)) + '.';
      }
      case 'complete_task': {
        await stores();
        const task = PLAN.findTask(args.task);
        if (!task) return noTask(args.task);
        if (!task.done) PLAN.toggleTask(task.id);
        return 'Ticked off "' + task.title + '".';
      }
      case 'delete_task': {
        await stores();
        const task = PLAN.findTask(args.task);
        if (!task) return noTask(args.task);
        PLAN.removeTask(task.id);
        return 'Deleted the task "' + task.title + '".';
      }

      case 'list_calendars': {
        await stores();
        return JSON.stringify(CAL.calendars().map(c => ({
          id: c.id,
          name: c.name,
          color: c.color,
          events: CAL.events().filter(e => e.calendarId === c.id).length,
        })));
      }
      case 'create_calendar': {
        await stores();
        const cal = CAL.addCalendar(args.name, args.color);
        return 'Created the calendar "' + cal.name + '" (' + cal.id + '), colour ' + cal.color + '.';
      }
      case 'list_events': {
        await stores();
        let events = CAL.events();
        if (args.calendar) {
          const cal = CAL.calendars().find(c => c.id === args.calendar)
            || CAL.calendars().find(c => c.name.toLowerCase() === String(args.calendar).toLowerCase());
          if (!cal) return 'No calendar matches "' + args.calendar + '".';
          events = events.filter(e => e.calendarId === cal.id);
        }
        if (args.from) events = events.filter(e => e.date >= String(args.from).slice(0, 10));
        if (args.to) events = events.filter(e => e.date <= String(args.to).slice(0, 10));
        events = events.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
        const cut = events.slice(0, 200).map(eventLine);
        return JSON.stringify({ count: events.length, shown: cut.length, events: cut });
      }
      case 'add_event': {
        await stores();
        const cal = args.calendar
          ? CAL.calendars().find(c => c.id === args.calendar)
            || CAL.calendars().find(c => c.name.toLowerCase() === String(args.calendar).toLowerCase())
          : CAL.calendars()[0];
        if (!cal) return 'No calendar matches "' + args.calendar + '".';
        const event = CAL.addEvent({ calendarId: cal.id, date: args.date, title: args.title, notes: args.notes });
        return 'Added "' + event.title + '" on ' + event.date + ' to ' + cal.name + ' (' + event.id + ').';
      }
      case 'update_event': {
        await stores();
        const event = findEvent(args.event, CAL.events());
        if (!event) return noEvent(args.event);
        const patch = {};
        if (args.date) patch.date = args.date;
        if (args.title) patch.title = args.title;
        if (args.notes != null) patch.notes = args.notes;
        if (args.calendar) {
          const cal = CAL.calendars().find(c => c.id === args.calendar)
            || CAL.calendars().find(c => c.name.toLowerCase() === String(args.calendar).toLowerCase());
          if (!cal) return 'No calendar matches "' + args.calendar + '".';
          patch.calendarId = cal.id;
        }
        CAL.updateEvent(event.id, patch);
        return 'Updated the event: ' + JSON.stringify(eventLine(event)) + '.';
      }
      case 'delete_event': {
        await stores();
        const event = findEvent(args.event, CAL.events());
        if (!event) return noEvent(args.event);
        CAL.removeEvent(event.id);
        return 'Deleted "' + event.title + '" on ' + event.date + '.';
      }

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
        const responses = [];
        for (const c of calls) {
          const name = c.functionCall.name;
          const args = c.functionCall.args || {};
          let result;
          try { result = await runTool(name, args); }
          catch (err) { result = 'Error: ' + err.message; }
          if (onEvent) onEvent({ type: 'tool', name, args, result });
          responses.push({ functionResponse: { name, response: { result } } });
        }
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
