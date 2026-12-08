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
          summary: 'What the suite is and where to begin.',
          body: `
<p>Yoph Suite keeps documents, text, tasks, calendars, group chats, forms, drawings and an assistant in one account that syncs between devices.</p>

<p>Most tools need an account; Help, shared links and form fill links do not. <a href="signup.html">Create an account</a> or <a href="signin.html">sign in</a>.</p>

<p>On a computer the rail lists Home and one to six apps you choose in Settings. Drag apps in Settings to order them; all apps except Files, Settings and Help can be pinned. On a phone the rail keeps the core tools; Home lists all apps.</p>

<p>Planner, Calendar, Chats and Forms save as you work. Word and Text autosave can be turned off in Settings. Paint saves with Save. Blank new files are not saved until they have content.</p>

<p>Files holds your files and folders. See <a href="help.html#/sharing">Sharing</a>, <a href="help.html#/forms">Forms</a> and <a href="help.html#/backups">Backups</a>. Press <kbd>?</kbd> for shortcuts.</p>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, sync and account changes.',
          body: `
<p>Your account holds files, forms, chats, planner, calendars, preferences and shares. Usernames are 3 to 24 characters: letters, numbers, dots, dashes or underscores. Passwords need at least 8 characters; a display name is optional.</p>

<p>Settings → Account changes your name and icon. <strong>Manage</strong> changes your username or password, or deletes the account; each asks for your current password. A new password signs out your other devices.</p>

