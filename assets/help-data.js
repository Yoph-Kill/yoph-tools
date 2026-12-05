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
          summary: 'What the suite is and how to start.',
          body: `
<p>Yoph Suite is a browser workspace: documents, plain text, tasks, a calendar, group chats, a timeline, drawings and an assistant. Your work is stored in your account and follows you to every device.</p>

<h2>Sign in</h2>
<p>Every app needs an account; Help and shared links open without one. <a href="signup.html">Create an account</a> or <a href="signin.html">sign in</a>. Opening an app while signed out takes you to sign in and brings you back.</p>

<h2>Finding your way</h2>
<p>The rail lists Home, Word, Planner, Calendar, Chats, Paint, Yoph AI, then Files, Help and Settings. On a phone it keeps Home, Word, Planner, Calendar, Chats, Paint and Yoph AI; Home has the rest.</p>
<p><strong>Text</strong> is Home-only and has no rail icon. Its card opens the list of text files; choose one or <strong>New</strong>.</p>

<h2>Saving</h2>
<p>Word and Text have separate autosave settings. With autosave on, they save shortly after you stop typing and when you leave. With it off, use the Save button or <kbd>Ctrl</kbd> + <kbd>S</kbd>; leaving warns first. Planner and Calendar save as you change them. Paint has its own Save button.</p>

<h2>Good to know</h2>
<ul>
  <li><strong>One tree.</strong> Word, Text, Paint, Files and Yoph AI share the same files.</li>
  <li><strong>Sync.</strong> Sign in elsewhere and the same files and settings are there.</li>
  <li><strong>Share.</strong> Send a file or calendar by link or username. See <a href="help.html#/sharing">Sharing</a>.</li>
  <li><strong>Assistant.</strong> Yoph AI can read or change files. Set what it may do in <a href="help.html#/settings">Settings</a>.</li>
  <li><strong>Shortcuts.</strong> Press <kbd>?</kbd>, or <kbd>g</kbd> then a letter.</li>
</ul>

<h2>First five minutes</h2>
<ol>
  <li>Write a paragraph in <strong>Word</strong>.</li>
  <li>Save a snippet in <strong>Text</strong>.</li>
  <li>Add tasks in <strong>Planner</strong> and date one in <strong>Calendar</strong>.</li>
  <li>Draw something in <strong>Paint</strong>.</li>
  <li>Ask <strong>Yoph AI</strong> to summarise the document.</li>
</ol>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, sync and account changes.',
          body: `
<p>Your account holds your files, chats, planner, calendars and preferences.</p>

<h2>Create and sign in</h2>
<p>Usernames are 3 to 24 characters: lowercase letters, numbers, dots, dashes or underscores, starting with a letter or number. Passwords need at least 8 characters. A display name is optional and defaults to the username.</p>
<p>You stay signed in until you sign out in <a href="settings.html#s-account">Settings → Account</a>.</p>

<h2>Your icon</h2>
<p>Every account has a round icon: a colour and an emoji or letter. It appears beside your name in shares and chats. Change it in Settings → Account.</p>

<h2>Name, username and password</h2>
<p>Settings → Account changes your display name. <strong>Manage</strong> handles your username, password and account deletion; each asks for your current password. Changing the password signs out your other devices.</p>

<h2>Sync</h2>
<p>Files and preferences live in your account. The browser keeps a copy so pages open quickly; the ring around your account icon shows a save in progress. See <a href="help.html#/privacy">Where your work lives</a>.</p>

<h2>Delete the account</h2>
<p>Settings → Account → <strong>Manage</strong> → <strong>Delete…</strong>. It removes your files, shares and settings permanently.</p>

