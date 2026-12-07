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
<p>Yoph Suite keeps writing, planning, calendars, group chats, forms, drawings and an assistant in one account. Your work syncs between devices.</p>

<p>Most tools need an account. Help and form fill links open without one. <a href="signup.html">Create an account</a> or <a href="signin.html">sign in</a>; a tool opened while signed out returns there after sign-in.</p>

<p>The rail has Home, Word, Planner, Calendar, Chats, Paint and Yoph AI, then Files, Help and Settings. Home also offers Text, Timeline, Forms and Converter. Forms and Converter are Home-only; they are not in the rail.</p>

<p>Word and Text have separate autosave switches in Settings. Planner, Calendar, Chats and Forms save as you work. Paint saves when you press Save. A blank new file is not saved until it has content.</p>

<p>Files holds the tree. <a href="help.html#/sharing">Sharing</a> explains links. <a href="help.html#/forms">Forms</a> explains answers. Press <kbd>?</kbd> for shortcuts.</p>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, sync and account changes.',
          body: `
<p>Your account holds files, forms, chats, planner, calendars, preferences and shares.</p>

<p>Usernames are 3 to 24 characters: letters, numbers, dots, dashes or underscores, starting with a letter or number. Passwords need at least 8 characters. A display name is optional and defaults to the username. The browser keeps you signed in until you sign out.</p>

<p>Settings → Account changes your display name and icon. <strong>Manage</strong> changes your username or password, or deletes the account; each asks for your current password. A new password signs out your other devices.</p>

<p>Your account is the source of truth; the browser keeps a copy so pages open quickly. The ring around your account icon shows a save in progress. An editor warns before you leave with unsaved changes.</p>

<p>Signing out or clearing the browser does not delete your account.</p>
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
<p>The letter after <kbd>g</kbd> must follow within about a second. Converter has no shortcut because it is Home-only.</p>

<h2>Word and Text</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save now</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd></td><td>Bold, italic, underline in Word</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>P</kbd></td><td>Print, or save as PDF in Word</td></tr>
  <tr><td><kbd>Tab</kbd></td><td>Insert a tab in Text</td></tr>
</table>

<h2>Paint, Timeline, Chats and Forms</h2>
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
<p>Settings is at the foot of the rail. Changes preview at once; press <strong>Save changes</strong> to keep them. The search box filters the page.</p>

<h2>Account</h2>
<p>Display name, icon, username, password and sign out. See <a href="help.html#/accounts">Your account</a>.</p>

<h2>Appearance and writing</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Theme</td><td>Light, Dark or System.</td></tr>
  <tr><td>Clock</td><td>12 or 24 hour.</td></tr>
  <tr><td>Text size</td><td>Normal, Large or Larger.</td></tr>
  <tr><td>Density</td><td>Comfortable or Compact.</td></tr>
  <tr><td>Reduce motion</td><td>Stops transitions.</td></tr>
  <tr><td>Document font</td><td>Serif or Sans.</td></tr>
  <tr><td>Word autosave / Text autosave</td><td>Save shortly after typing; off adds Save.</td></tr>
  <tr><td>Code colours</td><td>Colours code in Text.</td></tr>
  <tr><td>Spellcheck</td><td>Underlines unknown words in Word and Text.</td></tr>
  <tr><td>Ask before deleting</td><td>Asks before deleting files.</td></tr>
</table>

<h2>Chats</h2>
<p><strong>Desktop notifications</strong> asks the browser for permission. When on, a new group message can raise a notification while Yoph Suite is in the background.</p>

<h2>Assistant</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>File access</td><td><strong>Off</strong> turns the assistant off. <strong>Read</strong> allows files, planner, calendar, forms and help. <strong>Read and write</strong> also allows changes.</td></tr>
  <tr><td>Chat access</td><td><strong>Never</strong> stops Yoph AI from reading group chats outside Chats. <strong>Ask</strong> shows a popup each time. <strong>Allow</strong> reads without asking. The assistant inside a group always sees that group.</td></tr>
  <tr><td>Provider / API key / Endpoint / Model</td><td>Built-in or your own provider. A custom key stays in this browser; the built-in model is fixed.</td></tr>
  <tr><td>Status</td><td>Built-in assistant or your key.</td></tr>
</table>

<h2>Planner, Calendar and data</h2>
<p><strong>Hide completed tasks</strong> keeps ticked tasks out of the planner. <strong>Week starts on</strong> moves the first calendar column between Monday and Sunday.</p>
<p><strong>Storage used</strong> shows your space. <strong>Export a backup</strong> writes one JSON file; <strong>Restore a backup</strong> replaces matching names. <strong>Delete all data</strong> signs this browser out and clears its copy; files in your account stay.</p>
<p><strong>Reset preferences</strong> in About restores defaults without touching files or the assistant API key.</p>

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
          summary: 'Your document list: open, search, rename, download, delete.',
          body: `
