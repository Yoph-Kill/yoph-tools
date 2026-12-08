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
          summary: 'The suite, the rail and where to start.',
          body: `
<p>Yoph Suite is one account for documents, text, tasks, calendars, chats, forms, drawings and an assistant. Your work syncs across devices.</p>

<p>Help, share links and form fill links open without an account. <a href="signup.html">Create an account</a> or <a href="signin.html">sign in</a> to use the tools.</p>

<h2>The rail</h2>
<p>On a computer, the rail shows Home and one to six apps you pick in Settings. Drag them to reorder. Files, Help and Settings stay at the foot, with your account chip above them. This choice changes the desktop rail only.</p>

<p>On a phone, the rail is fixed to Home, Word, Planner, Calendar, Chats and Yoph AI, with Files, Help and Settings at the foot. Home lists every app, including Paint, Timeline, Forms, Converter and Translate.</p>

<p>Admins also see Admin on Home. It is a read-only account browser with admin management and the one-off popup editor.</p>

<h2>Saving</h2>
<p>Planner, Calendar, Chats and Forms save as you work. Word and Text can autosave. Paint saves with Save. New files stay unsaved until they have content.</p>

<p>Files holds everything you own. Read <a href="help.html#/sharing">Sharing</a>, <a href="help.html#/forms">Forms</a> and <a href="help.html#/backups">Backups</a>. Press <kbd>?</kbd> for shortcuts.</p>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, sync and account changes.',
          body: `
<p>Your account holds files, forms, chats, planner, calendars, preferences and shares. Usernames are 3 to 24 lowercase characters: letters, numbers, dots, dashes or underscores, starting with a letter or number. Passwords need at least 8 characters. A display name is optional.</p>

<p>Settings → Account changes your display name and icon. <strong>Manage</strong> changes your username or password, or deletes the account; each of those asks for your current password. Changing the password signs out your other devices.</p>

<p>The account is the source of truth; this browser keeps a copy. The avatar ring shows sync. Signing out or clearing the browser does not delete the account.</p>

