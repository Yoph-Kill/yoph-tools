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
          summary: 'The suite, the rail and saving.',
          body: `
<p>Yoph Suite keeps documents, text, tasks, calendars, chats, forms, drawings and an assistant in one account. Files and settings sync across devices.</p>

<p>Help, downloads, share links and form fill links open without signing in. <a href="signup.html">Create an account</a> or <a href="signin.html">sign in</a> to use the tools.</p>

<h2>Navigation</h2>
<p><strong>Desktop:</strong> the rail has Home, up to six apps chosen in Settings, then Files, Help and Settings. Drag apps in Settings to reorder them.</p>
<p><strong>Phone:</strong> the rail keeps Home, Word, Planner, Calendar, Chats and Yoph AI; the other tools are on Home. Admins also see Admin.</p>

<h2>Saving</h2>
<p>Planner, Calendar, Chats and Forms save as you work. Word and Text autosave unless you turn it off; Paint saves with Save. New files save once they have content.</p>
<p>Files holds everything you own. See <a href="help.html#/sharing">Sharing</a>, <a href="help.html#/forms">Forms</a> and <a href="help.html#/backups">Backups</a>; press <kbd>?</kbd> for shortcuts.</p>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, sync and account changes.',
          body: `
<p>An account holds files, forms, chats, planner, calendars, preferences and shares. Usernames are 3 to 24 lowercase letters, numbers, dots, dashes or underscores, starting with a letter or number; passwords need 8 characters.</p>

<p>Settings → Account changes your name and icon. <strong>Use a photo</strong> uploads a square picture, converts it to WebP and stores it with the account, outside the 400 MB file allowance. <strong>Manage</strong> changes your username or password, or deletes the account; each asks for your current password.</p>

<p>The account is the source of truth; this browser keeps a copy, so signing out or clearing the browser does not delete it. An account holds 400 MB, with one file up to 15 MB. Large files may live in Google Drive but still count toward the total.</p>

<p>An admin message may appear once after sign-in.</p>
`,
        },
        {
          slug: 'desktop',
          title: 'Desktop app',
          icon: 'monitor',
          summary: 'Tray app, folder sync and notifications.',
          body: `
<p>The Yoph desktop app adds a tray or menu-bar icon, chat notifications, dark mode and a synced Yoph folder. It runs on Windows 10 or 11 (64-bit) and macOS 12 or later; download it from <a href="downloads.html">Downloads</a>.</p>

<p>Sign in with your existing account. The app checks chats and opens the right chat when you click a notification. On Windows the folder appears as a drive letter with the Yoph icon and shows the actual synced size; Windows reports the host disk’s free space for that drive, while the app shows the real Yoph folder size. On macOS it is a folder. It can start when you sign in. On Windows you can also copy your Yoph calendar into Outlook for the Windows calendar.</p>