<p>Word lists your documents and those shared with you. Pick one to edit, or <strong>New</strong> for a blank editor. A blank new document is not saved until it has content.</p>

<p>Rows show the title, preview and change time. Search filters title and preview. Rename, download or delete from the row; view-only shares cannot rename or delete.</p>

<p><code>.yophdoc</code> files are formatted documents stored as HTML. <code>.md</code> files open in the same editor and save back as Markdown. <code>.txt</code> files open in <a href="help.html#/text">Text</a>, not Word.</p>

<p>Shared documents stay in the owner's list and show the owner's name. Deleting a document in Files removes it from Word too.</p>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'Toolbar, status bar, saving, read-only and print.',
          body: `
<p>The editor has a title, toolbar, paper and status bar. The toolbar changes the selection or what you type next.</p>

<p>Bold, italic, underline and strikethrough format the selection. H1, H2, H3 and Text set the current line. Bulleted list, numbered list and quote wrap the line. Link asks for an address; Table inserts a 3 × 3 table. Undo and redo step through changes; Print opens the browser dialog.</p>

<p>Word autosave is in Settings. With it on, the editor saves after you stop typing and when you leave; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. Leaving with unsaved changes warns first. A blank document is saved only when it has content.</p>

<p>The status bar shows word and character counts, the document name and save state. A view-only document locks the paper and toolbar and says <em>Read only</em>.</p>

<p><kbd>Ctrl</kbd> + <kbd>P</kbd> or the print button opens the browser dialog; choose <em>Save as PDF</em> there.</p>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'The text file list and plain text editor.',
          body: `
<p>Text lists plain text, Markdown, JSON and source files, plus files shared with you. Pick one, or <strong>New</strong> for a blank editor. A blank new file is not saved until it has content.</p>

<p>Text is plain: no formatting toolbar. <strong>Code colours</strong> can colour keywords, strings and comments, but the file stays plain text. <kbd>Tab</kbd> inserts a tab.</p>

<p>Text autosave is separate from Word. With it on, the editor saves after you stop typing and when you leave; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. Leaving with unsaved changes warns first. A blank file is saved only when it has content.</p>

<p>The status bar shows lines, characters, the file name and save state. A view-only file locks the editor and says <em>Read only</em>.</p>

<p>Files can open any text file in Text, including Markdown, HTML, JSON, chat and document files. Edit source only when you mean to; Word is safer for documents.</p>
`,
        },
        {
          slug: 'planner',
          title: 'Planner',
          icon: 'planner',
          summary: 'Lists, tasks, priorities and due dates.',
          body: `
<p>The planner is a board of lists. A new planner starts with <strong>Tasks</strong>; add a list per project, person or week.</p>

<p>Type at the foot of a list and press <kbd>Enter</kbd>. The checkbox marks a task done and fades it; it stays in the list. <strong>Hide completed tasks</strong> hides ticked tasks. The top chip counts open and late tasks.</p>

<p>The dot sets low, normal or high priority. A due task shows <em>Today</em>, <em>Tomorrow</em> or a short date, in accent when late. Click the chip to change the date.</p>

<p><strong>⋯</strong> opens Rename, Due, Mark as done, Move to and Delete. Double-click to rename. Drag a card between lists on a computer; on a phone, use <strong>Move to</strong>.</p>

<p><strong>New list</strong> adds a column. Click a list name to rename it. The list menu adds a task, clears completed ones, or deletes the list and its tasks after asking. One list always remains. A due task appears in the calendar until you tick it off.</p>
`,
        },
        {
          slug: 'calendar',
          title: 'Calendar',
          icon: 'calendar',
          summary: 'Months, calendars, events and .ics import.',
          body: `
<p>The calendar shows one month. The arrows move between months, <strong>Today</strong> returns to this month, and the chip counts visible events.</p>

