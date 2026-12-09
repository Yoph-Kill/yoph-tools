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
<p>Yoph Suite keeps documents, text, tasks, calendars, chats, forms, drawings and an assistant in one account. Work syncs across devices.</p>

<p>Help, share links and form fill links open without an account. <a href="signup.html">Create one</a> or <a href="signin.html">sign in</a> to use the tools.</p>

<h2>Navigation</h2>
<p>On a computer, Home and up to six apps you choose in Settings appear in the rail. Drag to reorder; Files, Help and Settings stay at the foot. This changes the desktop rail only.</p>

<p>On a phone, the rail keeps Home, Word, Planner, Calendar, Chats, Paint and Yoph AI. Text, Timeline, Forms, Converter and Translate are on Home. Admins also see Admin on Home.</p>

<h2>Saving</h2>
<p>Planner, Calendar, Chats and Forms save as you work. Word and Text can autosave; Paint saves with Save. New files stay unsaved until they have content.</p>

<p>Files holds everything you own. See <a href="help.html#/sharing">Sharing</a>, <a href="help.html#/forms">Forms</a> and <a href="help.html#/backups">Backups</a>; press <kbd>?</kbd> for shortcuts.</p>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, sync and account changes.',
          body: `
<p>An account holds files, forms, chats, planner, calendars, preferences and shares. Usernames are 3 to 24 lowercase letters, numbers, dots, dashes or underscores, starting with a letter or number. Passwords need at least 8 characters; a display name is optional.</p>

<p>Settings → Account changes your display name and icon. Turn on <strong>Use a photo</strong> to upload a profile picture; it is cropped square, converted to WebP and compressed. The photo is stored with your account, not as a file in <strong>Images</strong>, so deleting images does not remove it, and it does not count toward the 400 MB file allowance. If it cannot load, the icon falls back to its colour and character. <strong>Manage</strong> changes your username or password, or deletes the account. Each asks for your current password.</p>

<p>The account is the source of truth and this browser keeps a copy. The avatar ring shows sync. Signing out or clearing the browser does not delete the account.</p>

<p>An account can hold 400 MB in total, with one file up to 15 MB. When Google Drive is configured, large files may be stored there and still count toward the same total.</p>

<p>A one-off admin message may appear after sign-in. Close it once; it does not appear on public pages.</p>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Global keys and app shortcuts.',
          body: `<p>Shortcuts work outside text fields. Press <kbd>g</kbd>, then a second key within a second.</p>

<h2>Go to</h2>
<table>
  <tr><th>Keys</th><th>Page</th></tr>
  <tr><td><kbd>g</kbd> then one of <kbd>h</kbd> <kbd>w</kbd> <kbd>t</kbd> <kbd>p</kbd> <kbd>c</kbd> <kbd>l</kbd> <kbd>d</kbd> <kbd>m</kbd> <kbd>a</kbd> <kbd>f</kbd> <kbd>r</kbd> <kbd>s</kbd></td><td>Home, Word, Text, Planner, Calendar, Timeline, Paint, Chats, Yoph AI, Files, Forms, Settings</td></tr>
  <tr><td><kbd>?</kbd></td><td>This page</td></tr>
  <tr><td><kbd>Esc</kbd></td><td>Close a dialog or sheet</td></tr>
</table>
<p>Converter and Translate have no shortcut.</p>

<h2>In apps</h2>
<p><kbd>Ctrl</kbd> + <kbd>S</kbd> saves Word, Text, Paint or a form. <kbd>Ctrl</kbd> + <kbd>P</kbd> prints in Word. <kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd> format Word text. Paint uses <kbd>B</kbd> <kbd>E</kbd> <kbd>L</kbd> <kbd>R</kbd> <kbd>O</kbd> <kbd>F</kbd> <kbd>T</kbd> <kbd>I</kbd> and <kbd>Ctrl</kbd> + <kbd>Z</kbd> / <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd>. Timeline uses <kbd>+</kbd>, <kbd>-</kbd> and <kbd>0</kbd>. Chats: <kbd>Enter</kbd> sends; <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. <kbd>Tab</kbd> inserts a tab in Text. On a Mac, use <kbd>Cmd</kbd> for <kbd>Ctrl</kbd>.</p>
`,
        },
        {
          slug: 'settings',
          title: 'Settings',
          icon: 'settings',
          summary: 'Every setting in one page.',
          body: `<p>Settings is at the foot of the rail and on Home. Changes preview at once; <strong>Save changes</strong> keeps them. Search filters the page.</p>