<p><strong>Windows:</strong> run the installer; if SmartScreen appears, choose <strong>More info</strong> → <strong>Run anyway</strong>. <strong>macOS:</strong> drag Yoph to Applications, then right-click Yoph and choose <strong>Open</strong> the first time. If macOS says Yoph is damaged, run <code>xattr -cr /Applications/Yoph.app</code> and open it again. Files opened from the folder use the web editor for <code>.yophdoc</code>, <code>.yophpaint</code> and <code>.yophform</code>.</p>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Global keys and app shortcuts.',
          body: `<p>Shortcuts work outside text fields. Press <kbd>g</kbd>, then a second key quickly.</p>

<h2>Go to</h2>
<p><kbd>g</kbd> then <kbd>h</kbd> Home, <kbd>w</kbd> Word, <kbd>t</kbd> Text, <kbd>p</kbd> Planner, <kbd>c</kbd> Calendar, <kbd>l</kbd> Timeline, <kbd>d</kbd> Paint, <kbd>m</kbd> Chats, <kbd>a</kbd> Yoph AI, <kbd>f</kbd> Files, <kbd>r</kbd> Forms, <kbd>s</kbd> Settings. <kbd>?</kbd> opens this page; <kbd>Esc</kbd> closes a dialog or sheet. Converter and Translate have no shortcut.</p>

<h2>In apps</h2>
<p><kbd>Ctrl</kbd> + <kbd>S</kbd> saves Word, Text, Planner, Paint or a form. <kbd>Ctrl</kbd> + <kbd>P</kbd> prints in Word. <kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd> format Word text. Paint uses <kbd>B</kbd> <kbd>E</kbd> <kbd>L</kbd> <kbd>R</kbd> <kbd>O</kbd> <kbd>F</kbd> <kbd>T</kbd> <kbd>I</kbd> and <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>. Timeline uses <kbd>+</kbd>, <kbd>-</kbd> and <kbd>0</kbd>. Chats: <kbd>Enter</kbd> sends; <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. <kbd>Tab</kbd> inserts a tab in Text. On a Mac, use <kbd>Cmd</kbd> for <kbd>Ctrl</kbd>.</p>
`,
        },
        {
          slug: 'settings',
          title: 'Settings',
          icon: 'settings',
          summary: 'Every setting in one page.',
          body: `<p>Settings is at the foot of the rail and on Home. Changes preview at once; <strong>Save changes</strong> keeps them. Search filters the page.</p>

<p><strong>Appearance:</strong> theme, sidebar apps, clock, text size, density and reduce motion. Sidebar apps picks one to six desktop rail apps; Files, Help and Settings stay fixed.</p>

<p><strong>Writing:</strong> document font, autosave, code colours, spellcheck and ask before deleting. <strong>Images:</strong> WebP conversion and compression target. <strong>Chats:</strong> desktop notifications.</p>

<p><strong>Assistant:</strong> file access (Off, Read, Read and write), chat access (Never, Ask, Allow), provider, key, endpoint and model. The built-in assistant needs no key.</p>

<p><strong>Planner, Calendar and data:</strong> hide completed tasks, week start, storage, backup and restore, and clear this browser's copy. <strong>About</strong> shows the version, downloads and help, and resets most preferences; files and your API key stay.</p>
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
          summary: 'Your documents and shared documents.',
          body: `
<p>Word lists your documents and documents shared with you. Open one or press <strong>New</strong>. Search filters titles and previews. Rename, download or delete from a row; view-only shares cannot be renamed or deleted.</p>

<p><code>.yophdoc</code> is a formatted document. <code>.md</code> opens in Word and saves as Markdown. <code>.txt</code> opens in <a href="help.html#/text">Text</a>.</p>

<p>Shared documents show their owner. Removing one in Files removes it from your list; the owner's copy stays.</p>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'Format, save, print and read-only documents.',
          body: `
<p>The editor has a title, toolbar, paper and status bar. Formatting applies to the selection or the next text you type.</p>

<p>Bold, italic, underline and strikethrough format text. H1, H2, H3 and Text set the current line; lists, quote, link and table sit beside them. Undo and redo step through changes.</p>

<p>Word autosave is in Settings. With it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>; leaving with unsaved changes warns first. A blank document saves only when it has content. A view-only document locks the editor.</p>

<p><kbd>Ctrl</kbd> + <kbd>P</kbd> prints; choose <em>Save as PDF</em> in the browser dialog.</p>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'Plain text files and the code editor.',
          body: `
<p>Text lists your <code>.txt</code> files and <code>.txt</code> files shared with you. Hidden app data, including chat files, stays out. Open one or press <strong>New</strong>. Search filters; rows open, rename, download or delete.</p>

<p>There is no formatting toolbar. Code colours can highlight syntax, but the file stays plain text. <kbd>Tab</kbd> inserts a tab. Text autosave is separate from Word; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. A view-only file locks the editor.</p>

<p>Text edits <code>.txt</code> files. Use Word for <code>.md</code> and <code>.yophdoc</code>, and the matching app for other formats.</p>
`,
        },
        {
          slug: 'planner',
          title: 'Planner',
          icon: 'planner',
          summary: 'Lists, tasks, priorities and due dates.',
          body: `<p>A board of lists. A new planner starts with <strong>Tasks</strong>; <strong>New list</strong> adds a column. Click a list name to rename it. The list menu adds a task, clears completed ones or deletes the list after asking. One list always remains.</p>

<p>Type at the foot of a list and press <kbd>Enter</kbd>. The checkbox completes and fades a task; <strong>Hide completed tasks</strong> hides ticked tasks. The top chip counts open and late tasks.</p>

<p>The dot sets priority; the due chip changes the date. <strong>⋯</strong> renames, sets due, completes, moves or deletes. Drag between lists on a computer; use <strong>Move to</strong> on a phone. Due tasks appear in Calendar until completed.</p>
`,
        },
        {
          slug: 'calendar',
          title: 'Calendar',
          icon: 'calendar',
          summary: 'Months, calendars, events and .ics import.',
          body: `<p>One month. The arrows change month, <strong>Today</strong> returns, and the chip counts visible events. Every event belongs to a calendar with a name and colour. The left panel lists them; <strong>+</strong> adds, its menu renames, recolours or deletes, and the eye hides. View-only calendars are marked.</p>

<p>Click or tap a day: side panel on a wide screen, sheet on a phone. Add a title, pick a calendar and press <strong>Add</strong>. Click an event to edit or delete it. Drag it to another day on a computer, or change the date in the sheet on a phone.</p>

<p>Due planner tasks appear with a tick and complete in Planner. <strong>Import .ics</strong> adds events. <strong>Share</strong> makes a link or adds a person. Calendar and Timeline share events.</p>
`,
        },
        {
          slug: 'chats',
          title: 'Chats',
          icon: 'chat',
          summary: 'Groups, shared files, replies and notifications.',
          body: `<p>Group conversations with people you add, separate from <a href="help.html#/ai">Yoph AI</a>. <strong>New group chat</strong> → name it → add people by username or share a join link. A group needs two people before messages can be sent; only the admin can change members.</p>

<p><kbd>Enter</kbd> sends; <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. Messages can be up to 4,000 characters. Click a message to reply; <kbd>Esc</kbd> cancels. Replying to a Yoph AI message asks it again, like <code>@yophai</code>.</p>

<p>The paperclip shares a file as <strong>Can view</strong> or <strong>Can edit</strong> and posts a card with <strong>Open</strong> and <strong>Copy link</strong>. Links in messages are clickable; other sites open in a new tab.</p>

<p>The picture button sends an image from Files, an upload or a camera. Pictures go to <strong>Images</strong> and appear in the chat; click one to zoom, drag to move, and press <strong>×</strong> or <kbd>Esc</kbd> to close. Deleting the picture removes its message.</p>

<p>Notifications are in Settings → Chats; the bell mutes a group. Members can leave; the admin can remove people or delete the chat. <strong>More</strong> → <strong>Customise chat</strong> changes the name, icon and background; a group photo is stored with the chat, not <strong>Images</strong>.</p>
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

<p>View-only calendars are marked in the legend. Their points cannot be dragged, and the add form hides when all calendars are read only.</p>
`,
        },
        {
          slug: 'paint',
          title: 'Paint',
          icon: 'paint',
          summary: 'Tools, layers, canvas size and export.',
          body: `<p>Paint lists drawings; <strong>New</strong> opens a transparent canvas. Draw with a mouse, pen or finger; on a touchscreen the canvas keeps touch for drawing.</p>

<p>Tools: brush, eraser, line, rectangle, ellipse, text, fill and picker. Letter shortcuts are on <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square switches outline and filled; swatches and the colour field set colour; the slider sets size.</p>

<p><strong>+</strong> adds a layer. Click to draw, double-click to rename, the eye hides, the bin deletes. <strong>Clear</strong> removes the active layer's strokes; undo and redo cover layer changes.</p>

<p>Canvas sizes are preset or custom from 100 to 4000 pixels. A <code>.yophpaint</code> stores strokes; a new canvas saves after drawing and Save. Export PNG in Files or Converter.</p>
`,
        },
        {
          slug: 'forms',
          title: 'Forms',
          icon: 'quiz',
          summary: 'Build a form, share it and read responses.',
          body: `<p>Forms collects answers; each form and its responses are one <code>.yophform</code> in the <strong>Forms</strong> folder.</p>

<p><strong>New form</strong> → title and description → add questions. It saves as you work; there is no Save button. A blank form saves only with a title, description or question. <strong>Multiple choice</strong> uses radio buttons or tick boxes; <strong>Text answer</strong> is one line or a larger box. <strong>Required</strong> blocks submission. Drag or press Up/Down to reorder; the bin removes.</p>

<h2>Links</h2>
<p>A <strong>fill link</strong>, made with <strong>Share</strong>, lets anyone answer without seeing responses. Signed-in people are recorded by name and username; others as <strong>No login</strong>. A <strong>file share</strong> opens the form and responses; <strong>Can edit</strong> also changes the form.</p>

<p>Only the owner can make a fill link, and it never shows responses. <strong>Try</strong> previews without saving. <strong>Responses</strong> lists answers and people, with CSV export and delete. <strong>Accepting responses</strong> closes the form when off; deleting the form deletes its responses.</p>
`,
        },
        {
          slug: 'converter',
          title: 'Converter',
          icon: 'sync',
          summary: 'Change a file in the browser.',
          body: `<p>Converts in the browser; nothing is uploaded. Drop a file, use <strong>Choose file</strong>, or pick one with <strong>From Yoph Suite</strong>. It is on Home and can be pinned to the rail.</p>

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
          summary: 'Translate text with MyMemory.',
          body: `<p>Translate is on Home and can be pinned to the desktop rail. Pick a source or leave <strong>Detect language</strong>, pick a target, type up to 500 characters and press <strong>Translate</strong>. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> also translates.</p>

<p><strong>Swap</strong> exchanges languages and text; <strong>Copy</strong> copies the result; <strong>Clear</strong> empties both. Nothing is saved.</p>

<p>The free MyMemory API does the work, so text leaves the browser. Do not paste private text; the service has a daily limit.</p>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant for your files and apps.',
          body: `<p>Yoph AI answers in Markdown and can use files, planner, calendar, forms, help and group chats when allowed. Documents it creates are <code>.yophdoc</code>; ask for <code>.md</code> or <code>.txt</code> if you want those.</p>

<h2>Access</h2>
<p><strong>File access</strong> is Off, Read or Read and write. Off stops answers; Read covers files, planner, calendar, forms and help; Read and write also changes them. <strong>Chat access</strong> is separate: Never, Ask or Allow. Inside a group, <code>@yophai</code> always sees that group.</p>

<p>It can read form responses and edit forms, but cannot submit one. It searches this help library and says when there is no answer. Assistant chats are separate from group chats and saved from the first message. <strong>×</strong> deletes the chat; files it made stay.</p>

<p>The built-in assistant uses Yoph's key and has a daily limit. Your provider key stays in this browser. It can be wrong; read the result and undo by deleting or asking. There is no automatic rollback.</p>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'The file tree, previews, uploads and storage.',
          body: `<p>One tree for documents, drawings, forms, assistant chats and folders; group chats stay in app data. Shared files keep their owner's place.</p>

<p><strong>Documents</strong> holds documents, Markdown and text; <strong>Drawings</strong> Paint files; <strong>Forms</strong> one file per form with responses; <strong>Converted</strong> Converter results. <strong>Images</strong> holds chat pictures.</p>

<p>Click a row to preview; open, share, rename, download or delete. Rename is for owned files; deleting a shared file removes it from your list. Drawings export PNG. <strong>Open with…</strong> lists apps.</p>

<p><strong>New folder</strong> and <strong>Upload</strong> add items. One file can be 15 MB; an account holds 400 MB. Images upload as WebP by default. Drag rows or desktop files. System folders keep their names.</p>

<h2>Where files live</h2>
<p>Small files stay in Yoph's database. With Google Drive configured, files over 3 MB, or files that would fill the local tier, go to Drive and are indexed here. Downloads fetch through Yoph. Hidden app data stays out of Files.</p>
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
          body: `<p>Share a file, form or calendar. Shared items appear in Files, Calendar or Forms.</p>

<p>Files → <strong>Share</strong> makes a link; choose <strong>Can view</strong> or <strong>Can edit</strong>, then <strong>Copy</strong>. Add a person by username and mode. A form has two links: a <strong>fill link</strong> for answers only, and a <strong>file share</strong> for the form and responses. <strong>Can view</strong> opens responses; <strong>Can edit</strong> also changes the form.</p>

<p>Calendar and Timeline share the selected calendar. A link shows the item and owner; signed out it asks for sign-in, signed in it adds and opens.</p>

<h2>Access</h2>
<p><strong>Can view</strong> reads a file, calendar or form and its responses; editing is refused. <strong>Can edit</strong> also changes it. Removing a shared item leaves the owner's copy. Folder shares cover files added later.</p>

<p>If two people save before seeing each other, the second copy gets <code>(conflict)</code>; Word and Text switch to it. The owner can remove people or switch a link to Can view. A fill link never shows responses.</p>
`,
        },
        {
          slug: 'backups',
          title: 'Backups',
          icon: 'download',
          summary: 'Export and restore a JSON copy.',
          body: `
<p>The account is the main copy; a backup is extra.</p>

<p>Settings → <strong>Files and data</strong> → <strong>Export a backup</strong> writes one readable JSON file with files, folders, preferences and theme. It is not a password vault.</p>

<p><strong>Restore</strong> asks first, replaces matching paths and restores preferences and theme. Files not in the backup stay; a signed-out local copy is replaced.</p>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'What is stored and what leaves the browser.',
          body: `<p>Work lives in your account on Yoph's server and is cached in this browser. The account holds files, folders, forms, chats, planner, calendars, preferences and shares. The browser holds the session token, preferences, a local tree and your assistant API key.</p>

<p>Files, settings and shares sync through Yoph's server. With Google Drive configured, large files are stored in Drive and indexed by Yoph; opening one fetches it through Yoph. Yoph AI sends the message and the content its tools read to the model: through Yoph's server to Google's Gemini API for the built-in assistant, or to your provider. That can include files, tasks, events, forms, help articles and allowed group chats.</p>

<p>Converter works in the tab; only <strong>Save to Yoph Suite</strong> sends the result to your account. Translate sends text to MyMemory.</p>

<p>Sign out on shared computers. Clearing the browser removes the local copy, not the account. Delete the account in <a href="settings.html#s-account">Settings → Account</a> to remove everything.</p>
`,
        },
        {
          slug: 'troubleshooting',
          title: 'If something goes wrong',
          icon: 'help',
          summary: 'Common problems and fixes.',
          body: `<h2>A file is missing or another device is stale</h2>
<p>Sign in to the right account and wait for sync. Search Files; shared files can sit outside their usual folder. Refresh and watch the sync ring; if it stays still, sign out and back in. A link share appears after you open it, and a file deleted by someone else stays gone.</p>

<h2>Saving fails or the account is full</h2>
<p>An account holds 400 MB. Delete drawings or large uploads; uploads and converter results over 15 MB are refused. Pictures are compressed to WebP unless you turn that off in Settings → Images.</p>

<h2>No notifications, form link or assistant answer</h2>
<p>Turn notifications on in Settings → Chats and allow them in the browser; keep a tab open, or use the desktop app. A fill link comes from Forms → Share, and the owner must keep Accepting responses on. For the assistant, check File access, the daily limit, your provider's status and Chat access.</p>
`,
        },
      ],
    },
  ],
};