<p>Every event belongs to a calendar with a name and colour. The left panel lists them with counts. <strong>+</strong> adds one; its menu renames, recolours or deletes it; the eye hides it. A view-only calendar is marked <em>Read only</em>.</p>

<p>Click or tap a day. On a wide screen it opens in the right panel; on a phone it opens as a sheet. Type a title, choose a calendar and press <strong>Add</strong>. Click an event to change its title, date, calendar or notes, or to delete it. Drag an event to another day on a computer; on a phone, change the date in the sheet.</p>

<p>A due planner task appears on its day with a tick. Ticking it here also completes it in the planner.</p>

<p><strong>Import .ics</strong> adds events from another calendar app. <strong>Share</strong> makes a link or adds a person; a view share can read, an edit share can change. See <a href="help.html#/sharing">Sharing</a>. The calendar and the timeline read the same events.</p>
`,
        },
        {
          slug: 'chats',
          title: 'Chats',
          icon: 'chat',
          summary: 'Group chats, shared files, replies and the assistant.',
          body: `
<p>Chats are group conversations with people you add. They are separate from assistant conversations in <a href="help.html#/ai">Yoph AI</a>.</p>

<p>Press <strong>New group chat</strong>, give it a name and add people by username. A group needs at least two people before messages can be sent. Only the admin can add or remove people.</p>

<p>Type a message and press <kbd>Enter</kbd>; <kbd>Shift</kbd> + <kbd>Enter</kbd> starts a new line. Click a message to reply to it, or press <kbd>Esc</kbd> to cancel the reply. Replying to a Yoph AI message asks the assistant again, just like typing <code>@yophai</code>.</p>

<p>Press the paperclip, pick a file and choose <strong>Can view</strong> or <strong>Can edit</strong>. The message becomes a file card with <strong>Open</strong> and <strong>Copy link</strong>. If the file has no link, the card says so. Paste a Yoph share link into the message box and it becomes the same kind of card.</p>

<p>Turn desktop notifications on in Settings → Chats and allow them in the browser. Notifications appear while Yoph Suite is in the background. Use the bell in the chat header to mute a group. A member can leave a group; the admin can remove people. Removing the chat from your list does not delete anyone else's copy.</p>
`,
        },
        {
          slug: 'timeline',
          title: 'Timeline',
          icon: 'timeline',
          summary: 'Events in date order, zoom and sharing.',
          body: `
<p>Timeline places your events along a line, oldest to newest. It reads the same calendars as the Calendar app.</p>

<p>Scroll sideways, zoom with <kbd>+</kbd> and <kbd>-</kbd>, and press <kbd>0</kbd> to fit the whole line. On a trackpad, <kbd>Ctrl</kbd> + wheel zooms around the pointer.</p>

<p>Pick a date, type what happened, choose a calendar and press <strong>Add</strong>. A point is an event, so it appears in the calendar too. Drag a point sideways to move it. Click a point to delete it; the dialog names the event and asks first.</p>

<p>A view-only calendar is marked in the legend. Its points cannot be dragged, and the add form is hidden if every calendar is read only.</p>
`,
        },
        {
          slug: 'paint',
          title: 'Paint',
          icon: 'paint',
          summary: 'Tools, layers, canvas size, saving and export.',
          body: `
<p>Paint opens your drawings as thumbnails. <strong>New</strong> opens a blank canvas. Draw with a mouse, pen or finger; on a touchscreen the canvas keeps touch input for drawing instead of scrolling.</p>

<p>Tools: brush, eraser, line, rectangle, ellipse, text, fill and colour picker. Each has a letter shortcut; see <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square button switches outline and filled. Eight swatches and a colour field set the colour; the slider sets the size.</p>

<p><strong>+</strong> adds a layer. Click to draw on it, double-click its name to rename, use the eye to hide, and the bin to delete. <strong>Clear</strong> removes strokes on the active layer only. Undo and redo cover layer changes.</p>

<p>The size button offers 1200 × 800, 1600 × 1000, 1080 × 1080, 800 × 600, or a custom size from 100 to 4000 pixels. Strokes scale with the canvas.</p>

<p>A drawing is stored as strokes in a <code>.yophpaint</code> file. A new canvas is not saved until you draw something and press Save, or press Save after changing the name. Leaving with unsaved changes asks first. For a PNG, use <strong>Export PNG</strong> in Files or open the drawing in <a href="help.html#/converter">Converter</a>.</p>