<h2>Appearance and writing</h2>
<p><strong>Appearance:</strong> theme, sidebar apps, clock, text size, density and reduce motion. Sidebar apps picks one to six desktop rail apps; Files, Help and Settings stay fixed.</p>
<p><strong>Writing:</strong> document font, Word and Text autosave, code colours, spellcheck and ask before deleting. With autosave off, use Save.</p>
<p><strong>Images:</strong> convert image uploads to WebP, on by default, and choose the compression target. A converted image is reduced until it fits that size.</p>

<h2>Chats, assistant and data</h2>
<p><strong>Chats:</strong> desktop notifications for new group messages in the background.</p>
<p><strong>Assistant:</strong> file access is Off, Read or Read and write; chat access is Never, Ask or Allow. Provider, API key, endpoint and model set the model; the built-in assistant needs no key.</p>
<p><strong>Planner, Calendar and data:</strong> hide completed tasks, choose the week start, see storage used, export or restore a backup, and clear this browser's copy. <strong>About</strong> resets preferences without deleting files or your API key.</p>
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

<p>Bold, italic, underline and strikethrough format text. H1, H2, H3 and Text set the current line. Lists, quote, link and table tools sit beside them. Undo and redo step through changes; Print opens the browser dialog.</p>

<p>Word autosave is in Settings. With it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. A blank document saves only when it has content. A view-only document locks the editor. Leaving with unsaved changes warns first.</p>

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

<p>Type at the foot of a list; press <kbd>Enter</kbd>. The checkbox completes and fades a task; <strong>Hide completed tasks</strong> hides ticked tasks. The top chip counts open and late tasks.</p>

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
          body: `<p>Group conversations with people you add, separate from <a href="help.html#/ai">Yoph AI</a>. Press <strong>New group chat</strong>, name it and add people by username. A group needs at least two people; only the admin can change members.</p>

<p><kbd>Enter</kbd> sends; <kbd>Shift</kbd> + <kbd>Enter</kbd> adds a line. Messages can be up to 4,000 characters. Click a message to reply; <kbd>Esc</kbd> cancels. Replying to a Yoph AI message asks it again, like <code>@yophai</code>.</p>

<p>The paperclip shares a file as <strong>Can view</strong> or <strong>Can edit</strong>. It makes a link and posts a card with <strong>Open</strong> and <strong>Copy link</strong>. Paste a Yoph share link on its own to make the same card.</p>

<p>Links in messages are clickable. A link to another site opens in a new browser tab; a link to Yoph stays in the current tab.</p>

<p>The picture button sends an image. Pick one from Files, upload one, or take a photo; new pictures go to <strong>Images</strong> and appear in the chat as a picture, not a share link. Click a picture to open it; use the wheel or zoom buttons, drag to move, and press <strong>×</strong> or <kbd>Esc</kbd> to close. If the owner deletes the picture, its chat message is removed.</p>

<p>Notifications are in Settings → Chats. The bell mutes a group. Members can leave; the admin can remove people or delete the chat. Leaving removes it from your list and leaves everyone else's copy.</p>

<p>The admin can open <strong>More</strong> → <strong>Customise chat</strong> to change the name, icon and message background. Turn on <strong>Use a photo</strong> in the icon customiser to upload or take a square group photo; it is stored with the chat, not as a file in <strong>Images</strong>. <strong>Default</strong> uses your theme background.</p>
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
          body: `<p>Paint lists drawings; <strong>New</strong> opens a transparent canvas. Draw with a mouse, pen or finger; on a touchscreen the canvas keeps touch for drawing instead of scrolling.</p>

