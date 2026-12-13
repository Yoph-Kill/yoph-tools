/* The help library: sections, articles and their text. */
const HELP = {
  sections: [
    {
      id: 'start',
      title: 'Start here',
      articles: [
        {
          slug: 'getting-started',
          title: 'Getting started',
          icon: 'home',
          summary: 'The tools, the rail and how saving works.',
          body: `
<p>Yoph Suite keeps documents, text, tasks, calendars, chats, forms and drawings in one account, with an assistant that can read and edit them. Help, downloads, share links and form fill links open without signing in; <a href="signup.html">create an account</a> or <a href="signin.html">sign in</a> to use the tools.</p>

<h2>Getting around</h2>
<p><strong>Desktop:</strong> the rail holds Home, up to six apps chosen in Settings, then Files, Help and Settings; drag apps to reorder. <strong>Phone:</strong> the rail keeps Home, Word, Planner, Calendar, Chats and Yoph AI; the other tools are on Home, and admins also see Admin.</p>

<h2>Saving</h2>
<p>Planner, Calendar, Chats and Forms save as you work. Word and Text autosave unless you turn it off; Paint saves with Save. New files save once they have content. Press <kbd>?</kbd> for shortcuts.</p>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, storage and account changes.',
          body: `
<p>An account holds your files, forms, chats, plans, calendars and preferences, and keeps them in sync on every device you sign in to. Usernames are 3 to 24 lowercase letters, numbers, dots, dashes or underscores, starting with a letter or number; passwords need at least 8 characters.</p>

<p>Settings → Account changes your name and icon. <strong>Use a photo</strong> centre-crops a square, converts it to WebP and stores it in <strong>Images</strong>, where it counts toward storage. <strong>Manage</strong> changes your username or password, or deletes the account; each asks for your current password.</p>

<p>An account holds 400 MB, including Drive files and profile photos; one file can be 15 MB. An admin message may appear once after sign-in.</p>
`,
        },
        {
          slug: 'desktop',
          title: 'Desktop app',
          icon: 'monitor',
          summary: 'The Yoph desktop app for Windows and macOS.',
          body: `
<p>Yoph is the desktop app for your workspace. It runs on Windows 10 or 11 (64-bit) and macOS 12 or later; download it from <a href="downloads.html">Downloads</a>. It adds a tray or menu-bar icon, chat notifications with reply, dark mode, an update check and a synced Yoph folder; on Windows the folder appears as a drive.</p>

<p>Sign in with your existing account; the desktop session is separate from the website. Closing the window hides the app; <strong>Quit Yoph</strong> in the tray menu stops it. <strong>Open at startup</strong> is on by default. <strong>Yoph AI access</strong> (Ask each time, Allow or Off) lets the website assistant list, read and change files anywhere on this computer that your account can open, such as <code>C:\Users\you\Downloads</code>. Yoph documents do not need it: they are already in your account. <strong>.yophdoc</strong>, <strong>.yophpaint</strong>, <strong>.yophform</strong> and <strong>.yophchat</strong> files open in the matching app. Installers and first-launch notes are on <a href="downloads.html">Downloads</a>.</p>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Global keys and app shortcuts.',
          body: `<p>Shortcuts work outside text fields. Press <kbd>g</kbd>, then a second key quickly.</p>

<h2>Go to</h2>
<p><kbd>g</kbd> then <kbd>h</kbd> Home, <kbd>w</kbd> Word, <kbd>t</kbd> Text, <kbd>p</kbd> Planner, <kbd>c</kbd> Calendar, <kbd>l</kbd> Timeline, <kbd>d</kbd> Paint, <kbd>m</kbd> Chats, <kbd>a</kbd> Yoph AI, <kbd>f</kbd> Files, <kbd>r</kbd> Forms, <kbd>s</kbd> Settings. <kbd>?</kbd> opens this page; <kbd>Esc</kbd> closes a dialog or sheet.</p>

<h2>In apps</h2>
<p><kbd>Ctrl</kbd> + <kbd>S</kbd> saves Word, Text, Planner, Paint or a form. <kbd>Ctrl</kbd> + <kbd>P</kbd> prints in Word. <kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd> format Word text. Paint uses <kbd>B</kbd> / <kbd>E</kbd> / <kbd>L</kbd> / <kbd>R</kbd> / <kbd>O</kbd> / <kbd>F</kbd> / <kbd>T</kbd> / <kbd>I</kbd>; Timeline uses <kbd>+</kbd>, <kbd>-</kbd> and <kbd>0</kbd>; Chats uses <kbd>Enter</kbd> and <kbd>Shift</kbd> + <kbd>Enter</kbd>. <kbd>Tab</kbd> inserts a tab in Text. On a Mac, use <kbd>Cmd</kbd> for <kbd>Ctrl</kbd>.</p>
`,
        },
        {
          slug: 'settings',
          title: 'Settings',
          icon: 'settings',
          summary: 'Appearance, assistant, storage and account.',
          body: `<p>Settings is at the foot of the rail and on Home. Most changes preview at once; <strong>Save changes</strong> keeps them.</p>

<p><strong>Account:</strong> name, icon, username, password and sign out. <strong>Appearance:</strong> theme, sidebar apps, clock, text size, density and reduce motion; sidebar apps picks one to six rail apps, while Files, Help and Settings stay fixed.</p>

<p><strong>Writing:</strong> document font, autosave, code colours, spellcheck and ask before deleting. <strong>Images:</strong> WebP conversion and compression target. <strong>Chats:</strong> notifications. <strong>Assistant:</strong> file access, chat access, provider, key, endpoint and model; the built-in assistant needs no key.</p>

<p><strong>Planner and Calendar:</strong> hide completed tasks and week start. <strong>History</strong> opens the pages you visited in Yophuim. <strong>Files and data:</strong> storage, export, restore and <strong>Delete all data</strong>, which signs out and clears this browser but leaves account files. <strong>About</strong> shows the version, downloads, help and <strong>Reset preferences</strong>, which keeps files and your AI key.</p>
`,
        },
      ],
    },
    {
      id: 'tools',
      title: 'The tools',
      articles: [
        {
          slug: 'word',
          title: 'Documents',
          icon: 'word',
          summary: 'Write and format documents, alone or with others.',
          body: `
<p>Word is a document editor for <code>.yophdoc</code> files and Markdown. It lists your documents and the documents shared with you. Open one or press <strong>New</strong>; search filters by title and preview. Rename, download or delete from a row; view-only shares cannot be changed.</p>

<p><code>.md</code> opens in Word and saves as Markdown; <code>.txt</code> opens in <a href="help.html#/text">Text</a>. Shared documents show their owner; removing one leaves the owner’s copy.</p>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'Write, format, save and print a document.',
          body: `
<p>The Word editor is where you write and format a document. Formatting applies to the selection or to the next text you type. Bold, italic, underline and strikethrough format text; H1, H2, H3 and Text set the current line, with lists, quote, link and table beside them.</p>

<p>Word autosave is in Settings. With it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>; leaving with unsaved changes warns. A blank document saves only with content, and a view-only document locks the editor. <kbd>Ctrl</kbd> + <kbd>P</kbd> prints; choose <em>Save as PDF</em> in the browser dialog.</p>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'A plain-text editor for notes and code.',
          body: `
<p>Text is a plain-text editor for <code>.txt</code> files, with no formatting or styles. It lists the files you own and the files shared with you; hidden app data, including chat files, stays out. Open one or press <strong>New</strong>; search filters the list, and each row opens, renames, downloads or deletes.</p>

<p>Code colours can tint syntax, but the file stays plain text. <kbd>Tab</kbd> inserts a tab. Text autosave is separate from Word; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. A view-only file opens read-only.</p>
`,
        },
        {
          slug: 'planner',
          title: 'Planner',
          icon: 'planner',
          summary: 'Organise tasks in lists with priorities and due dates.',
          body: `<p>Planner is a board of lists. A new planner starts with <strong>Tasks</strong>; <strong>New list</strong> adds a column. Click a list name to rename it; the list menu adds a task, clears completed tasks or deletes the list.</p>

<p>Type at the foot of a list and press <kbd>Enter</kbd>. The checkbox completes and fades a task; <strong>Hide completed tasks</strong> hides ticked tasks. The dot sets priority; the due chip changes the date. <strong>⋯</strong> renames, sets a due date, completes, moves or deletes. Drag between lists or use <strong>Move to</strong> on a phone. Due tasks appear in Calendar.</p>
`,
        },
        {
          slug: 'calendar',
          title: 'Calendar',
          icon: 'calendar',
          summary: 'Plan events on a month grid and import .ics files.',
          body: `<p>Calendar is a month grid for events. The arrows change month and <strong>Today</strong> returns. Every event belongs to a calendar with a name and colour; the left panel adds, renames, recolours, hides or deletes calendars.</p>

<p>Click or tap a day: a side panel on a wide screen, a sheet on a phone. Add a title, pick a calendar and press <strong>Add</strong>. Click an event to edit or delete it; drag it to another day, or edit its date. Due planner tasks appear on their date; tick them there or finish them in Planner. <strong>Import .ics</strong> adds events; <strong>Share</strong> shares the selected calendar.</p>
`,
        },
        {
          slug: 'chats',
          title: 'Chats',
          icon: 'chat',
          summary: 'Talk in groups and share files.',
          body: `<p>Chats is for group conversations with people you add, separate from <a href="help.html#/ai">Yoph AI</a>. <strong>New group chat</strong> → name it → add people by username or share a join link. A group needs two people before messages can be sent; only the admin can change members.</p>

<p><kbd>Enter</kbd> sends; <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. Click a message to reply; <kbd>Esc</kbd> cancels. Replying to a Yoph AI message asks it again, like <code>@yophai</code>. The paperclip shares a file as <strong>Can view</strong> or <strong>Can edit</strong>; the picture button sends an image from Files, an upload or a camera.</p>

<p>Pictures go to <strong>Images</strong>; deleting one removes its message. Notifications are in Settings → Chats. Members can leave; the admin can remove people, delete the chat or use <strong>More</strong> → <strong>Customise chat</strong> to change its name, icon and background.</p>
`,
        },
        {
          slug: 'timeline',
          title: 'Timeline',
          icon: 'timeline',
          summary: 'See every event in date order on one line.',
          body: `
<p>Timeline shows events in date order on one line, using the same calendars as Calendar. Scroll sideways; <kbd>+</kbd> and <kbd>-</kbd> zoom; <kbd>0</kbd> fits. <kbd>Ctrl</kbd> + wheel zooms around the pointer.</p>

<p>Pick a date, title and calendar, then press <strong>Add</strong>. Drag a point sideways to move it; click it to delete after confirmation. View-only calendars are marked, their points cannot be dragged, and the add form hides when every calendar is read only.</p>
`,
        },
        {
          slug: 'paint',
          title: 'Paint',
          icon: 'paint',
          summary: 'Draw on a canvas with layers and export PNG.',
          body: `<p>Paint is a drawing board. It lists drawings; <strong>New</strong> opens a transparent canvas. Draw with a mouse, pen or finger. Tools: brush, eraser, line, rectangle, ellipse, text, fill and picker; letter shortcuts are on <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square switches outline and filled; swatches and the colour field set colour; the slider sets size.</p>

<p><strong>+</strong> adds a layer; double-click to rename, the eye hides, the bin deletes. <strong>Clear</strong> removes the active layer’s strokes. Canvas sizes are preset or custom from 100 to 4000 pixels. Save with Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>; export PNG in Files or Converter.</p>
`,
        },
        {
          slug: 'forms',
          title: 'Forms',
          icon: 'quiz',
          summary: 'Build a form, share it and collect answers.',
          body: `<p>Forms builds a form and collects the answers. Each form and its responses are one <code>.yophform</code> in <strong>Forms</strong>. <strong>New form</strong> → title and description → add questions. It saves as you work; a blank form saves only with content. Questions are multiple choice or text; <strong>Required</strong> blocks submission. Drag or press Up/Down to reorder; the bin removes.</p>

<p>A <strong>fill link</strong> from <strong>Share</strong> lets anyone answer without seeing responses; only the owner can make one. A <strong>file share</strong> opens the form and responses; <strong>Can edit</strong> also changes the form.</p>

<p><strong>Responses</strong> lists answers and people, with CSV export and delete. <strong>Accepting responses</strong> closes the form when off; deleting the form deletes its responses.</p>
`,
        },
        {
          slug: 'converter',
          title: 'Converter',
          icon: 'sync',
          summary: 'Convert files in the browser without uploading them.',
          body: `<p>Converter changes a file in the browser; nothing is uploaded. Drop a file, choose one from this device, or pick one with <strong>From Yoph Suite</strong>.</p>

<table>
  <tr><th>From</th><th>To</th></tr>
  <tr><td>Images and drawings</td><td>PNG, JPEG, WebP, one-page PDF</td></tr>
  <tr><td>Documents, Markdown, text</td><td>HTML, Markdown, text</td></tr>
  <tr><td>Forms</td><td>CSV, JSON, HTML</td></tr>
  <tr><td>Assistant chats</td><td>HTML, text, Markdown, JSON</td></tr>
  <tr><td>Calendars</td><td>CSV, JSON</td></tr>
  <tr><td>CSV</td><td>CSV, JSON, text</td></tr>
  <tr><td>JSON</td><td>JSON, text</td></tr>
  <tr><td>Audio</td><td>WAV</td></tr>
  <tr><td>PDF</td><td>PNG, JPEG, WebP (first page)</td></tr>
</table>

<p><strong>Save to Yoph Suite</strong> writes to <strong>Converted</strong>; <strong>Download</strong> saves to your device. Saving replaces a same-name file after asking. Results over 15 MB are refused.</p>
`,
        },
        {
          slug: 'translate',
          title: 'Translate',
          icon: 'translate',
          summary: 'Translate short text between languages.',
          body: `<p>Translate changes short text from one language to another, using the free MyMemory API. It is on Home and can be pinned to the desktop rail. Pick a source or leave <strong>Detect language</strong>, pick a target, type up to 500 characters and press <strong>Translate</strong>; <kbd>Ctrl</kbd> + <kbd>Enter</kbd> also translates. <strong>Swap</strong> exchanges languages and text; <strong>Copy</strong> copies the result; <strong>Clear</strong> empties both.</p>

<p>MyMemory receives the text, so do not paste private text; it has a daily limit.</p>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'Ask an assistant about your files and apps.',
          body: `<p>Yoph AI is an assistant that answers in Markdown and can work with your files and apps. It can use files, planner, calendar, forms, help and group chats when allowed.</p>

<h2>Access</h2>
<p><strong>File access</strong> is Off, Read or Read and write. Off stops answers; Read covers files, planner, calendar, forms and help, and Read and write also changes them. <strong>Chat access</strong> is separate: Never, Ask or Allow. Inside a group, <code>@yophai</code> always sees that group.</p>

<p>It can read form responses and edit forms, but cannot submit one. Assistant chats are saved from the first message; <strong>×</strong> deletes the chat, but files it made stay.</p>

<p>With a connected Yoph Desktop, it can list, read and change files anywhere on that computer, using real paths such as <code>C:\Users\you\Downloads</code>; the desktop app asks first unless <strong>Yoph AI access</strong> is Allow. Your Yoph documents are reached from your account, not from the disk. The built-in assistant uses Yoph’s key and has a daily limit; your provider key stays in this browser. It can be wrong.</p>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'Browse, preview, upload and organise every file.',
          body: `<p>Files is one tree for documents, drawings, forms, assistant chats, images and folders. <strong>Documents</strong> holds documents, Markdown and text; <strong>Drawings</strong> Paint files; <strong>Forms</strong> one file per form with responses; <strong>Chats</strong> assistant conversations; <strong>Converted</strong> Converter results; <strong>Images</strong> chat pictures and profile photos.</p>

<p>Click a row to preview; open, share, rename, download or delete. Rename is for owned files; deleting a shared file removes it from your list. Drawings export PNG; <strong>Open with…</strong> lists apps. <strong>New folder</strong> and <strong>Upload</strong> add items. One file can be 15 MB; an account holds 400 MB. Images upload as WebP by default.</p>

<h2>Where files live</h2>
<p>Small files stay in Yoph’s database. With Google Drive configured, files over 3 MB, or ones that would push database-stored files past about 10 MB, go to Drive and are indexed here; downloads fetch through Yoph.</p>
`,
        },
        {
          slug: 'history',
          title: 'History',
          icon: 'clock',
          summary: 'The pages you visited in the Yophuim browser.',
          body: `<p>History lists the pages you visited in <a href="downloads.html">Yophuim</a>, the Yoph browser. Open it from <a href="settings.html#s-history">Settings → History</a>. It reads the history Yophuim keeps in your account, so the list appears after the browser syncs and follows you to every device.</p>

<p>Each row shows the page title, the site, the time of the latest visit and how many times you visited it. Search narrows the list by title or address; a row opens the page in a new tab. <strong>Refresh</strong> asks the account for the latest copy.</p>

<h2>What it covers</h2>
<p>Only pages opened in Yophuim are listed; this is not your Yoph Suite activity. Yophuim keeps up to 5,000 pages per account.</p>

<h2>Removing entries</h2>
<p>The trash button on a row removes that page. <strong>Delete all</strong> clears the list after asking first. Both write to the history in your account. Yophuim also keeps a copy on each device, so a page can return with the next sync if another device still has it; delete it there too.</p>
`,
        },
      ],
    },
    {
      id: 'data',
      title: 'Your data',
      articles: [
        {
          slug: 'sharing',
          title: 'Sharing',
          icon: 'share',
          summary: 'Share files, folders, forms and calendars.',
          body: `<p>Share a file, folder, form or calendar. Files → <strong>Share</strong> makes a link; choose <strong>Can view</strong> or <strong>Can edit</strong>, then <strong>Copy</strong>. Add a person by username and mode. A form has a <strong>fill link</strong> for answers only and a <strong>file share</strong> for the form and responses.</p>

<p>Calendar and Timeline share the selected calendar. A link shows the item and owner; signed out it asks for sign-in, signed in it adds and opens. <strong>Can view</strong> reads a file, calendar or form and its responses; <strong>Can edit</strong> also changes it. Removing a shared item leaves the owner’s copy; folder shares cover files added later.</p>

<p>If two people save before seeing each other, the second copy gets <code>(conflict)</code>; Word and Text switch to it. The owner can remove people or switch a link to Can view.</p>
`,
        },
        {
          slug: 'backups',
          title: 'Backups',
          icon: 'download',
          summary: 'Export and restore a backup of your work.',
          body: `
<p>Settings → <strong>Files and data</strong> → <strong>Export a backup</strong> writes one readable JSON file with your files, preferences and theme. It does not include your password or AI key. <strong>Restore</strong> asks first, replaces matching paths and restores preferences and theme; files not in the backup stay.</p>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'Where your work is stored and what leaves the browser.',
          body: `<p>Your account on Yoph’s server is the main copy of your files, forms, chats, planner, calendars, preferences and shares; this browser caches it. The browser holds the session token, preferences, a local tree and your assistant API key.</p>

<p>Files, settings and shares sync through Yoph. With Google Drive configured, large files live in Drive but are indexed and fetched through Yoph. Yoph AI sends your message and the content its tools read to the model: Yoph’s server and Google Gemini for the built-in assistant, or your provider. That can include files, tasks, events, forms, help and allowed group chats.</p>

<p>Converter works in the tab; only <strong>Save to Yoph Suite</strong> sends the result. Translate sends text to MyMemory. Sign out on shared computers; clearing the browser removes the local copy, not the account. Delete the account in <a href="settings.html#s-account">Settings → Account</a> to remove everything.</p>
`,
        },
        {
          slug: 'troubleshooting',
          title: 'If something goes wrong',
          icon: 'help',
          summary: 'Fix common problems.',
          body: `<h2>A file is missing or another device is stale</h2>
<p>Sign in to the right account and wait for sync. Search Files; shared files can sit outside their usual folder. Refresh and watch the account face for the sync ring.</p>

<h2>Saving fails or the account is full</h2>
<p>An account holds 400 MB. Delete drawings or large uploads; uploads and converter results over 15 MB are refused.</p>

<h2>No notifications, form link or assistant answer</h2>
<p>Turn notifications on in Settings → Chats and allow them in the browser; keep a tab open, or use the desktop app. A fill link comes from Forms → Share, and the owner must keep Accepting responses on. For the assistant, check File access, the daily limit, your provider’s status and Chat access.</p>
`,
        },
      ],
    },
  ],
};
