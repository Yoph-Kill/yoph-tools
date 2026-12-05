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
          summary: 'What the suite is, how accounts work, and the first five minutes.',
          body: `
<p>Yoph Suite is a workspace in the browser: documents, a plain text editor, a planner, a calendar, a timeline, a drawing board and an assistant. Everything you make is kept in your account, so it follows you to every device you sign in on.</p>

<h2>Sign in first</h2>
<p>Every app needs an account; Help and shared links open without one. <a href="signup.html">Create an account</a> with a username and password, or <a href="signin.html">sign in</a>. If you open an app while signed out, you go to the sign-in page and come back afterwards.</p>

<h2>The rail</h2>
<p>The rail is the list of tools on the left. From top to bottom: Home, Word, Planner, Calendar, Timeline, Paint, Yoph AI, then Files, Help and Settings at the foot. On a phone the rail keeps Home, Word, Planner, Calendar, Paint and Yoph AI; the other tools are cards on Home.</p>
<p><strong>Text</strong> is a Home-only app, so it has no rail icon. Open it from the Text card, or choose Text in the <strong>Open with</strong> sheet. Home also shows the files you touched most recently.</p>

<h2>Your work saves itself</h2>
<p>With autosave on, documents save shortly after you stop typing; either way, leaving the editor saves them. Tasks and events save when you change them. Paint has a Save button and asks before you leave with unsaved work.</p>

<h2>Worth knowing</h2>
<ul>
  <li><strong>Your files sync.</strong> Sign in on another device and the same files are there.</li>
  <li><strong>One tree.</strong> Word, Text, Paint, Files and Yoph AI all use the same files. A document in Word is a file in Files.</li>
  <li><strong>You can share.</strong> Send a file or calendar by link or to a username. See <a href="help.html#/sharing">Sharing</a>.</li>
  <li><strong>The assistant can change files.</strong> Set what it may do in <a href="help.html#/settings">Settings</a>.</li>
  <li><strong>Shortcuts.</strong> Press <kbd>?</kbd> for the list, or <kbd>g</kbd> then a letter to jump.</li>
</ul>

<h2>A first five minutes</h2>
<ol>
  <li>Write a paragraph in <strong>Word</strong>.</li>
  <li>Keep a snippet in <strong>Text</strong>.</li>
  <li>Add three tasks in <strong>Planner</strong>.</li>
  <li>Put one on a date in <strong>Calendar</strong>.</li>
  <li>Draw something in <strong>Paint</strong>.</li>
  <li>Ask <strong>Yoph AI</strong> to summarise the document.</li>
</ol>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Signing in, your icon, syncing, and deleting an account.',
          body: `
<p>Your account holds your files, chats, calendars, planner and preferences. Sign in once and they are on every device.</p>

<h2>Create and sign in</h2>
<p>Usernames are 3 to 24 characters: lowercase letters, numbers, dots, dashes or underscores, and start with a letter or number. Passwords need at least 8 characters. A display name is optional and defaults to the username.</p>
<p>You stay signed in on a device until you sign out. <a href="settings.html#s-account">Settings → Account</a> has the sign-out button.</p>

<h2>Your icon</h2>
<p>Every account has a round icon: a colour and an emoji or letter. It appears beside your name in shares and chats. Change it in Settings → Account.</p>

<h2>Name, username and password</h2>
<p>Settings → Account changes your display name. Username, password and account deletion sit behind <strong>Manage</strong>, because each needs your current password. Changing the password signs out your other devices.</p>

<h2>Syncing</h2>
<p>Files and settings are stored in your account on the server. The browser keeps a copy so pages open quickly; the ring around your account icon shows when a save is on its way. See <a href="help.html#/privacy">Where your work lives</a>.</p>

<h2>Deleting the account</h2>
<p>Settings → Account → <strong>Manage</strong> → <strong>Delete…</strong>. It removes your files, shares and settings and cannot be undone. Enter your password to confirm.</p>