<p>Tools: brush, eraser, line, rectangle, ellipse, text, fill and picker. Letter shortcuts are on <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square switches outline and filled; swatches and the colour field set colour; the slider sets size.</p>

<p><strong>+</strong> adds a layer. Click to draw, double-click to rename, the eye hides, the bin deletes. <strong>Clear</strong> removes the active layer's strokes. Undo and redo cover layer changes.</p>

<p>Canvas sizes are preset or custom from 100 to 4000 pixels. A <code>.yophpaint</code> stores strokes; a new canvas saves only after drawing and Save. Export PNG in Files or Converter.</p>
`,
        },
        {
          slug: 'forms',
          title: 'Forms',
          icon: 'quiz',
          summary: 'Build a form, share it and read responses.',
          body: `<p>Forms collects answers; each form and its responses are one <code>.yophform</code> in the <strong>Forms</strong> folder. Forms is on Home and can be pinned to the desktop rail.</p>

<p><strong>New form</strong> → title and description → add questions. It saves as you work; there is no Save button. A blank form saves only with a title, description or question.</p>

<p><strong>Multiple choice</strong> uses radio buttons or tick boxes; <strong>Text answer</strong> is one line or a larger box. <strong>Required</strong> blocks submission. Drag or press Up/Down to reorder; the bin removes.</p>

<h2>Links</h2>
<p>A <strong>fill link</strong>, made in Forms with <strong>Share</strong>, lets anyone answer without seeing responses. Signed-in people are recorded by name and username; others as <strong>No login</strong>. A <strong>file share</strong> opens the form and responses; <strong>Can edit</strong> also changes the form.</p>

<p>Only the owner can make a fill link, and it never shows responses. <strong>Try</strong> previews without saving a response. <strong>Responses</strong> lists answers and people, with CSV export and a delete button. Turn off <strong>Accepting responses</strong> to close the form; deleting the form deletes its responses.</p>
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
          body: `<p>Translate is on Home and can be pinned to the desktop rail; the phone rail stays fixed. Pick a source or leave <strong>Detect language</strong>, pick a target, type up to 500 characters and press <strong>Translate</strong>. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> also translates.</p>

<p><strong>Swap</strong> exchanges languages and text. <strong>Copy</strong> copies the result; <strong>Clear</strong> empties both boxes. Nothing is saved in your account.</p>

<p>The free MyMemory API does the work, so the text leaves the browser. Do not paste private text. The service has a daily limit; if it refuses, wait and try again.</p>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant for your files and apps.',
          body: `<p>Yoph AI answers in Markdown and can use files, planner, calendar, forms, help and group chats when allowed. Documents it creates are <code>.yophdoc</code>; ask for <code>.md</code> or <code>.txt</code> if you want those.</p>