<p>The account is the source of truth; the browser keeps a copy. The avatar ring shows sync, and editors warn before leaving with unsaved changes. Signing out or clearing the browser does not delete the account.</p>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Global keys and per-app shortcuts.',
          body: `
<p>Shortcuts work outside text fields. Press <kbd>?</kbd> to open this page.</p>

<h2>Everywhere</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>g</kbd> then <kbd>h</kbd></td><td>Home</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>w</kbd></td><td>Word</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>t</kbd></td><td>Text</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>p</kbd></td><td>Planner</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>c</kbd></td><td>Calendar</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>l</kbd></td><td>Timeline</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>d</kbd></td><td>Paint</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>m</kbd></td><td>Chats</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>a</kbd></td><td>Yoph AI</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>f</kbd></td><td>Files</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>r</kbd></td><td>Forms</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>s</kbd></td><td>Settings</td></tr>
  <tr><td><kbd>?</kbd></td><td>This page</td></tr>
  <tr><td><kbd>Esc</kbd></td><td>Close a dialog or sheet</td></tr>
</table>
<p>After <kbd>g</kbd>, press the second key within about a second. Converter and Translate have no shortcut.</p>

<h2>Word and Text</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save now</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd></td><td>Bold, italic, underline in Word</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>P</kbd></td><td>Print, or save as PDF in Word</td></tr>
  <tr><td><kbd>Tab</kbd></td><td>Insert a tab in Text</td></tr>
</table>

<h2>Other apps</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>B</kbd> <kbd>E</kbd> <kbd>L</kbd> <kbd>R</kbd> <kbd>O</kbd> <kbd>F</kbd> <kbd>T</kbd> <kbd>I</kbd></td><td>Paint: brush, eraser, line, rectangle, ellipse, fill, text, picker</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd></td><td>Paint: undo / redo</td></tr>
  <tr><td><kbd>+</kbd> / <kbd>-</kbd> / <kbd>0</kbd></td><td>Timeline: zoom in / out / fit</td></tr>
  <tr><td><kbd>Enter</kbd> / <kbd>Shift</kbd> + <kbd>Enter</kbd></td><td>Chats: send / new line</td></tr>
  <tr><td><kbd>Esc</kbd></td><td>Cancel a reply or close a suggestion</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save the form you are editing</td></tr>
</table>

<p>On a Mac, use <kbd>Cmd</kbd> wherever this page says <kbd>Ctrl</kbd>.</p>
`,
        },
        {
          slug: 'settings',
          title: 'Settings',
          icon: 'settings',
          summary: 'What each setting does.',
          body: `
<p>Settings is at the foot of the rail, or on Home on a phone. Changes preview at once; press <strong>Save changes</strong> to keep them. The Manage window applies when confirmed. The search box filters the page.</p>

<h2>Appearance and writing</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Theme</td><td>Light, Dark or System.</td></tr>
  <tr><td>Sidebar apps</td><td>Drag to order one to six apps in the desktop rail. All apps except Files, Settings and Help can be pinned; Home and Account stay fixed. The phone rail does not change.</td></tr>
  <tr><td>Clock</td><td>12 or 24 hour.</td></tr>
  <tr><td>Text size</td><td>Normal, Large or Larger.</td></tr>
  <tr><td>Density</td><td>Comfortable or Compact.</td></tr>
  <tr><td>Reduce motion</td><td>Stops transitions.</td></tr>
  <tr><td>Document font</td><td>Serif or Sans.</td></tr>
  <tr><td>Word / Text autosave</td><td>Save shortly after typing; off adds Save.</td></tr>
  <tr><td>Code colours</td><td>Colours code in Text.</td></tr>
  <tr><td>Spellcheck</td><td>Underlines unknown words.</td></tr>
  <tr><td>Ask before deleting</td><td>Asks before deleting files.</td></tr>
</table>

<h2>Other settings</h2>
<p><strong>Desktop notifications</strong> lets a new group message alert you while Yoph Suite is in the background. <strong>File access</strong> sets what Yoph AI may read or change: Off, Read, or Read and write. <strong>Chat access</strong> sets whether it may read group chats outside Chats: Never, Ask, or Allow. Provider, API key, endpoint and model control the model; the built-in assistant needs no key.</p>
<p><strong>Hide completed tasks</strong> keeps ticked tasks out of Planner. <strong>Week starts on</strong> sets the first Calendar column. <strong>Files and data</strong> shows storage, exports and restores backups, and deletes this browser's copy. <strong>Reset preferences</strong> in About restores defaults but keeps files and your API key.</p>
<p>Preferences follow your account; the assistant API key stays in this browser.</p>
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
          summary: 'Your document list: open, search, rename, download, delete.',
          body: `
<p>Word lists your documents and shared documents. Open one or press <strong>New</strong>. Search filters title and preview; rows rename, download or delete. View-only shares cannot rename or delete.</p>

<p><code>.yophdoc</code> is a formatted document. <code>.md</code> opens in Word and saves as Markdown; <code>.txt</code> opens in <a href="help.html#/text">Text</a>.</p>

<p>Shared documents stay in the owner's list and show the owner's name. Deleting one in Files removes it from Word.</p>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'Toolbar, status bar, saving, read-only and print.',
          body: `
<p>The editor has a title, toolbar, paper and status bar. The toolbar changes the selection or what you type next.</p>

<p>Bold, italic, underline and strikethrough format text. H1, H2, H3 and Text set the current line. Lists, quote, link and a 3 × 3 table are beside them. Undo and redo step through changes; Print opens the browser dialog.</p>

<p>Word autosave is in Settings; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. Leaving with unsaved changes warns first. A blank document saves only when it has content. A view-only document locks the editor.</p>

<p>The status bar shows words, characters and save state. <kbd>Ctrl</kbd> + <kbd>P</kbd> or Print opens the browser dialog; choose <em>Save as PDF</em> there.</p>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'The text file list and plain text editor.',
          body: `
<p>Text lists plain text, Markdown, JSON and source files, plus shared files. Open one or press <strong>New</strong>. Search filters; rows open, rename, download or delete.</p>

<p>There is no formatting toolbar. Code colours highlight syntax, but the file stays plain text. <kbd>Tab</kbd> inserts a tab. Text autosave is separate from Word; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. A view-only file locks the editor.</p>

<p>The status bar shows lines, characters and save state. Files can open any text file here, including Markdown, HTML, JSON and document source. Word is safer for formatted documents.</p>
`,
        },
        {
          slug: 'planner',
          title: 'Planner',
          icon: 'planner',
          summary: 'Lists, tasks, priorities and due dates.',
          body: `
<p>A board of lists. A new planner starts with <strong>Tasks</strong>; <strong>New list</strong> adds a column. Click a list name to rename it. The list menu adds a task, clears completed ones, or deletes the list after asking. One list always remains.</p>

<p>Type at the foot of a list and press <kbd>Enter</kbd>. The checkbox completes a task and fades it; <strong>Hide completed tasks</strong> hides ticked tasks. The top chip counts open and late tasks.</p>

<p>The dot sets priority; the due chip changes the date. <strong>⋯</strong> renames, sets due, completes, moves or deletes. Drag between lists on a computer; on a phone, use <strong>Move to</strong>. Due tasks appear in Calendar until completed.</p>
`,
        },
        {
          slug: 'calendar',
          title: 'Calendar',
          icon: 'calendar',
          summary: 'Months, calendars, events and .ics import.',
          body: `
<p>One month; the arrows change month, <strong>Today</strong> returns, and the chip counts visible events. Every event belongs to a calendar with a name and colour. The left panel lists them; <strong>+</strong> adds, its menu renames, recolours or deletes, and the eye hides. View-only calendars are marked.</p>

<p>Click or tap a day: right panel on a wide screen, sheet on a phone. Add a title, pick a calendar and press <strong>Add</strong>. Click an event to edit or delete it; drag it to another day on a computer, or change the date in the sheet on a phone.</p>

<p>Due planner tasks appear with a tick and complete in Planner. <strong>Import .ics</strong> adds events. <strong>Share</strong> makes a link or adds a person. Calendar and Timeline use the same events.</p>
`,
        },
        {
          slug: 'chats',
          title: 'Chats',
          icon: 'chat',
          summary: 'Group chats, shared files, replies and the assistant.',
          body: `
<p>Group conversations with people you add, separate from <a href="help.html#/ai">Yoph AI</a>. Press <strong>New group chat</strong>, name it and add people by username. A group needs at least two people; only the admin can add or remove people.</p>

<p><kbd>Enter</kbd> sends; <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. Click a message to reply; <kbd>Esc</kbd> cancels. Replying to a Yoph AI message asks it again, like <code>@yophai</code>.</p>

<p>The paperclip shares a file as <strong>Can view</strong> or <strong>Can edit</strong>; the message becomes a file card with <strong>Open</strong> and <strong>Copy link</strong>. Pasting a Yoph share link makes the same card.</p>

<p>Desktop notifications are in Settings → Chats. The bell mutes a group. Members can leave; the admin can remove people. Removing a chat from your list leaves everyone else's copy.</p>

<p>The admin can open <strong>More</strong> → <strong>Customise chat</strong> to change the name, icon colour and emoji, and the message background colour. <strong>Default</strong> puts the background back to the theme.</p>
`,
        },
        {
          slug: 'timeline',
          title: 'Timeline',
          icon: 'timeline',
          summary: 'Events in date order, zoom and sharing.',
          body: `
<p>Events in date order, from the same calendars as Calendar. Scroll sideways; <kbd>+</kbd> and <kbd>-</kbd> zoom; <kbd>0</kbd> fits. <kbd>Ctrl</kbd> + wheel zooms around the pointer.</p>

<p>Pick a date, title and calendar, then press <strong>Add</strong>. A point is a calendar event. Drag it sideways to move it; click it to delete after confirmation.</p>

<p>View-only calendars are marked in the legend; their points cannot be dragged, and the add form hides if every calendar is read only.</p>
`,
        },
        {
          slug: 'paint',
          title: 'Paint',
          icon: 'paint',
          summary: 'Tools, layers, canvas size, saving and export.',
          body: `
<p>Paint lists drawings; <strong>New</strong> opens a blank canvas. Draw with a mouse, pen or finger; on a touchscreen the canvas keeps touch for drawing instead of scrolling.</p>

<p>Tools: brush, eraser, line, rectangle, ellipse, text, fill and picker. Letter shortcuts are on <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square switches outline and filled; swatches and the colour field set colour; the slider sets size.</p>

<p><strong>+</strong> adds a layer; click to draw, double-click to rename, the eye hides, the bin deletes. <strong>Clear</strong> removes the active layer's strokes. Undo and redo cover layer changes.</p>

<p>Canvas sizes are 1200 × 800, 1600 × 1000, 1080 × 1080, 800 × 600 or a custom 100 to 4000 pixels. Strokes scale. A <code>.yophpaint</code> stores strokes; a new canvas saves only after drawing and Save. Export PNG in Files or Converter. Drawings count against the 10 MB account.</p>
`,
        },
        {
          slug: 'forms',
          title: 'Forms',
          icon: 'quiz',
          summary: 'Build a form, share a fill link and read responses.',
          body: `
<p>Forms collects answers; each form and its responses are one <code>.yophform</code> in the <strong>Forms</strong> folder. Forms is on Home and can be pinned to the desktop rail.</p>

<p><strong>New form</strong> → title and description → add questions. It saves as you work; there is no Save button. A blank form saves only with a title, description or question.</p>

<p><strong>Multiple choice</strong> uses radio buttons or tick boxes; <strong>Text answer</strong> is one line or a larger box. <strong>Required</strong> blocks submission. Drag the grip or press Up/Down to reorder; the bin removes.</p>

<h2>Links</h2>
<table>
  <tr><th>Link</th><th>What it does</th></tr>
  <tr><td>Fill link</td><td>Made in Forms with <strong>Share</strong>. Anyone can answer; it never shows responses. Signed-in people are recorded by name and username; others as <strong>No login</strong>.</td></tr>
  <tr><td>File share</td><td>Made here or in Files. <strong>Can view</strong> opens the form and its responses; <strong>Can edit</strong> also changes the form.</td></tr>
</table>
<p>Only the owner can make a fill link, and it cannot read other answers. <strong>Try</strong> previews the form without saving a test response. <strong>Responses</strong> lists each answer and person, with CSV export and a bin to delete a single response. Turn off <strong>Accepting responses</strong> to close the form; deleting the form deletes its responses. Export long-running forms before the 10 MB limit.</p>
`,
        },
        {
          slug: 'converter',
          title: 'Converter',
          icon: 'sync',
          summary: 'Change a file in your browser, then save or download it.',
          body: `
<p>Converts in the browser; nothing is uploaded. Drop a file, use <strong>Choose file</strong>, or pick one with <strong>From Yoph Suite</strong>. It is on Home and can be pinned to the desktop rail.</p>

<p>Outputs: drawings and images → PNG, JPEG, WebP or one-page PDF; documents → HTML, text or Markdown; Markdown and text → HTML, text or Markdown; forms → CSV, JSON or an HTML table; assistant chats → HTML, text, Markdown or JSON; calendars → CSV or JSON; audio → WAV; PDF → PNG, JPEG or WebP of its first page.</p>

<p>Unusual images use ImageMagick; PDFs use PDF.js. <strong>Save to Yoph Suite</strong> writes to <strong>Converted</strong>; <strong>Download</strong> saves to your device. Saving replaces a same-name file after asking. Results over 10 MB are refused.</p>
`,
        },
        {
          slug: 'translate',
          title: 'Translate',
          icon: 'translate',
          summary: 'Translate text with the free MyMemory API.',
          body: `
<p>Translate is on Home and can be pinned to the desktop rail; the phone bar does not change. Pick a source language or leave <strong>Detect language</strong>, pick a target, then type or paste up to 500 characters and press <strong>Translate</strong>. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> also translates.</p>

<p><strong>Swap</strong> exchanges the languages and the text. <strong>Copy</strong> copies the result; <strong>Clear</strong> empties both boxes. Nothing is saved in your account.</p>

<p>The free MyMemory API does the work, so the text leaves the browser for that service. Do not paste private or sensitive text. The service has a daily limit; if it refuses, wait and try again.</p>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant that can read your files, planner, calendar, forms, help and group chats.',
          body: `
<p>Yoph AI answers with Markdown and can use files, planner, calendar, forms, help and group chats when allowed. Documents it creates are <code>.yophdoc</code>; ask for <code>.md</code> or <code>.txt</code> if you want those.</p>

<p>It can draft, summarise, rewrite, find and quote files; manage planner tasks and calendar events; list and read forms and responses and edit form questions or settings; explain apps from help; and read group chats when Chat access allows.</p>

<h2>Access</h2>
<table>
  <tr><th>File access</th><th>What it allows</th></tr>
  <tr><td>Off</td><td>The assistant will not answer.</td></tr>
  <tr><td>Read</td><td>Read files, planner, calendar, forms and help.</td></tr>
  <tr><td>Read and write</td><td>Also create, change and delete them.</td></tr>
</table>
<p>Chat access is separate: <strong>Never</strong>, <strong>Ask</strong> or <strong>Allow</strong>. Inside a group, <code>@yophai</code> always sees that group.</p>

<p>It can read form responses and edit questions or settings, but cannot submit a form. It searches the same help library as Help and says when there is no answer.</p>

<p>Assistant chats are separate from group chats and saved from the first message. <strong>×</strong> deletes the chat; files it made stay. Shared chats open read only or editable.</p>

<p>The built-in assistant uses Yoph's key and has a daily limit. Your own provider key stays in this browser. It can be wrong; read the result and undo by deleting or asking. There is no automatic rollback.</p>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'The file tree, previews, sharing and storage.',
          body: `
<p>One tree for documents, drawings, forms, assistant chats and folders. Group chats stay in app data and do not appear.</p>

<p><strong>Documents</strong> holds documents, Markdown and text; <strong>Drawings</strong> holds Paint files; <strong>Forms</strong> holds one file per form with responses; <strong>Converted</strong> holds Converter results. Shared files keep their owner's place; a name clash shows the owner's name.</p>

<p>Click a row to preview. Open, share, rename, download or delete from the buttons. Rename is for owned files; deleting a shared file removes it from your list. Drawings also export PNG. <strong>Open with…</strong> lists apps; double-click opens the default. <code>.txt</code> opens in Text, documents offer Word and Text, forms offer Forms.</p>

<p><strong>New folder</strong> makes a folder; <strong>Upload</strong> adds text files, refusing anything over 10 MB. Drag rows or desktop files. System folders keep their names. An account holds 10 MB and one file can be up to 10 MB. Deleting here removes from the app; there is no bin.</p>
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
          summary: 'Links, people and what recipients can do.',
          body: `
<p>Share a file, form or calendar. A shared file appears in Files, a calendar in Calendar, a form in Forms.</p>

<p>Files → <strong>Share</strong> makes a link; choose <strong>Can view</strong> or <strong>Can edit</strong>, then <strong>Copy</strong>. Add a person by username and mode.</p>

<p>A form has two links: a <strong>fill link</strong> made in Forms for answers only, and a <strong>file share</strong> for the form and responses. <strong>Can view</strong> opens responses; <strong>Can edit</strong> also changes the form.</p>

<p>Calendar and Timeline share the selected calendar. A link shows the item and owner; signed out it asks for sign-in, signed in it adds and opens. Opening twice is safe.</p>

<h2>Access</h2>
<table>
  <tr><th>Access</th><th>What they can do</th></tr>
  <tr><td>Can view</td><td>Read the file, calendar or chat; view a form and its responses. Editing is refused.</td></tr>
  <tr><td>Can edit</td><td>Read and change it. Removing it from their list leaves the owner's copy.</td></tr>
</table>
<p>Folder shares cover files added later. Recipients can remove an item; the owner's copy stays.</p>

<p>If two people save before seeing each other, the second copy gets <code>(conflict)</code>; Word and Text switch to it. The owner removes people from Share and can switch a link to Can view. Anyone with a link can open it. A fill link never shows responses.</p>
`,
        },
        {
          slug: 'backups',
          title: 'Backups',
          icon: 'download',
          summary: 'Export and restore a JSON copy.',
          body: `
<p>The account is the main copy; a backup is extra.</p>

<p>Settings → <strong>Files and data</strong> → <strong>Export a backup</strong> writes one JSON file with files, folders, preferences and theme. It is readable, not a password vault.</p>

<p><strong>Restore a backup</strong> asks first, replaces matching paths and keeps files not in the backup. Preferences and theme return too.</p>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'Your account, the browser cache and the assistant.',
          body: `
<p>Work lives in your account on Yoph's server and is cached in this browser.</p>

<p><strong>Account:</strong> files, folders, forms and responses, chats, planner, calendars, preferences and shares. <strong>Browser:</strong> session token, preferences, local tree and your assistant API key if set.</p>

<p>Files, settings and shares go to Yoph's server to sync and share. Yoph AI sends the message, files it reads, help articles and allowed group chats to the model: Yoph's server for built-in, or your provider. Nothing else is sent.</p>

<p>Converter reads and writes in the tab; only <strong>Save to Yoph Suite</strong> sends the result to your account.</p>

<p>View shares are read only; edit shares can change. A form fill link answers without showing responses; a normal form file share can show them.</p>

<p>Sign out on shared computers. Clearing the browser removes the local copy, not the account. Delete the account in <a href="settings.html#s-account">Settings → Account</a> to remove everything.</p>
`,
        },
        {
          slug: 'troubleshooting',
          title: 'If something goes wrong',
          icon: 'help',
          summary: 'Common problems and fixes.',
          body: `
<h2>A file is missing</h2>
<p>Sign in to the right account and wait for the first sync. Search in Files; shared files can appear outside their usual folder. A link share appears after you open its link; a share sent to your username arrives on its own.</p>

<h2>Changes do not reach another device</h2>
<p>Refresh and watch the sync ring. If it stays still, sign out and back in. A file deleted by someone else, or a share removed by its owner, will not come back.</p>

<h2>A file appears twice</h2>
<p>A name ending in <code>(conflict)</code> means two people saved before seeing each other's work. Keep one and delete the other.</p>

<h2>Saving fails, or the account is full</h2>
<p>An account holds 10 MB. Delete drawings or large uploads; the uploader refuses files over 10 MB. Converter also refuses a result over the limit.</p>

<h2>A page looks out of date</h2>
<p>Hard refresh with <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> on a Mac). Assets are versioned, so this only matters after an update.</p>

<h2>No desktop notifications</h2>
<p>Turn them on in Settings → Chats and allow them in the browser. They appear only while Yoph Suite is in the background, and muted groups stay quiet.</p>

<h2>A form link will not open</h2>
<p>A fill link is made in Forms with <strong>Share</strong>; only the owner can make one. If the form is closed, ask the owner to turn <strong>Accepting responses</strong> back on. A file share of a form is a different link.</p>

<h2>The assistant does not answer</h2>
<p>Check <strong>File access</strong> in Settings; Off turns it off. The built-in assistant has a daily limit. With your own provider, check the status chip and model name. For group chats outside Chats, check <strong>Chat access</strong>. It needs a connection.</p>

<h2>A shared file is read only</h2>
<p>Ask the owner for an edit share. A view share is locked.</p>

<h2>Something is too small to read</h2>
<p>Settings → Appearance → <strong>Text size</strong> → <strong>Large</strong> or <strong>Larger</strong>. Browser zoom still works.</p>

<h2>I want a clean slate</h2>
<p>Settings → Files and data → <strong>Delete all data</strong> signs this browser out and resets its copy and preferences. To remove the files, delete the account. <strong>Reset preferences</strong> in About keeps your files.</p>
`,
        },
      ],
    },
  ],
};