<div class="help-callout">Signing out or clearing the browser does not delete your account. Sign in again and your work returns.</div>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Every key that does something.',
          body: `
<p>Shortcuts work unless you are typing in a field. Press <kbd>?</kbd> outside a text box to come back to this page.</p>

<h2>Everywhere</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>g</kbd> then <kbd>h</kbd></td><td>Home</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>w</kbd></td><td>Word</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>p</kbd></td><td>Planner</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>c</kbd></td><td>Calendar</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>t</kbd></td><td>Timeline</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>d</kbd></td><td>Paint</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>a</kbd></td><td>Yoph AI</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>f</kbd></td><td>Files</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>s</kbd></td><td>Settings</td></tr>
  <tr><td><kbd>?</kbd></td><td>This page</td></tr>
  <tr><td><kbd>Esc</kbd></td><td>Close a dialog or sheet</td></tr>
</table>
<p>The letter after <kbd>g</kbd> has to come within about a second.</p>

<h2>Word</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save now</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>B</kbd></td><td>Bold</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>I</kbd></td><td>Italic</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>U</kbd></td><td>Underline</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>P</kbd></td><td>Print, or save as PDF</td></tr>
  <tr><td><kbd>Enter</kbd></td><td>Finish renaming the document</td></tr>
</table>
<p>In Text, <kbd>Ctrl</kbd> + <kbd>S</kbd> saves now and <kbd>Tab</kbd> inserts a tab instead of moving focus.</p>

<h2>Paint</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>B</kbd> <kbd>E</kbd> <kbd>L</kbd> <kbd>R</kbd> <kbd>O</kbd> <kbd>F</kbd> <kbd>T</kbd> <kbd>I</kbd></td><td>Brush, eraser, line, rectangle, ellipse, fill, text, colour picker</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>Z</kbd></td><td>Undo</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>Z</kbd></td><td>Redo</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save the drawing</td></tr>
</table>

<h2>Timeline</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>+</kbd> / <kbd>-</kbd></td><td>Zoom in or out</td></tr>
  <tr><td><kbd>0</kbd></td><td>Fit the whole line</td></tr>
  <tr><td><kbd>Ctrl</kbd> + wheel</td><td>Zoom around the pointer</td></tr>
</table>

<h2>Assistant</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Enter</kbd></td><td>Send the message</td></tr>
  <tr><td><kbd>Shift</kbd> + <kbd>Enter</kbd></td><td>Start a new line instead</td></tr>
</table>

<div class="help-callout">On a Mac, use <kbd>Cmd</kbd> wherever this page says <kbd>Ctrl</kbd>.</div>
`,
        },
        {
          slug: 'settings',
          title: 'Settings',
          icon: 'settings',
          summary: 'What each setting does.',
          body: `
<p>Settings is a page at the foot of the rail. Changes preview at once and are saved when you press <strong>Save changes</strong>; the button says how many are waiting. The search box filters the page.</p>

<h2>Account</h2>
<p>Display name, icon, username, password and sign out. See <a href="help.html#/accounts">Your account</a>.</p>

<h2>Appearance</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Theme</td><td>Light, Dark, or System to follow your device. The page reads it before drawing, so there is no flash of the wrong colour.</td></tr>
  <tr><td>Clock</td><td>12-hour (9:05 AM) or 24-hour (09:05) times.</td></tr>
  <tr><td>Text size</td><td>Normal, Large or Larger. Scales the whole interface.</td></tr>
  <tr><td>Density</td><td>Comfortable or Compact. Compact tightens spacing.</td></tr>
  <tr><td>Reduce motion</td><td>Stops transitions and animations.</td></tr>
</table>

<h2>Writing</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Document font</td><td>Serif for a page that reads like paper, Sans to match the rest of the suite.</td></tr>
  <tr><td>Autosave</td><td>Saves shortly after you stop typing. Off saves on <kbd>Ctrl</kbd> + <kbd>S</kbd> and when you leave.</td></tr>
  <tr><td>Spellcheck</td><td>Lets the browser underline words it does not know.</td></tr>
  <tr><td>Ask before deleting</td><td>Off deletes immediately. On is safer.</td></tr>
</table>

<h2>Assistant</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>File access</td><td><strong>Off</strong> turns the assistant off. <strong>Read</strong> lets it list and read files, planner and calendar. <strong>Read and write</strong> also lets it create, change and delete.</td></tr>
  <tr><td>Provider</td><td>Yoph AI is built in and needs no key. Choose another provider to use your own account.</td></tr>
  <tr><td>API key</td><td>For your own provider. It stays in this browser and is never written into a file.</td></tr>
  <tr><td>Endpoint</td><td>Only for a custom provider.</td></tr>
  <tr><td>Model</td><td>Fixed for the built-in assistant. Editable for your own provider.</td></tr>
  <tr><td>Status</td><td>Shows whether the built-in assistant or your key is in use.</td></tr>
</table>

<h2>Planner and Calendar</h2>
<p><strong>Hide completed tasks</strong> keeps ticked tasks out of the planner. <strong>Week starts on</strong> moves the first calendar column between Monday and Sunday.</p>

<h2>Files and data</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Storage used</td><td>How much of your account's 1 MB is taken.</td></tr>
  <tr><td>Export</td><td>Downloads one JSON file with your files, folders, preferences and theme.</td></tr>
  <tr><td>Restore</td><td>Writes the files in a backup back into your account. Files with the same path are replaced; other files stay.</td></tr>
  <tr><td>Delete all data</td><td>Signs this browser out and clears its local copy and preferences. Files in your account are not deleted.</td></tr>
</table>

<h2>About</h2>
<p>Shows the version, a link to this help library, and <strong>Reset preferences</strong>, which puts every preference back to its default without touching a file. The assistant API key stays.</p>

<div class="help-callout">Preferences follow your account. The assistant API key stays in this browser.</div>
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
<p>Word opens your document list. Pick a document to edit it, or <strong>New</strong> to start one.</p>

<h2>The list</h2>
<p>Each row shows the title, the first line, and when it changed. Search filters by title and preview. The pencil renames, the arrow downloads, the bin deletes. A document shared with you as view only has no rename or delete buttons.</p>

<h2>File types</h2>
<table>
  <tr><th>Ending</th><th>What it is</th></tr>
  <tr><td><code>.yophdoc</code></td><td>A formatted document, stored as HTML.</td></tr>
  <tr><td><code>.md</code></td><td>Markdown. Opens in the same editor and is saved back as Markdown.</td></tr>
  <tr><td><code>.txt</code></td><td>Plain text. Opens in <a href="help.html#/text">Text</a>, not Word.</td></tr>
</table>

<h2>Where documents live</h2>
<p>Your documents are in <code>/documents</code>. Shared documents stay at the path they have in the owner's tree and are marked with the owner's name. Files shows the whole tree.</p>

<div class="help-callout">An empty list means you have not written anything yet, not that something broke.</div>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'The toolbar, the status bar, autosave and print.',
          body: `
<p>The editor is a title, a toolbar, the paper and a status bar. What you type goes into the paper; the toolbar changes what is selected.</p>

<h2>The toolbar</h2>
<ul>
  <li><strong>Bold, italic, underline, strikethrough</strong> work on the selection, or on what you type next.</li>
  <li><strong>H1, H2, H3, Text</strong> set the block style of the current line.</li>
  <li><strong>Bulleted list, numbered list, quote</strong> wrap the current line.</li>
  <li><strong>Link</strong> asks for an address. <strong>Table</strong> inserts a 3 × 3 table.</li>
  <li><strong>Undo and redo</strong> step through changes. <strong>Print</strong> opens the browser print dialog.</li>
</ul>

<h2>The status bar</h2>
<p>Under the paper: word count, character count, the file path, and whether it is saved. <em>Unsaved changes</em> means the editor is holding text that has not been written yet. With autosave on, that lasts about a second.</p>

<h2>Saving and printing</h2>
<p>There is no Save button. With autosave on, the editor writes shortly after you stop typing; <kbd>Ctrl</kbd> + <kbd>S</kbd> saves now, and leaving the page saves too. <kbd>Ctrl</kbd> + <kbd>P</kbd> or the print button opens the browser dialog; choose <em>Save as PDF</em> there for a PDF.</p>

<h2>Read-only shares</h2>
<p>A document shared with you as view only locks the paper and disables the toolbar. The status bar says <em>Read only</em>.</p>

<div class="help-callout">A document is a file. If you delete it in Files, it is gone from Word too.</div>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'A plain text editor for .txt and raw source files.',
          body: `
<p>Text is a plain text editor. It has no formatting toolbar: what you type is what is saved. It opens <code>.txt</code> files, and it can open the raw source of Markdown, HTML, JSON, chat and other text files when you choose it in Files.</p>

<h2>Opening it</h2>
<p>Text is on Home, not in the rail. Open the Text card for a new file, open a <code>.txt</code> file from Home or Files, or choose <strong>Text</strong> in the <strong>Open with</strong> sheet.</p>

<h2>Saving</h2>
<p>With autosave on, Text writes shortly after you stop typing. <kbd>Ctrl</kbd> + <kbd>S</kbd> or the Save button saves now, and leaving the page saves too. The status bar shows lines, characters, the file path and whether it is saved.</p>

<h2>Good to know</h2>
<ul>
  <li>Text does not format Markdown. Use Word for headings, lists and links.</li>
  <li>Opening a <code>.yophdoc</code> or <code>.yophchat</code> in Text shows its raw contents. Only do that when you mean to edit the source.</li>
  <li>A view-only share is locked, just like in Word.</li>
</ul>

<div class="help-callout">New text files live in <code>/documents</code> and appear in Files like every other file.</div>
`,
        },
        {
          slug: 'planner',
          title: 'Planner',
          icon: 'planner',
          summary: 'Lists of tasks, priorities and due dates.',
          body: `
<p>The planner is a board of lists. A new planner has one list, <strong>Tasks</strong>; add one per project, person or week.</p>

<h2>Adding a task</h2>
<p>Type in the field at the foot of a list and press <kbd>Enter</kbd>. The task appears with a checkbox, a priority dot and a menu.</p>

<h2>Ticking work off</h2>
<p>The checkbox marks a task done and fades it. The task stays in its list, so you can see what you finished. Turn on <strong>Hide completed tasks</strong> in Settings to hide ticked tasks. The chip at the top counts open tasks and late ones.</p>

<h2>Priority and dates</h2>
<p>The dot cycles normal, high and low. The colour is the only difference. A task with a due date shows a chip: <em>Today</em>, <em>Tomorrow</em> or a short date, in the accent colour when it is late. Click the chip to change the date.</p>

<h2>The task menu</h2>
<p><strong>⋯</strong> opens it: <strong>Rename</strong>, <strong>Due</strong>, <strong>Mark as done</strong>, <strong>Move to</strong> another list, and <strong>Delete</strong>. Double-click a task to rename it.</p>
<ul>
  <li><strong>On a computer:</strong> drag a card into another list.</li>
  <li><strong>On a phone or tablet:</strong> use <strong>Move to</strong> in the menu.</li>
</ul>

<h2>Lists</h2>
<p><strong>New list</strong> adds a column. Click a list name to rename it. The list menu adds a task, clears completed ones, or deletes the list and its tasks after asking. One list always remains.</p>

<div class="help-callout">A task with a due date appears in the calendar until you tick it off.</div>
`,
        },
        {
          slug: 'calendar',
          title: 'Calendar',
          icon: 'calendar',
          summary: 'Months, calendars, events and .ics import.',
          body: `
<p>The calendar shows one month. The arrows move back and forward, <strong>Today</strong> returns to this month, and the chip counts the events you can see.</p>

<h2>Calendars and colours</h2>
<p>Every event belongs to a calendar with a name and a colour. The panel on the left lists them with counts. <strong>+</strong> adds one, the menu renames, recolours or deletes it, and the eye hides it without deleting anything. A calendar shared with you as view only is marked <em>Read only</em>.</p>

<h2>Adding an event</h2>
<p>Click or tap a day. On a wide screen the day opens in the right panel; on a phone it opens as a sheet. Type a title, choose a calendar, press <strong>Add</strong>.</p>

<h2>Editing and moving</h2>
<p>Click an event to change its title, date, calendar or notes, or to delete it. On a computer you can also drag an event onto another day. On a phone, change the date in the event sheet.</p>

<h2>Tasks with dates</h2>
<p>A planner task with a due date appears on its day with a tick. Ticking it off here also completes it in the planner.</p>

<h2>Importing</h2>
<p><strong>Import .ics</strong> takes a calendar exported from Google Calendar, Apple Calendar or Outlook. It becomes a calendar named after the file, with its own colour. Importing the same file again tops up that calendar and skips events it already has.</p>

<h2>Week start</h2>
<p>Settings → Calendar moves the first column between Monday and Sunday.</p>

<div class="help-callout">Events have dates, not times. Put a time in the title if you need one.</div>
`,
        },
        {
          slug: 'timeline',
          title: 'Timeline',
          icon: 'timeline',
          summary: 'Every dated event on one zoomable line.',
          body: `
<p>The timeline puts every visible event on one line, oldest to newest. Events a week apart sit close together; events a year apart sit far apart.</p>

<h2>Reading it</h2>
<p>Points alternate above and below the line so the labels do not collide. Year marks appear when the range is wide enough. The legend lists the calendars; click one to hide or show its points. The timeline remembers its own switches, separate from the calendar.</p>

<h2>Zooming</h2>
<p><kbd>+</kbd> and <kbd>-</kbd> zoom, <kbd>0</kbd> fits the whole line, and <kbd>Ctrl</kbd> + wheel zooms around the pointer.</p>

<h2>Adding and moving</h2>
<p>Pick a date, type what happened, choose a calendar and press <strong>Add</strong>. A point is an event, so it appears in the calendar too. Drag a point sideways to move it to another day.</p>

<h2>Deleting</h2>
<p>Click a point to delete it. The dialog names the event and asks first.</p>

<h2>Shared calendars</h2>
<p>A calendar shared with you as view only is marked in the legend. Its points cannot be dragged, and the add form is hidden if every calendar is read only.</p>

<div class="help-callout">An empty timeline says so. Add two points a month apart to see how the spacing works.</div>
`,
        },
        {
          slug: 'paint',
          title: 'Paint',
          icon: 'paint',
          summary: 'Tools, layers, canvas size and saving.',
          body: `
<p>Paint opens your drawings as thumbnails. <strong>New</strong> starts a blank canvas.</p>

<h2>Tools</h2>
<table>
  <tr><th>Tool</th><th>What it does</th></tr>
  <tr><td>Brush</td><td>Freehand. Size and colour apply.</td></tr>
  <tr><td>Eraser</td><td>Removes what is under the pointer.</td></tr>
  <tr><td>Line</td><td>Press, drag to the end point, release.</td></tr>
  <tr><td>Rectangle</td><td>Drag from corner to corner.</td></tr>
  <tr><td>Ellipse</td><td>Drag out a circle or oval.</td></tr>
  <tr><td>Text</td><td>Click where the words should start, then enter them in the dialog.</td></tr>
  <tr><td>Fill</td><td>Floods the area under the pointer, stopping at the first edge.</td></tr>
  <tr><td>Picker</td><td>Copies the colour under the pointer.</td></tr>
</table>
<p>Each tool has a letter shortcut; see <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square button switches shapes between outline and filled. Eight swatches and a colour field set the colour; the slider sets the size.</p>

<h2>Layers</h2>
<p><strong>+</strong> adds a layer. Click a layer to draw on it, double-click its name to rename it, use the eye to hide it, and the bin to delete it. <strong>Clear</strong> removes the strokes on the active layer only. Undo and redo cover layer changes too.</p>

<h2>Canvas size</h2>
<p>The size button offers 1200 × 800, 1600 × 1000, 1080 × 1080, 800 × 600, or a custom size from 100 to 4000 pixels. Strokes scale with the canvas.</p>

<h2>Saving and exporting</h2>
<p>A drawing is stored as strokes in a <code>.yophpaint</code> file, so it stays sharp and small. <strong>Save</strong> or <kbd>Ctrl</kbd> + <kbd>S</kbd> writes it; leaving with unsaved changes asks first. To get a PNG, open the drawing in Files and use the image button.</p>

<div class="help-callout">Drawings use more space than text. A few large ones can fill the account's 1 MB; check Settings → Files and data.</div>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant that can read and change your files, planner and calendar.',
          body: `
<p>Yoph AI answers in plain language and can use your files, planner and calendar. The built-in assistant needs no key.</p>

<h2>What it can do</h2>
<ul>
  <li>Write a first draft, summarise or rewrite a document.</li>
  <li>Find files and quote what they say.</li>
  <li>Add, move and complete planner tasks.</li>
  <li>Add, move and delete calendar events, including rescheduling a week of them.</li>
</ul>

<h2>File access</h2>
<table>
  <tr><th>Level</th><th>Behaviour</th></tr>
  <tr><td>Off</td><td>The assistant is turned off and will not answer.</td></tr>
  <tr><td>Read</td><td>It can list and read files, planner lists and calendar events.</td></tr>
  <tr><td>Read and write</td><td>It can also create, change and delete them. It cannot rename or delete the system folders.</td></tr>
</table>

<h2>Chats</h2>
<p>Every conversation is kept in the sidebar, titled from your first message. Click one to continue it. The bin deletes the chat; files it made stay. A chat shared with you opens read only or editable, according to the share.</p>

<h2>Providers and keys</h2>
<p>The built-in Yoph AI runs on Yoph's server key, so there is nothing to paste. It has a daily limit; if you reach it, try again tomorrow or choose another provider. With your own provider, add its key in Settings: the key stays in this browser, and the provider, model and endpoint apply to it.</p>

<h2>When it is wrong</h2>
<p>It is a language model: it can be confidently wrong, and it can write a file you did not want. Read what it produced. If a change is wrong, delete the file or ask it to undo the change; there is no automatic rollback.</p>

<div class="help-callout">Start with <strong>Read</strong> while you get a feel for it, then allow writing when you trust the results.</div>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'The file tree, previews, sharing and storage.',
          body: `
<p>Files is one tree for everything the suite keeps: documents, drawings, chats and any folders you make. The app data folder <code>/data</code> is hidden here.</p>

<h2>Folders</h2>
<table>
  <tr><th>Folder</th><th>What is in it</th></tr>
  <tr><td><code>/documents</code></td><td>Documents, Markdown and text files.</td></tr>
  <tr><td><code>/drawings</code></td><td>Paint files.</td></tr>
  <tr><td><code>/chats</code></td><td>Assistant conversations.</td></tr>
  <tr><td><code>/data</code></td><td>Planner and calendar data. Hidden in Files.</td></tr>
</table>
<p>Files shared with you keep their path in the owner's tree, so they can appear outside these folders. If a name clashes, yours keeps the plain name and the shared one is shown as <code>name (Owner)</code>.</p>

<h2>Working with a file</h2>
<p>Click a row to preview it. The buttons above the preview open it, share it, rename it when you own it, download it, or delete it. Drawings also have an <strong>Export PNG</strong> button.</p>
<p><strong>Open</strong> shows every app that can open the file, so you can choose the one you want. A document offers Word and Text, for example; a drawing offers Paint. For a file with a default app, double-click skips the sheet and opens it.</p>

<h2>Adding and moving</h2>
<p><strong>New folder</strong> makes a folder. <strong>Upload</strong> adds files from your device as text; files over 400 KB are refused. Drag a row onto a folder to move it, or drag files in from your desktop. System folders keep their names.</p>

<h2>Storage</h2>
<p>An account holds about 1 MB in total, and one file can be up to 1 MB. Settings → Files and data shows what you use. Drawings use more space than text.</p>

<div class="help-callout">Deleting a document here removes it from Word too. There is no bin.</div>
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
          summary: 'Links, people, and what recipients can do.',
          body: `
<p>You can share a file or a whole calendar. The other person gets it in their own Files list and opens it in the matching tool.</p>

<h2>Sharing a file</h2>
<p>Select the file in Files and press <strong>Share</strong>. The sheet makes a link straight away. Choose <strong>Can view</strong> or <strong>Can edit</strong> and press <strong>Copy</strong>. To share with one person, type their username, choose a mode and press <strong>Add</strong>.</p>

<h2>Sharing a calendar</h2>
<p>Calendar and Timeline have a <strong>Share</strong> button. If you have more than one calendar, pick which one. The same link and people controls apply.</p>

<h2>Opening a shared link</h2>
<p>The link opens a page with the file's name and owner. Signed out, it offers sign in first. Signed in, <strong>Add to my files and open</strong> puts it in your tree and opens it in its tool. Opening the same link twice is safe.</p>

<h2>What recipients can do</h2>
<table>
  <tr><th>Access</th><th>What they can do</th></tr>
  <tr><td>Can view</td><td>Read the file, calendar or chat. Editing is refused.</td></tr>
  <tr><td>Can edit</td><td>Read and change it. They can also rename or move it; removing it from their list leaves the owner's copy in place.</td></tr>
</table>
<p>A share on a folder covers everything inside it, including files added later. Recipients can remove a shared item from their own list; the owner's copy stays.</p>

<h2>Working together</h2>
<p>Two people can edit the same file. If both save before seeing each other's work, the server's copy stays at the original path and your text is saved beside it with <code>(conflict)</code> in the name. Word and Text switch to that copy and show a toast, so neither version is overwritten.</p>
<p>Chats show the sender's icon beside each message, so a shared conversation makes clear who said what.</p>

<h2>Removing access</h2>
<p>The owner opens <strong>Share</strong> and presses <strong>Remove</strong> beside a person. To make a link read only, switch it to <strong>Can view</strong>.</p>

<div class="help-callout">Anyone with a link can open it. Share links the way you would share the file itself.</div>
`,
        },
        {
          slug: 'backups',
          title: 'Backups',
          icon: 'download',
          summary: 'Export and restore a JSON copy.',
          body: `
<p>Your work is already in your account, so a backup is extra safety, not the only copy. Settings has both halves: export and restore.</p>

<h2>Exporting</h2>
<p>Settings → <strong>Files and data</strong> → <strong>Export</strong>. You get one file named like <code>yoph-backup-2026-12-04.json</code> containing:</p>
<ul>
  <li>every file in your tree, with its path and contents;</li>
  <li>your folders;</li>
  <li>your preferences and theme.</li>
</ul>
<p>It is plain JSON. Open it in any text editor to read it or pull a document out by hand.</p>

<h2>Restoring</h2>
<p>Settings → <strong>Restore</strong>, then pick the file. It asks before writing anything. The backup's files are written back into your account: a file with the same path is replaced, and files that are not in the backup stay.</p>

<h2>When to export</h2>
<p>Before a big cleanup, before restoring an older backup, or whenever a session mattered. The file is small and export takes a second.</p>

<div class="help-callout">A backup is readable by anyone who opens it. It is your documents, not a password vault.</div>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'Your account, the browser cache, and the assistant.',
          body: `
<p>Your work is stored in your account on Yoph's server, and cached in this browser so pages open quickly.</p>

<h2>What is stored</h2>
<ul>
  <li><strong>In your account:</strong> files, folders, chats, planner, calendars, preferences and shares.</li>
  <li><strong>In this browser:</strong> a session token, preferences, a local copy of your tree, and the assistant API key if you add one.</li>
</ul>

<h2>What leaves the browser</h2>
<p>Your files, account settings and shares go to Yoph's server so they can sync and be shared. When you use Yoph AI, the message and any files it reads are sent to the model that answers: through Yoph's server for the built-in assistant, or directly to the provider you chose. Nothing else is sent.</p>

<h2>Sharing</h2>
<p>People with a view share can read. People with an edit share can read and change. A link works for anyone who has it. See <a href="help.html#/sharing">Sharing</a>.</p>

<h2>On a shared computer</h2>
<p>Sign out when you finish; the next person cannot open your account without your password. Clearing the browser removes the local copy, not the account.</p>

<h2>Limits</h2>
<p>An account holds about 1 MB. Text goes a long way; drawings use more.</p>

<div class="help-callout">To remove everything, delete the account in <a href="settings.html#s-account">Settings → Account</a>.</div>
`,
        },
        {
          slug: 'troubleshooting',
          title: 'If something goes wrong',
          icon: 'help',
          summary: 'Common problems and fixes.',
          body: `
<h2>A file is missing</h2>
<ul>
  <li>Check you are signed in to the right account.</li>
  <li>Wait a moment. The first sync after opening a page can take a few seconds; the page repaints when it lands.</li>
  <li>Search in Files. Your documents are in <code>/documents</code> and drawings in <code>/drawings</code>; shared files can be elsewhere.</li>
  <li>A link share appears only after you open its link and add it. A share sent to your username appears on its own.</li>
</ul>

<h2>Changes do not reach another device</h2>
<p>Refresh the page and watch the sync ring. If it stays still, sign out and back in. A file deleted by someone else, or a share removed by its owner, will not come back.</p>

<h2>A file appears twice</h2>
<p>A name ending in <code>(conflict)</code> is deliberate. It means two people saved the same file before seeing each other's work. The original keeps the server's copy and the conflict copy keeps yours. Open both, keep what you need, and delete the other.</p>

<h2>Saving fails, or the account is full</h2>
<p>An account holds about 1 MB. Open Settings → Files and data to see what you use, then delete drawings or large uploads. The uploader also refuses files over 400 KB.</p>

<h2>A page looks out of date</h2>
<p>Hard refresh with <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> on a Mac). Assets are versioned, so this only matters right after an update.</p>

<h2>The assistant does not answer</h2>
<ul>
  <li>Check <strong>File access</strong> in Settings. <strong>Off</strong> turns the assistant off.</li>
  <li>The built-in assistant has a daily limit. Try again tomorrow or use your own provider.</li>
  <li>If you added your own key, check the status chip and the model name.</li>
  <li>It needs a connection; it is the only part that cannot work from the local copy.</li>
</ul>

<h2>A shared file is read only</h2>
<p>Ask the owner for an edit share. A view share is locked in the tool, not just in the buttons.</p>

<h2>Something is too small to read</h2>
<p>Settings → Appearance → <strong>Text size</strong>, <strong>Large</strong> or <strong>Larger</strong>. Browser zoom still works for a document.</p>

<h2>I want a clean slate</h2>
<p>Settings → Files and data → <strong>Delete all data</strong> signs this browser out and resets its copy and preferences. To remove the files themselves, delete the account. <strong>Reset preferences</strong> in About keeps your files.</p>

<h2>Still stuck</h2>
<p>Files previews text, JSON, documents, drawings and chats. Note what you did and what you expected; that is the fastest way to get help.</p>
`,
        },
      ],
    },
  ],
};