<p>Drawings use more space than text. A few large ones can fill the account's 1 MB; check Settings → Files and data.</p>
`,
        },
        {
          slug: 'forms',
          title: 'Forms',
          icon: 'quiz',
          summary: 'Build a form, share a fill link and read responses.',
          body: `
<p>Forms collects answers without spreadsheets or another service. Every form and all of its responses live together in one file in the <strong>Forms</strong> folder. Forms is on Home, not in the rail.</p>

<p>Open <strong>Forms</strong> on Home and press <strong>New form</strong>. Give it a title and description, then add questions. Forms save as you work; there is no Save button. A blank form is not saved until it has a title, a description or a question.</p>

<p><strong>Multiple choice</strong> shows radio buttons, or tick boxes when <strong>Allow more than one answer</strong> is on. <strong>Text answer</strong> gives a single-line field or a larger box. <strong>Required</strong> stops a response until that question is answered. Drag the grip beside a question to reorder it, or focus the grip and press Up or Down. Use the bin to remove one.</p>

<h2>Two kinds of link</h2>
<table>
  <tr><th>Link</th><th>What it does</th></tr>
  <tr><td>Fill link</td><td>Made in Forms with <strong>Share</strong>. Anyone can complete the form; it never shows the responses. Signed-in people are recorded with their display name and username; everyone else is recorded as <strong>No login</strong>.</td></tr>
  <tr><td>File share</td><td>Made with <strong>File sharing</strong> here or from Files. <strong>Can view</strong> opens the form and its responses; <strong>Can edit</strong> also lets the person change the form.</td></tr>
</table>
<p>Only the owner can make a fill link. A fill link cannot be used to read other people's answers.</p>

<p><strong>Try</strong> opens the form as a respondent sees it; a test response is not saved. <strong>Responses</strong> lists every answer with the person's name, username, time and each answer; the owner can export the responses as CSV.</p>

<p>Turn off <strong>Accepting responses</strong> in the editor to close the form. The fill link then shows that the form is closed. Deleting the form deletes its responses too. An account holds about 1 MB, so export long-running responses.</p>
`,
        },
        {
          slug: 'converter',
          title: 'Converter',
          icon: 'sync',
          summary: 'Change a file in your browser, then save or download it.',
          body: `
<p>Converter changes a file without uploading it. Everything happens in the browser tab. It is on Home, not in the rail.</p>

<p>Drop a file onto the page, use <strong>Choose file</strong>, or use <strong>From Yoph Suite</strong> to pick a document, drawing, form or other file already in your account.</p>

<p>The output list follows the input. Paint drawings and images become PNG, JPEG, WebP or a one-page PDF. Documents become HTML, plain text or Markdown. Markdown and text become HTML or plain text. Forms become CSV, JSON or an HTML table of responses. Assistant chats become HTML, text, Markdown or JSON. Audio becomes WAV. A PDF becomes a PNG, JPEG or WebP of its first page.</p>

<p>Unusual images use the ImageMagick engine; PDFs use PDF.js. Both run in the browser. A very large file may take a moment.</p>