<div class="help-callout">Signing out or clearing the browser does not delete your account.</div>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Global keys and per-app shortcuts.',
          body: `
<p>Shortcuts work outside text fields. Press <kbd>?</kbd> to return here.</p>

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
<p>The letter after <kbd>g</kbd> must follow within about a second. Text has no <kbd>g</kbd> shortcut.</p>

<h2>Word</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save now</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd></td><td>Bold, italic, underline</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>P</kbd></td><td>Print, or save as PDF</td></tr>
  <tr><td><kbd>Enter</kbd></td><td>Finish renaming the document</td></tr>
</table>

<h2>Text</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save now</td></tr>
  <tr><td><kbd>Tab</kbd></td><td>Insert a tab instead of moving focus</td></tr>
</table>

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
<p>Settings is a page at the foot of the rail. Changes preview at once and are saved when you press <strong>Save changes</strong>; the button shows how many are waiting. The search box filters the page.</p>

<h2>Account</h2>
<p>Display name, icon, username, password and sign out. See <a href="help.html#/accounts">Your account</a>.</p>

<h2>Appearance</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Theme</td><td>Light, Dark, or System to follow your device.</td></tr>
  <tr><td>Clock</td><td>12-hour (9:05 AM) or 24-hour (09:05) times.</td></tr>
  <tr><td>Text size</td><td>Normal, Large or Larger. Scales the interface.</td></tr>
  <tr><td>Density</td><td>Comfortable or Compact. Compact tightens spacing.</td></tr>
  <tr><td>Reduce motion</td><td>Stops transitions and animations.</td></tr>
</table>

<h2>Writing</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Document font</td><td>Serif for a paper-like page, Sans to match the suite.</td></tr>
  <tr><td>Word autosave</td><td>Saves documents shortly after you stop typing. Off adds a Save button.</td></tr>
  <tr><td>Text autosave</td><td>Saves text files shortly after you stop typing. Off adds a Save button.</td></tr>
  <tr><td>Code colours</td><td>Colours keywords, strings and comments in Text.</td></tr>
  <tr><td>Spellcheck</td><td>Lets the browser underline unknown words in Word and Text. Text turns it off while code colours are on.</td></tr>
  <tr><td>Ask before deleting</td><td>On asks first; off deletes immediately.</td></tr>
</table>

<h2>Assistant</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>File access</td><td><strong>Off</strong> turns the assistant off. <strong>Read</strong> lets it list and read files, planner and calendar. <strong>Read and write</strong> also lets it create, change and delete.</td></tr>
  <tr><td>Provider</td><td>Yoph AI is built in and needs no key. Choose another provider to use your own account.</td></tr>
  <tr><td>API key</td><td>For your own provider. It stays in this browser and is never written into a file.</td></tr>
  <tr><td>Endpoint</td><td>Only for a custom provider.</td></tr>
  <tr><td>Model</td><td>Fixed for the built-in assistant; editable for your own provider.</td></tr>
  <tr><td>Status</td><td>Shows whether the built-in assistant or your key is in use.</td></tr>
</table>

<h2>Planner and Calendar</h2>
<p><strong>Hide completed tasks</strong> keeps ticked tasks out of the planner. <strong>Week starts on</strong> moves the first calendar column between Monday and Sunday.</p>

<h2>Files and data</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Storage used</td><td>How much of your account's 1 MB is taken.</td></tr>
  <tr><td>Export</td><td>Downloads one JSON file with your files, folders, preferences and theme.</td></tr>
  <tr><td>Restore</td><td>Writes the backup's files back. A matching path is replaced; files not in the backup stay.</td></tr>
  <tr><td>Delete all data</td><td>Signs this browser out and clears its local copy and preferences. Files in your account stay.</td></tr>
</table>

<h2>About</h2>
<p>Shows the version and a link to Help. <strong>Reset preferences</strong> restores the defaults without touching files or the assistant API key.</p>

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
<p>Word opens your document list. Pick a document to edit it, or <strong>New</strong> for a blank editor. A new document becomes a file when you first save it.</p>

<h2>The list</h2>
<p>Each row shows the title, a short preview and when it changed. Search filters by title and preview. The pencil renames, the arrow downloads and the bin deletes. A view-only share has no rename or delete buttons.</p>

<h2>File types</h2>
<table>
  <tr><th>Ending</th><th>What it is</th></tr>
  <tr><td><code>.yophdoc</code></td><td>A formatted document, stored as HTML.</td></tr>
  <tr><td><code>.md</code></td><td>Markdown. Opens in the same editor and saves back as Markdown.</td></tr>
  <tr><td><code>.txt</code></td><td>Plain text. Opens in <a href="help.html#/text">Text</a>, not Word.</td></tr>
</table>

<h2>Where documents live</h2>
<p>Documents are in <code>/documents</code>. Shared documents keep their path in the owner's tree and are marked with the owner's name. Files shows the whole tree.</p>

<div class="help-callout">An empty list means you have not written anything yet, not that something broke.</div>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'The toolbar, status bar, saving, read-only and print.',
          body: `