<h2>Access</h2>
<p><strong>File access</strong> is Off, Read or Read and write. Off stops answers; Read covers files, planner, calendar, forms and help; Read and write also changes them.</p>
<p><strong>Chat access</strong> is separate: Never, Ask or Allow. Inside a group, <code>@yophai</code> always sees that group.</p>
<p>It can read form responses and edit forms, but cannot submit one. It searches this help library and says when there is no answer. Assistant chats are separate from group chats and saved from the first message. <strong>×</strong> deletes the chat; files it made stay. Shared chats open read only or editable.</p>
<p>The built-in assistant uses Yoph's key and has a daily limit. Your provider key stays in this browser. It can be wrong; read the result and undo by deleting or asking. There is no automatic rollback.</p>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'The file tree, previews, uploads and storage.',
          body: `<p>One tree for documents, drawings, forms, assistant chats and folders. Group chats stay in app data.</p>

<p><strong>Documents</strong> holds documents, Markdown and text; <strong>Drawings</strong> holds Paint files; <strong>Forms</strong> holds one file per form with responses; <strong>Converted</strong> holds Converter results. Shared files keep their owner's place; a name clash shows the owner.</p>

<p>Click a row to preview. Open, share, rename, download or delete from the buttons. Rename is for owned files; deleting a shared file removes it from your list. Drawings also export PNG. <strong>Open with…</strong> lists apps.</p>

<p><strong>New folder</strong> and <strong>Upload</strong> add folders and files. One file can be up to 15 MB; an account can hold 400 MB in total. Images upload as WebP by default, and <strong>Images</strong> holds pictures sent in chats. Drag rows or desktop files. System folders keep their names. Deleting here removes from the app; there is no bin.</p>

<h2>Where files live</h2>
<p>Small files stay in Yoph's database. When Google Drive storage is configured, files over 3 MB, or files that would fill the local tier, go to Drive and are indexed here. Files and the download button fetch them through Yoph, so the Drive copy is never exposed directly. Hidden app data stays out of Files so chats and settings open quickly.</p>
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

<p>Files → <strong>Share</strong> makes a link; choose <strong>Can view</strong> or <strong>Can edit</strong>, then <strong>Copy</strong>. Add a person by username and mode.</p>

<p>A form has two links: a <strong>fill link</strong> for answers only, and a <strong>file share</strong> for the form and responses. <strong>Can view</strong> opens responses; <strong>Can edit</strong> also changes the form.</p>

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

<p>Settings → <strong>Files and data</strong> → <strong>Export a backup</strong> writes one JSON file with files, folders, preferences and theme. It is readable, not a password vault.</p>

<p><strong>Restore a backup</strong> asks first. It replaces matching paths and restores preferences and theme. Files in your account that are not in the backup stay; a signed-out local copy is replaced.</p>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'What is stored and what leaves the browser.',
          body: `<p>Work lives in your account on Yoph's server and is cached in this browser.</p>

<p><strong>Account:</strong> files, folders, forms, chats, planner, calendars, preferences and shares. <strong>Browser:</strong> session token, preferences, local tree and your assistant API key.</p>

<p>Files, settings and shares sync through Yoph's server. When Google Drive storage is configured, large files are stored in Drive and indexed by Yoph; opening one fetches it through Yoph. Yoph AI sends the message and the content its tools read to the model: through Yoph's server to Google's Gemini API for the built-in assistant, or to your provider. That can include files, tasks, events, forms, help articles and allowed group chats.</p>

<p>Converter works in the tab; only <strong>Save to Yoph Suite</strong> sends the result to your account. Translate sends text to MyMemory.</p>

<p>Sign out on shared computers. Clearing the browser removes the local copy, not the account. Delete the account in <a href="settings.html#s-account">Settings → Account</a> to remove everything.</p>
`,
        },
        {
          slug: 'troubleshooting',
          title: 'If something goes wrong',
          icon: 'help',
          summary: 'Common problems and fixes.',
          body: `<h2>A file is missing</h2>
<p>Sign in to the right account and wait for sync. Search in Files; shared files can sit outside their usual folder. A link share appears after you open it; a share sent to you arrives on its own.</p>

<h2>Changes do not reach another device</h2>
<p>Refresh and watch the sync ring. If it stays still, sign out and back in. A file deleted by someone else, or a share removed by its owner, stays gone.</p>

<h2>Saving fails, or the account is full</h2>
<p>An account holds 400 MB in total. Delete drawings or large uploads; the uploader refuses files over 15 MB. Converter refuses results over 15 MB. Pictures are compressed to WebP unless you turn that off in Settings → Images.</p>

<h2>No notifications, form link or assistant answer</h2>
<p>Turn notifications on in Settings → Chats and allow them in the browser; keep a tab open. A fill link comes from Forms → Share, and the owner must keep Accepting responses on. For the assistant, check File access, the daily limit, your provider's status and Chat access; it needs a connection.</p>
`,
        },
      ],
    },
  ],
};