<p>After conversion, the result appears with a preview. <strong>Save to Yoph Suite</strong> puts it in the <strong>Converted</strong> folder; <strong>Download</strong> saves it to your device. Saving replaces a file of the same name after asking. The account limit is 1 MB; Converter refuses a result that would take you over it.</p>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant that can read your files, planner, calendar, forms, help and group chats.',
          body: `
<p>Yoph AI answers with Markdown and can use your files, planner, calendar, forms, the built-in help library and group chats when you allow it. When it makes a document, it saves a <code>.yophdoc</code> in Documents. Ask for Markdown or plain text when you want a <code>.md</code> or <code>.txt</code> file instead.</p>

<p>It can write a first draft, summarise or rewrite a document, find files and quote what they say, add or complete planner tasks, add or move calendar events, list and edit forms, explain an app from its help article, and read group chats when Chat access allows it.</p>

<h2>File access</h2>
<table>
  <tr><th>Level</th><th>Behaviour</th></tr>
  <tr><td>Off</td><td>The assistant will not answer.</td></tr>
  <tr><td>Read</td><td>It can read files, planner, calendar, forms and help.</td></tr>
  <tr><td>Read and write</td><td>It can also create, change and delete them. It cannot rename or delete system folders.</td></tr>
</table>

<p>Chat access is separate from file access. <strong>Never</strong> stops Yoph AI from reading group chats. <strong>Ask</strong> shows a popup each time it wants to read one. <strong>Allow</strong> lets it read them without asking. This affects Yoph AI outside the Chats app. The assistant summoned with <code>@yophai</code> inside a group always sees that group and is not changed by this setting.</p>

<p>Yoph AI can list forms, read their questions and responses and edit a form's questions. It cannot complete a form or read a fill link's responses. A form fill link is not a file share.</p>

<p>Ask how a feature works, where a control lives or what a setting does. Yoph AI searches the same help library as the Help page and answers from the matching articles. If the help does not cover it, it says so.</p>

<p>Assistant chats are not group chats. A chat is saved with the first message and stays in the sidebar, titled from that message. Click one to continue it. The <strong>×</strong> deletes the chat; files it made stay. A shared chat opens read only or editable.</p>

<p>The built-in Yoph AI uses Yoph's server key; there is nothing to paste. It has a daily limit. With your own provider, add its key in Settings; the key stays in this browser. It is a language model: it can be confidently wrong, so read what it produced. If a change is wrong, delete the file or ask it to undo it; there is no automatic rollback.</p>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'The file tree, previews, sharing and storage.',
          body: `
<p>Files is one tree for documents, drawings, forms, assistant chats and any folders you make. Group chats stay with app data and do not appear here.</p>

<p>You will see <strong>Documents</strong> (documents, Markdown and text), <strong>Drawings</strong> (Paint files), <strong>Forms</strong> (one file per form with its questions and responses) and <strong>Converted</strong> (results saved from Converter). Shared files keep their place in the owner's tree, so they can appear outside these folders. If a name clashes, yours keeps the plain name and the shared one is shown with the owner's name.</p>

<p>Click a row to preview it. The buttons above the preview open, share, rename, download or delete it. Rename appears only for files you own; for a shared file, delete removes it from your list. Drawings also have <strong>Export PNG</strong>. <strong>Open with…</strong> lists every app that can open the file; double-click opens the default app. A <code>.txt</code> file opens in Text; a document offers Word and Text; a form offers Forms.</p>

<p><strong>New folder</strong> makes a folder. <strong>Upload</strong> adds files from your device as text; files over 400 KB are refused. Drag a row onto a folder, or drag files in from your desktop. System folders keep their names.</p>

<p>An account holds about 1 MB, and one file can be up to 1 MB. Settings → Files and data shows what you use. Deleting a document here removes it from Word too; there is no bin.</p>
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
<p>Share a file, a form or a whole calendar. A shared file appears in the other person's Files; a shared calendar appears in Calendar; a shared form opens in Forms.</p>

<p>Select a file in Files and press <strong>Share</strong>. The sheet makes a link. Choose <strong>Can view</strong> or <strong>Can edit</strong>, then <strong>Copy</strong>. To share with one person, type their username, choose a mode and press <strong>Add</strong>.</p>

<p>A form has two links. The <strong>fill link</strong> is made in Forms and lets anyone complete the form without seeing responses. A <strong>file share</strong> is made in Forms or Files: <strong>Can view</strong> opens the form and its responses; <strong>Can edit</strong> also lets the recipient change the form.</p>

<p>Calendar and Timeline have <strong>Share</strong>. If you have more than one calendar, pick which one. The same link and people controls apply.</p>

<p>The link shows the item's name and owner. Signed out, it asks you to sign in. Signed in, it adds the item to your account and opens it. Opening the same link twice is safe.</p>

<h2>What recipients can do</h2>
<table>
  <tr><th>Access</th><th>What they can do</th></tr>
  <tr><td>Can view</td><td>Read the file, calendar or chat; view a form and its responses. Editing is refused.</td></tr>
  <tr><td>Can edit</td><td>Read and change it. The owner still controls the file. Removing it from their list leaves the owner's copy.</td></tr>
</table>
<p>A folder share covers everything inside it, including files added later. Recipients can remove a shared item from their list; the owner's copy stays.</p>

<p>Two people can edit the same file. If both save before seeing each other's work, the server's copy stays at the original name and your text is saved beside it with <code>(conflict)</code> in the name. Word and Text switch to that copy, so neither version is overwritten.</p>