<p>A one-off message from the admin may appear after sign-in. Close it once; it does not appear on form, share or sign-in pages.</p>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Global keys and app shortcuts.',
          body: `
<p>Shortcuts work outside text fields. Press <kbd>?</kbd> to open this page.</p>

<h2>Go to</h2>
<table>
  <tr><th>Keys</th><th>Page</th></tr>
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
<p>Press <kbd>g</kbd>, then the second key within about a second. Converter and Translate have no shortcut.</p>

<h2>In apps</h2>
<p><kbd>Ctrl</kbd> + <kbd>S</kbd> saves Word, Text, Paint or a form; <kbd>Ctrl</kbd> + <kbd>P</kbd> prints in Word, and <kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd> format Word text. Paint uses <kbd>B</kbd> <kbd>E</kbd> <kbd>L</kbd> <kbd>R</kbd> <kbd>O</kbd> <kbd>F</kbd> <kbd>T</kbd> <kbd>I</kbd> for its tools, and <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd> for undo and redo. Timeline uses <kbd>+</kbd>, <kbd>-</kbd> and <kbd>0</kbd>. In Chats, <kbd>Enter</kbd> sends and <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. <kbd>Tab</kbd> inserts a tab in Text.</p>

<p>On a Mac, use <kbd>Cmd</kbd> wherever this page says <kbd>Ctrl</kbd>.</p>
`,
        },
        {
          slug: 'settings',
          title: 'Settings',
          icon: 'settings',
          summary: 'Every setting in one page.',
          body: `
<p>Settings is at the foot of the rail; on a phone, it is also on Home. Changes preview at once; press <strong>Save changes</strong> to keep them. The search box filters the page.</p>

<h2>Appearance and writing</h2>
<p><strong>Appearance:</strong> theme, sidebar apps, clock, text size, density and reduce motion. Sidebar apps sets one to six desktop rail apps; drag to reorder. Files, Help and Settings stay fixed, and the phone rail does not change.</p>

<p><strong>Writing:</strong> document font, Word and Text autosave, code colours, spellcheck and ask before deleting. Autosave off adds a Save button.</p>

<h2>Chats and assistant</h2>
<p><strong>Chats:</strong> desktop notifications for new group messages while the suite is in the background. <strong>Assistant:</strong> file access is Off, Read or Read and write. Chat access is Never, Ask or Allow. Provider, API key, endpoint and model control the model; the built-in assistant needs no key.</p>

<h2>Planner, Calendar and data</h2>
<p><strong>Planner:</strong> hide completed tasks. <strong>Calendar:</strong> week starts on Monday or Sunday. <strong>Files and data:</strong> storage used, backup export and restore, and deleting this browser's copy. <strong>About:</strong> reset preferences keeps files and your API key.</p>

<p>Preferences follow your account. The assistant API key stays in this browser.</p>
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
          summary: 'Open, search, rename, download and delete documents.',
          body: `
<p>Word lists your documents and documents shared with you. Open one or press <strong>New</strong>. Search filters titles and previews. Rename, download or delete from a row; view-only shares cannot be renamed or deleted.</p>

<p><code>.yophdoc</code> is a formatted document. <code>.md</code> opens in Word and saves as Markdown. <code>.txt</code> opens in <a href="help.html#/text">Text</a>.</p>

<p>Shared documents stay in the owner's list and show who shared them. Deleting one in Files removes it from your Word list.</p>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'Format, save, print and read-only documents.',
          body: `
<p>The editor has a title, toolbar, paper and status bar. Formatting applies to the selection or the next text you type.</p>

<p>Bold, italic, underline and strikethrough format text. H1, H2, H3 and Text set the current line. Lists, quote, link and a 3 × 3 table sit beside them. Undo and redo step through changes; Print opens the browser dialog.</p>

<p>Word autosave is in Settings. With it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. A blank document saves only when it has content. A view-only document locks the editor. Leaving with unsaved changes warns first.</p>

<p>The status bar shows words, characters and save state. <kbd>Ctrl</kbd> + <kbd>P</kbd> prints; choose <em>Save as PDF</em> in the browser dialog.</p>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'Plain text files and the code editor.',
          body: `
<p>Text lists plain text, Markdown, JSON and source files, plus shared files. Open one or press <strong>New</strong>. Search filters; rows open, rename, download or delete.</p>

<p>There is no formatting toolbar. Code colours can highlight syntax, but the file stays plain text. <kbd>Tab</kbd> inserts a tab. Text autosave is separate from Word; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. A view-only file locks the editor.</p>

<p>The status bar shows lines, characters and save state. Files can open any text file here; Word is safer for formatted documents.</p>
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
<p>One month. The arrows change month, <strong>Today</strong> returns, and the chip counts visible events. Every event belongs to a calendar with a name and colour. The left panel lists them; <strong>+</strong> adds, its menu renames, recolours or deletes, and the eye hides. View-only calendars are marked.</p>

<p>Click or tap a day: right panel on a wide screen, sheet on a phone. Add a title, pick a calendar and press <strong>Add</strong>. Click an event to edit or delete it; drag it to another day on a computer, or change the date in the sheet on a phone.</p>

<p>Due planner tasks appear with a tick and complete in Planner. <strong>Import .ics</strong> adds events. <strong>Share</strong> makes a link or adds a person. Calendar and Timeline use the same events.</p>
`,
        },
        {
          slug: 'chats',
          title: 'Chats',
          icon: 'chat',
          summary: 'Groups, shared files, replies and notifications.',
          body: `
<p>Group conversations with people you add, separate from <a href="help.html#/ai">Yoph AI</a>. Press <strong>New group chat</strong>, name it and add people by username. A group needs at least two people; only the admin can change members.</p>

<p><kbd>Enter</kbd> sends; <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. Click a message to reply; <kbd>Esc</kbd> cancels. Replying to a Yoph AI message asks it again, like <code>@yophai</code>.</p>

<p>The paperclip shares a file as <strong>Can view</strong> or <strong>Can edit</strong>. It makes a share link and posts a file card with <strong>Open</strong> and <strong>Copy link</strong>. Paste a Yoph share link on its own to make the same card.</p>

<p>Desktop notifications are in Settings → Chats. They need browser permission and work while the suite is in the background. The bell mutes a group. Members can leave; the admin can remove people or delete the chat. Leaving removes the chat from your list and leaves everyone else's copy.</p>

<p>The admin can open <strong>More</strong> → <strong>Customise chat</strong> to change the name, icon colour and emoji, and pick a message background. <strong>Default</strong> uses your theme background. Names, other bubbles and text switch between light and dark to stay readable.</p>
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
          summary: 'Tools, layers, canvas size and export.',
          body: `
<p>Paint lists drawings; <strong>New</strong> opens a transparent canvas. The checkerboard shows empty space. Draw with a mouse, pen or finger; on a touchscreen the canvas keeps touch for drawing instead of scrolling.</p>

<p>Tools: brush, eraser, line, rectangle, ellipse, text, fill and picker. Letter shortcuts are on <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square switches outline and filled; swatches and the colour field set colour; the slider sets size.</p>

<p><strong>+</strong> adds a layer; click to draw, double-click to rename, the eye hides, the bin deletes. <strong>Clear</strong> removes the active layer's strokes. Undo and redo cover layer changes.</p>

<p>Canvas sizes are 1200 × 800, 1600 × 1000, 1080 × 1080, 800 × 600 or a custom 100 to 4000 pixels. Strokes scale. A <code>.yophpaint</code> stores strokes; a new canvas saves only after drawing and Save. Export PNG in Files or Converter. Drawings count against the 15 MB account.</p>
`,
        },
        {
          slug: 'forms',
          title: 'Forms',
          icon: 'quiz',
          summary: 'Build a form, share it and read responses.',
          body: `
<p>Forms collects answers; each form and its responses are one <code>.yophform</code> in the <strong>Forms</strong> folder. Forms is on Home and can be pinned to the desktop rail.</p>

<p><strong>New form</strong> → title and description → add questions. It saves as you work; there is no Save button. A blank form saves only with a title, description or question.</p>

<p><strong>Multiple choice</strong> uses radio buttons or tick boxes; <strong>Text answer</strong> is one line or a larger box. <strong>Required</strong> blocks submission. Drag the grip or press Up/Down to reorder; the bin removes.</p>

<h2>Links</h2>
<p>A <strong>fill link</strong>, made in Forms with <strong>Share</strong>, lets anyone answer without seeing responses; signed-in people are recorded by name and username, others as <strong>No login</strong>. A <strong>file share</strong> opens the form and its responses; <strong>Can edit</strong> also changes the form.</p>

<p>Only the owner can make a fill link, and it cannot read other answers. <strong>Try</strong> previews the form without saving a test response. <strong>Responses</strong> lists each answer and person, with CSV export and a bin to delete a single response. Turn off <strong>Accepting responses</strong> to close the form; deleting the form deletes its responses. Export long-running forms before the 15 MB account limit.</p>
`,
        },
        {
          slug: 'converter',
          title: 'Converter',
          icon: 'sync',
          summary: 'Change a file in the browser.',
          body: `
<p>Converts in the browser; nothing is uploaded. Drop a file, use <strong>Choose file</strong>, or pick one with <strong>From Yoph Suite</strong>. It is on Home and can be pinned to the desktop rail.</p>

<p>Images and drawings become PNG, JPEG, WebP or a one-page PDF. Documents become HTML, text or Markdown. Markdown and text become HTML, text or Markdown. Forms become CSV, JSON or an HTML table. Assistant chats become HTML, text, Markdown or JSON. Calendars become CSV or JSON. Audio becomes WAV. A PDF becomes a PNG, JPEG or WebP of its first page.</p>

<p>Unusual images use ImageMagick; PDFs use PDF.js. <strong>Save to Yoph Suite</strong> writes to <strong>Converted</strong>; <strong>Download</strong> saves to your device. Saving replaces a same-name file after asking. Results over 10 MB are refused.</p>
`,
        },
        {
          slug: 'translate',
          title: 'Translate',
          icon: 'translate',
          summary: 'Translate text with MyMemory.',
          body: `
<p>Translate is on Home and can be pinned to the desktop rail; the phone rail does not change. Pick a source language or leave <strong>Detect language</strong>, pick a target, then type or paste up to 500 characters and press <strong>Translate</strong>. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> also translates.</p>

<p><strong>Swap</strong> exchanges the languages and the text. <strong>Copy</strong> copies the result; <strong>Clear</strong> empties both boxes. Nothing is saved in your account.</p>

<p>The free MyMemory API does the work, so the text leaves the browser for that service. Do not paste private or sensitive text. The service has a daily limit; if it refuses, wait and try again.</p>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant for your files and apps.',
          body: `
<p>Yoph AI answers with Markdown and can use files, planner, calendar, forms, help and group chats when allowed. Documents it creates are <code>.yophdoc</code>; ask for <code>.md</code> or <code>.txt</code> if you want those.</p>

<p>It can draft, summarise, rewrite, find and quote files; manage planner tasks and calendar events; list and read forms and responses and edit form questions or settings; explain apps from help; and read group chats when Chat access allows.</p>

<h2>Access</h2>
<p><strong>File access</strong> is Off, Read or Read and write. Off stops answers; Read covers files, planner, calendar, forms and help; Read and write also creates, changes and deletes them.</p>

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
          summary: 'The file tree, previews, uploads and storage.',
          body: `
<p>One tree for documents, drawings, forms, assistant chats and folders. Group chats stay in app data and do not appear.</p>

<p><strong>Documents</strong> holds documents, Markdown and text; <strong>Drawings</strong> holds Paint files; <strong>Forms</strong> holds one file per form with responses; <strong>Converted</strong> holds Converter results. Shared files keep their owner's place; a name clash shows the owner's name.</p>

<p>Click a row to preview. Open, share, rename, download or delete from the buttons. Rename is for owned files; deleting a shared file removes it from your list. Drawings also export PNG. <strong>Open with…</strong> lists apps; double-click opens the default. <code>.txt</code> opens in Text, documents open in Word, forms open in Forms.</p>

<p><strong>New folder</strong> makes a folder; <strong>Upload</strong> adds files, refusing anything over 10 MB. Images preview in place. Drag rows or desktop files. System folders keep their names. An account holds 15 MB and one file can be up to 10 MB. Deleting here removes from the app; there is no bin.</p>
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
          summary: 'Links, people and access.',
          body: `
<p>Share a file, form or calendar. A shared file appears in Files, a calendar in Calendar, a form in Forms.</p>

<p>Files → <strong>Share</strong> makes a link; choose <strong>Can view</strong> or <strong>Can edit</strong>, then <strong>Copy</strong>. Add a person by username and mode.</p>

<p>A form has two links: a <strong>fill link</strong> made in Forms for answers only, and a <strong>file share</strong> for the form and responses. <strong>Can view</strong> opens responses; <strong>Can edit</strong> also changes the form.</p>

<p>Calendar and Timeline share the selected calendar. A link shows the item and owner; signed out it asks for sign-in, signed in it adds and opens. Opening twice is safe.</p>

<h2>Access</h2>
<p><strong>Can view</strong> reads a file, calendar or form and its responses; editing is refused. <strong>Can edit</strong> also changes it. Removing a shared item from your list leaves the owner's copy.</p>

<p>Folder shares cover files added later.</p>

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
          summary: 'What is stored and what leaves the browser.',
          body: `
<p>Work lives in your account on Yoph's server and is cached in this browser.</p>

<p><strong>Account:</strong> files, folders, forms and responses, chats, planner, calendars, preferences and shares. <strong>Browser:</strong> session token, preferences, local tree and your assistant API key if set.</p>

<p>Files, settings and shares go to Yoph's server to sync and share. Yoph AI sends the message and the content its tools read to the model: through Yoph's server to Google's Gemini API for the built-in assistant, or to your provider. That can include files, tasks, events, forms, help articles and allowed group chats. Nothing else is sent.</p>

<p>Converter reads and writes in the tab; only <strong>Save to Yoph Suite</strong> sends the result to your account. Translate sends the text to MyMemory.</p>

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

<h2>Saving fails, or the account is full</h2>
<p>An account holds 15 MB. Delete drawings or large uploads; the uploader refuses files over 10 MB. Converter also refuses a result over 10 MB.</p>

<h2>No desktop notifications</h2>
<p>Turn them on in Settings → Chats and allow them in the browser. They appear while Yoph Suite is in the background; muted groups stay quiet. Keep the site open in a tab.</p>

<h2>A form link will not open</h2>
<p>A fill link is made in Forms with <strong>Share</strong>; only the owner can make one. If the form is closed, ask the owner to turn <strong>Accepting responses</strong> back on. A file share of a form is a different link.</p>

<h2>The assistant does not answer</h2>
<p>Check <strong>File access</strong> in Settings; Off turns it off. The built-in assistant has a daily limit. With your own provider, check the status chip and model name. For group chats outside Chats, check <strong>Chat access</strong>. It needs a connection.</p>
`,
        },
      ],
    },
  ],
};