<p>The editor is a title, a toolbar, the paper and a status bar. The toolbar changes the selection or what you type next.</p>

<h2>The toolbar</h2>
<ul>
  <li><strong>Bold, italic, underline, strikethrough</strong> format the selection.</li>
  <li><strong>H1, H2, H3, Text</strong> set the block style of the current line.</li>
  <li><strong>Bulleted list, numbered list, quote</strong> wrap the current line.</li>
  <li><strong>Link</strong> asks for an address. <strong>Table</strong> inserts a 3 × 3 table.</li>
  <li><strong>Undo and redo</strong> step through changes. <strong>Print</strong> opens the browser print dialog.</li>
</ul>

<h2>Saving</h2>
<p>Word autosave is set in Settings. With it on, the editor writes shortly after you stop typing and when you leave. With it off, a Save button appears; <kbd>Ctrl</kbd> + <kbd>S</kbd> saves now, and leaving with unsaved changes warns first.</p>
<p>A blank new document is not created until it has content and is saved.</p>

<h2>The status bar</h2>
<p>Under the paper: word count, character count, file path and save state. <em>Unsaved changes</em> means the editor is holding text that has not been written yet.</p>

<h2>Read-only shares</h2>
<p>A view-only document locks the paper and disables the toolbar. The status bar says <em>Read only</em>.</p>

<h2>Printing</h2>
<p><kbd>Ctrl</kbd> + <kbd>P</kbd> or the print button opens the browser dialog. Choose <em>Save as PDF</em> there for a PDF.</p>