<p>The owner opens <strong>Share</strong> and presses <strong>Remove</strong> beside a person. To make a link read only, switch it to <strong>Can view</strong>. Anyone with a link can open it, so share links the way you would share the file itself. A form fill link only opens the form, never the responses.</p>
`,
        },
        {
          slug: 'backups',
          title: 'Backups',
          icon: 'download',
          summary: 'Export and restore a JSON copy.',
          body: `
<p>Your work is already in your account, so a backup is extra safety, not the only copy.</p>

<p>Settings → <strong>Files and data</strong> → <strong>Export a backup</strong>. You get one JSON file named like <code>yoph-backup-YYYY-MM-DD.json</code> with every file, folder and preference. It is plain JSON, so you can read it or pull a document out by hand.</p>

<p>Settings → <strong>Restore a backup</strong>, then pick the file. It asks first. Matching names are replaced; files not in the backup stay. Preferences and theme are restored too.</p>

<p>A backup is readable by anyone who opens it. It is your documents, not a password vault.</p>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'Your account, the browser cache and the assistant.',
          body: `
<p>Your work is stored in your account on Yoph's server and cached in this browser so pages open quickly.</p>

<p><strong>In your account:</strong> files, folders, forms and responses, chats, planner, calendars, preferences and shares. <strong>In this browser:</strong> a session token, preferences, a local copy of your tree, and the assistant API key if you add one.</p>

<p>Your files, account settings and shares go to Yoph's server so they can sync and be shared. When you use Yoph AI, the message, any files it reads, any help article it looks up and, if Chat access allows it, the group chats it reads are sent to the model that answers: through Yoph's server for the built-in assistant, or directly to the provider you chose. Nothing else is sent.</p>

<p>Converter reads the file in this tab and writes the result in this tab. The file is not uploaded to Yoph while it is being converted. If you press <strong>Save to Yoph Suite</strong>, only the result is stored in your account.</p>

<p>A view share is read only; an edit share can read and change. A form fill link lets someone answer the form but never read other responses. A normal file share of a form can show its responses. See <a href="help.html#/sharing">Sharing</a>.</p>

<p>On a shared computer, sign out when you finish; the next person cannot open your account without your password. Clearing the browser removes the local copy, not the account. To remove everything, delete the account in <a href="settings.html#s-account">Settings → Account</a>.</p>
`,
        },
        {
          slug: 'troubleshooting',
          title: 'If something goes wrong',
          icon: 'help',
          summary: 'Common problems and fixes.',
          body: `
<h2>A file is missing</h2>
<p>Check you are signed in to the right account and wait a moment for the first sync. Search in Files; shared files can appear outside their usual folder. A link share appears only after you open its link. A share sent to your username appears on its own.</p>

<h2>Changes do not reach another device</h2>
<p>Refresh and watch the sync ring. If it stays still, sign out and back in. A file deleted by someone else, or a share removed by its owner, will not come back.</p>

<h2>A file appears twice</h2>
<p>A name ending in <code>(conflict)</code> means two people saved before seeing each other's work. Keep what you need and delete the other.</p>

<h2>Saving fails, or the account is full</h2>
<p>An account holds about 1 MB. Delete drawings or large uploads; the uploader refuses files over 400 KB. Converter also refuses a result that would take you over the limit.</p>

<h2>A page looks out of date</h2>
<p>Hard refresh with <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> on a Mac). Assets are versioned, so this only matters after an update.</p>

<h2>No desktop notifications</h2>
<p>Turn them on in Settings → Chats. The browser may block them until you allow the site. They appear only while Yoph Suite is in the background, and muted groups stay quiet. The first time you open Chats, it asks once; choose <strong>Not now</strong> and the switch in Settings is still there.</p>

<h2>A form link will not open</h2>
<p>A fill link is made in Forms with <strong>Share</strong>; only the owner can make one. If the form is closed, ask the owner to turn <strong>Accepting responses</strong> back on. A normal file share of a form opens the form and its responses. That is a different link.</p>

<h2>The assistant does not answer</h2>
<p>Check <strong>File access</strong> in Settings. <strong>Off</strong> turns the assistant off. The built-in assistant has a daily limit; try again tomorrow or use your own provider. If you added your own key, check the status chip and the model name. For questions about group chats outside the Chats app, check <strong>Chat access</strong>. It needs a connection; it is the only part that cannot work from the local copy.</p>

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