<div class="help-callout">A document is a file. If you delete it in Files, it is gone from Word too.</div>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'The text file list and plain text editor.',
          body: `
<p>Text opens a list of text files in <code>/documents</code> and files shared with you, including <code>.txt</code>, Markdown, JSON and source files. Choose one to edit it, or <strong>New</strong> for a blank editor. A new file is created when you first save it.</p>

<h2>The editor</h2>
<p>Text is plain: there is no formatting toolbar. <strong>Code colours</strong> in Settings can colour keywords, strings and comments, but the saved file stays plain text. <kbd>Tab</kbd> inserts a tab.</p>

<h2>Saving</h2>
<p>Text autosave is set separately from Word. With it on, the editor writes shortly after you stop typing and when you leave. With it off, a Save button appears; <kbd>Ctrl</kbd> + <kbd>S</kbd> saves now, and leaving with unsaved changes warns first.</p>
<p>A blank new file is not created until it has content and is saved.</p>

<h2>The status bar</h2>
<p>Lines, characters, file path and save state. <em>Unsaved changes</em> means the editor is holding text that has not been written yet.</p>

<h2>Opening other files</h2>
<p>Files can open any text file in Text, including the raw source of Markdown, HTML, JSON, chat and document files. Use this only when you mean to edit the source; Word is the safer editor for documents.</p>

<h2>Read-only shares</h2>
<p>A view-only text file locks the editor and says <em>Read only</em>.</p>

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
<p>The checkbox marks a task done and fades it. The task stays in its list so you can see what you finished. Turn on <strong>Hide completed tasks</strong> in Settings to hide ticked tasks. The chip at the top counts open and late tasks.</p>

<h2>Priority and dates</h2>
<p>The dot cycles normal, high and low. A task with a due date shows a chip: <em>Today</em>, <em>Tomorrow</em> or a short date, in the accent colour when late. Click the chip to change the date.</p>

<h2>The task menu</h2>
<p><strong>⋯</strong> opens <strong>Rename</strong>, <strong>Due</strong>, <strong>Mark as done</strong>, <strong>Move to</strong> and <strong>Delete</strong>. Double-click a task to rename it.</p>
<ul>
  <li><strong>On a computer:</strong> drag a card into another list.</li>
  <li><strong>On a phone or tablet:</strong> use <strong>Move to</strong>.</li>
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
<p>The calendar shows one month. The arrows move back and forward, <strong>Today</strong> returns to this month, and the chip counts visible events.</p>

<h2>Calendars and colours</h2>
<p>Every event belongs to a calendar with a name and colour. The left panel lists them with counts. <strong>+</strong> adds one; the menu renames, recolours or deletes it; the eye hides it without deleting anything. A view-only calendar is marked <em>Read only</em>.</p>

<h2>Adding an event</h2>
<p>Click or tap a day. On a wide screen the day opens in the right panel; on a phone it opens as a sheet. Type a title, choose a calendar and press <strong>Add</strong>.</p>

<h2>Editing and moving</h2>
<p>Click an event to change its title, date, calendar or notes, or to delete it. On a computer you can drag an event to another day. On a phone, change the date in the event sheet.</p>

<h2>Tasks with dates</h2>
<p>A planner task with a due date appears on its day with a tick. Ticking it here also completes it in the planner.</p>

<h2>Importing</h2>
<p><strong>Import .ics</strong> takes a calendar exported from Google Calendar, Apple Calendar or Outlook. It becomes a calendar named after the file. Importing the same file again tops up that calendar and skips events it already has.</p>

<h2>Week start</h2>
<p>Settings → Calendar moves the first column between Monday and Sunday.</p>

<div class="help-callout">Events have dates, not times. Put a time in the title if you need one.</div>
`,
        },
        {
          slug: 'chats',
          title: 'Chats',
          icon: 'chat',
          summary: 'Group conversations, invites, shared files and notifications.',
          body: `
<p>Chats is for group messages. A group is a hidden file in <code>/data/chats</code>, so it never appears in Files. A group holds 2 to 20 people and has a name and colour icon.</p>

<h2>Create a group</h2>
<p>Choose <strong>+</strong> in Chats. Pick a name and icon, then add people by username or send a join link after creating it. A group needs two people before messages can be sent. The creator is the admin.</p>

<h2>People and invites</h2>
<p>The admin adds or removes people and makes the join link. Members can leave; only the admin can delete the group. The <strong>People</strong> sheet shows the admin, members and count.</p>

<h2>Messages</h2>
<p>New messages appear while the page is open. A message that mentions <code>@yourusername</code> can raise a desktop notification when the page is not focused; allow notifications with the button at the foot of the chat list. Mute a group from its header or <strong>⋯</strong> menu.</p>
<p>Type <code>@YophAI</code> to summon the assistant. It reads the last 50 messages, replies in the group and uses the file access of the person who summoned it. See <a href="help.html#/ai">Yoph AI</a>.</p>

<h2>Sharing files</h2>
<p>The paperclip shares a file from your account as a view or edit link. The link works like any other share link, so people can open it without being in the group. Files shared in a chat are not copied into it.</p>

<h2>Deleting and leaving</h2>
<p>The admin can delete the group; every message and the join link are removed. A member can leave from the <strong>⋯</strong> menu. Either way, the hidden group file leaves your account.</p>

<div class="help-callout">Group chats are separate from Yoph AI conversations. Assistant chats live in <code>/chats</code>.</div>
`,
        },
        {
          slug: 'timeline',
          title: 'Timeline',
          icon: 'timeline',
          summary: 'Every dated event on one zoomable line.',
          body: `
<p>The timeline puts every visible event on one zoomable line, oldest to newest. Spacing follows the dates, so a busy week is wider than a quiet year.</p>

<h2>Reading it</h2>
<p>Points alternate above and below the line so labels do not collide. Year marks appear when the range is wide enough. The legend lists calendars; click one to hide or show its points. The timeline remembers its own switches, separate from the calendar.</p>

<h2>Zooming</h2>
<p><kbd>+</kbd> and <kbd>-</kbd> zoom, <kbd>0</kbd> fits the whole line, and <kbd>Ctrl</kbd> + wheel zooms around the pointer.</p>

<h2>Adding and moving</h2>
<p>Pick a date, type what happened, choose a calendar and press <strong>Add</strong>. A point is an event, so it appears in the calendar too. Drag a point sideways to move it to another day.</p>

<h2>Deleting</h2>
<p>Click a point to delete it. The dialog names the event and asks first.</p>

<h2>Shared calendars</h2>
<p>A view-only calendar is marked in the legend. Its points cannot be dragged, and the add form is hidden if every calendar is read only.</p>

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
<p>A drawing is stored as strokes in a <code>.yophpaint</code> file, so it stays sharp and small. <strong>Save</strong> or <kbd>Ctrl</kbd> + <kbd>S</kbd> writes it; leaving with unsaved changes asks first. For a PNG, open the drawing in Files and use <strong>Export PNG</strong>.</p>

<div class="help-callout">Drawings use more space than text. A few large ones can fill the account's 1 MB; check Settings → Files and data.</div>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant that can read and change your files, planner and calendar.',
          body: `
<p>Yoph AI answers in plain language and can use your files, planner and calendar.</p>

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
<p>A chat is saved once you send the first message. Every conversation stays in the sidebar, titled from that message. Click one to continue it. The bin deletes the chat; files it made stay. A shared chat opens read only or editable, according to the share.</p>

<h2>Providers and keys</h2>
<p>The built-in Yoph AI uses Yoph's server key, so there is nothing to paste. It has a daily limit; if you reach it, try again tomorrow or choose another provider. With your own provider, add its key in Settings: the key stays in this browser, and the provider, model and endpoint apply to it.</p>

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
  <tr><td><code>/data</code></td><td>Planner, calendar and group-chat data. Hidden in Files.</td></tr>
</table>
<p>Shared files keep their path in the owner's tree, so they can appear outside these folders. If a name clashes, yours keeps the plain name and the shared one is shown as <code>name (Owner)</code>.</p>

<h2>Working with a file</h2>
<p>Click a row to preview it. The buttons above the preview open, share, rename, download or delete it. Drawings also have <strong>Export PNG</strong>.</p>
<p><strong>Open with…</strong> lists every app that can open the file. Double-click skips the sheet and opens the default app. A <code>.txt</code> file opens in the Text editor; a document offers Word and Text.</p>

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
<p>Share a file or a whole calendar. A shared file appears in the other person's Files list; a shared calendar appears in their Calendar list. Both open in the matching tool.</p>

<h2>Sharing a file</h2>
<p>Select the file in Files and press <strong>Share</strong>. The sheet makes a link straight away. Choose <strong>Can view</strong> or <strong>Can edit</strong> and press <strong>Copy</strong>. To share with one person, type their username, choose a mode and press <strong>Add</strong>.</p>

<h2>Sharing a calendar</h2>
<p>Calendar and Timeline have a <strong>Share</strong> button. If you have more than one calendar, pick which one. The same link and people controls apply.</p>

<h2>Opening a shared link</h2>
<p>The link opens a page with the item's name and owner. Signed out, it offers sign in first. Signed in, the button adds it to your account and opens it in its tool. Opening the same link twice is safe.</p>

<h2>What recipients can do</h2>
<table>
  <tr><th>Access</th><th>What they can do</th></tr>
  <tr><td>Can view</td><td>Read the file, calendar or chat. Editing is refused.</td></tr>
  <tr><td>Can edit</td><td>Read and change it, including rename or move where the tool allows. Removing it from their list leaves the owner's copy in place.</td></tr>
</table>
<p>A share on a folder covers everything inside it, including files added later. Recipients can remove a shared item from their own list; the owner's copy stays.</p>

<h2>Working together</h2>
<p>Two people can edit the same file. If both save before seeing each other's work, the server's copy stays at the original path and your text is saved beside it with <code>(conflict)</code> in the name. Word and Text switch to that copy and show a toast, so neither version is overwritten.</p>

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
<p>Your work is already in your account, so a backup is extra safety, not the only copy.</p>

<h2>Exporting</h2>
<p>Settings → <strong>Files and data</strong> → <strong>Export</strong>. You get one file named like <code>yoph-backup-YYYY-MM-DD.json</code> containing:</p>
<ul>
  <li>every file in your tree, with its path and contents;</li>
  <li>your folders;</li>
  <li>your preferences and theme.</li>
</ul>
<p>It is plain JSON. Open it in any text editor to read it or pull a document out by hand.</p>

<h2>Restoring</h2>
<p>Settings → <strong>Restore</strong>, then pick the file. It asks before writing anything. The backup's files are written back into your account: a matching path is replaced, and files that are not in the backup stay.</p>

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
  <li>Wait a moment. The first sync after opening a page can take a few seconds.</li>
  <li>Search in Files. Documents are in <code>/documents</code> and drawings in <code>/drawings</code>; shared files can be elsewhere.</li>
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
<p>Settings → Appearance → <strong>Text size</strong>, then <strong>Large</strong> or <strong>Larger</strong>. Browser zoom still works for a document.</p>

<h2>I want a clean slate</h2>
<p>Settings → Files and data → <strong>Delete all data</strong> signs this browser out and resets its copy and preferences. To remove the files themselves, delete the account. <strong>Reset preferences</strong> in About keeps your files.</p>
`,
        },
      ],
    },
  ],
};
