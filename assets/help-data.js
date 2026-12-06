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
<p>Yoph Suite is a browser workspace for writing, planning, calendars, group chats, timelines, drawings and an assistant. Your account syncs the work across devices.</p>

<h2>Sign in</h2>
<p>Every app needs an account; Help and shared links open without one. <a href="signup.html">Create an account</a> or <a href="signin.html">sign in</a>. Opening an app while signed out returns you there after sign-in.</p>

<h2>Finding apps</h2>
<p>The rail lists Home, Word, Planner, Calendar, Chats, Paint and Yoph AI, then Files, Help and Settings. On a phone it keeps six core tools: Home, Word, Planner, Calendar, Chats and Yoph AI. Text, Timeline, Paint, Files, Help and Settings are on Home.</p>

<h2>Saving</h2>
<p>Word and Text autosave; turn that off to use <strong>Save</strong> or <kbd>Ctrl</kbd> + <kbd>S</kbd>. Planner, Calendar and Chats save as you change them. Paint has a Save button.</p>

<h2>Files and help</h2>
<p>Word, Text, Paint, Files and Yoph AI share one file tree. Share by link or username in <a href="help.html#/sharing">Sharing</a>. Press <kbd>?</kbd> for shortcuts.</p>
`,
        },
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Sign in, sync and account changes.',
          body: `
<p>Your account holds files, chats, planner, calendars, preferences and shares.</p>

<h2>Sign in</h2>
<p>Usernames are 3 to 24 characters: letters, numbers, dots, dashes or underscores, starting with a letter or number. Passwords need at least 8 characters. A display name is optional and defaults to the username. You stay signed in in this browser until you sign out.</p>

<h2>Details and security</h2>
<p>Change your display name and icon in Settings → Account. <strong>Manage</strong> changes your username or password, or deletes the account; each asks for your current password. A new password signs out your other devices.</p>

<h2>Sync</h2>
<p>Files and preferences live in your account; the browser keeps a copy so pages open quickly. The ring around your account icon shows a save in progress. See <a href="help.html#/privacy">Where your work lives</a>.</p>

<div class="help-callout">Signing out or clearing the browser does not delete your account.</div>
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
<p>The letter after <kbd>g</kbd> must follow within about a second.</p>

<h2>Word and Text</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save now</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>B</kbd> / <kbd>I</kbd> / <kbd>U</kbd></td><td>Bold, italic, underline in Word</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>P</kbd></td><td>Print, or save as PDF in Word</td></tr>
  <tr><td><kbd>Tab</kbd></td><td>Insert a tab in Text</td></tr>
  <tr><td><kbd>Enter</kbd></td><td>Finish renaming a document</td></tr>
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

<h2>Chats and Yoph AI</h2>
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
<p>Settings is at the foot of the rail. Changes preview at once; press <strong>Save changes</strong> to keep them. The search box filters the page.</p>

<h2>Account</h2>
<p>Display name, icon, username, password and sign out. See <a href="help.html#/accounts">Your account</a>.</p>

<h2>Appearance</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Theme</td><td>Light, Dark or System.</td></tr>
  <tr><td>Clock</td><td>12 or 24 hour.</td></tr>
  <tr><td>Text size</td><td>Normal, Large or Larger.</td></tr>
  <tr><td>Density</td><td>Comfortable or Compact.</td></tr>
  <tr><td>Reduce motion</td><td>Stops transitions.</td></tr>
</table>

<h2>Writing</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Document font</td><td>Serif or Sans.</td></tr>
  <tr><td>Word and Text autosave</td><td>Saves after typing; off adds Save.</td></tr>
  <tr><td>Code colours</td><td>Colours code in Text.</td></tr>
  <tr><td>Spellcheck</td><td>Underlines unknown words; off while code colours are on in Text.</td></tr>
  <tr><td>Ask before deleting</td><td>On asks first.</td></tr>
</table>

<h2>Chats</h2>
<p><strong>Desktop notifications</strong> asks the browser for permission. When it is on, a new group message can raise a notification while Yoph Suite is in the background. Turn it off here at any time.</p>

<h2>Assistant</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>File access</td><td><strong>Off</strong> turns the assistant off. <strong>Read</strong> allows files, planner, calendar and help. <strong>Read and write</strong> also allows changes.</td></tr>
  <tr><td>Chat access</td><td><strong>Never</strong> stops Yoph AI from reading group chats. <strong>Ask</strong> shows a popup each time it wants to read one. <strong>Allow</strong> lets it read them without asking. This is separate from file access and does not change the assistant inside a group chat.</td></tr>
  <tr><td>Provider</td><td>Built-in, or your own.</td></tr>
  <tr><td>API key</td><td>For your own provider; stays in this browser.</td></tr>
  <tr><td>Endpoint</td><td>Custom provider only.</td></tr>
  <tr><td>Model</td><td>Fixed for the built-in assistant.</td></tr>
  <tr><td>Status</td><td>Built-in assistant or your key.</td></tr>
</table>

<h2>Planner and Calendar</h2>
<p><strong>Hide completed tasks</strong> keeps ticked tasks out of the planner. <strong>Week starts on</strong> moves the first calendar column between Monday and Sunday.</p>

<h2>Files and data</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Storage used</td><td>Space your files use.</td></tr>
  <tr><td>Export</td><td>One JSON file with files, folders and preferences.</td></tr>
  <tr><td>Restore</td><td>Writes a backup back; matching paths are replaced.</td></tr>
  <tr><td>Delete all data</td><td>Signs out and clears this browser's copy. Files in your account stay.</td></tr>
</table>

<h2>About</h2>
<p>Shows the version and the storage note. <strong>Reset preferences</strong> restores defaults without touching files or the assistant API key.</p>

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
<p>Word lists your documents and those shared with you. Pick one to edit, or <strong>New</strong> for a blank editor. A new document is saved when you first save it.</p>

<h2>The list</h2>
<p>Rows show the title, preview and change time. Search filters title and preview. Rename, download or delete from the row; view-only shares cannot rename or delete.</p>

<h2>File types</h2>
<table>
  <tr><th>Ending</th><th>What it is</th></tr>
  <tr><td><code>.yophdoc</code></td><td>A formatted document, stored as HTML.</td></tr>
  <tr><td><code>.md</code></td><td>Markdown. Opens in the same editor and saves back as Markdown.</td></tr>
  <tr><td><code>.txt</code></td><td>Plain text. Opens in <a href="help.html#/text">Text</a>, not Word.</td></tr>
</table>

<h2>Shared documents</h2>
<p>Shared documents stay in the owner's tree and show the owner's name.</p>

<div class="help-callout">Deleting a document in Files removes it from Word too.</div>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'Toolbar, status bar, saving, read-only and print.',
          body: `
<p>The editor has a title, toolbar, paper and status bar. The toolbar changes the selection or what you type next.</p>

<h2>Formatting</h2>
<p>Bold, italic, underline and strikethrough format the selection. H1, H2, H3 and Text set the current line. Bulleted list, numbered list and quote wrap the line. Link asks for an address; Table inserts 3 × 3. Undo and redo step through changes; Print opens the browser dialog.</p>

<h2>Saving</h2>
<p>Word autosave is in Settings. With it on, the editor saves after you stop typing and when you leave; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. Leaving with unsaved changes warns first. A blank document is saved only when it has content.</p>

<h2>Status and read-only</h2>
<p>The status bar shows word and character counts, path and save state. A view-only document locks the paper and toolbar and says <em>Read only</em>.</p>

<h2>Printing</h2>
<p><kbd>Ctrl</kbd> + <kbd>P</kbd> or the print button opens the browser dialog; choose <em>Save as PDF</em> there.</p>
`,
        },
        {
          slug: 'text',
          title: 'Text',
          icon: 'text',
          summary: 'The text file list and plain text editor.',
          body: `
<p>Text lists text and data files in <code>/documents</code> and files shared with you: <code>.txt</code>, Markdown, JSON and source files. Pick one, or <strong>New</strong> for a blank editor. A new file is saved when you first save it.</p>

<h2>The editor</h2>
<p>Text is plain: no formatting toolbar. <strong>Code colours</strong> can colour keywords, strings and comments, but the file stays plain text. <kbd>Tab</kbd> inserts a tab.</p>

<h2>Saving</h2>
<p>Text autosave is separate from Word. With it on, the editor saves after you stop typing and when you leave; with it off, use Save or <kbd>Ctrl</kbd> + <kbd>S</kbd>. Leaving with unsaved changes warns first. A blank file is saved only when it has content.</p>

<h2>Status and read-only</h2>
<p>The status bar shows lines, characters, path and save state. A view-only file locks the editor and says <em>Read only</em>.</p>

<h2>Opening other files</h2>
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

<h2>Add and complete</h2>
<p>Type at the foot of a list and press <kbd>Enter</kbd>. The checkbox marks a task done and fades it; it stays in the list. <strong>Hide completed tasks</strong> hides ticked tasks. The top chip counts open and late tasks.</p>

<h2>Priority and dates</h2>
<p>The dot sets low, normal or high priority. A due task shows <em>Today</em>, <em>Tomorrow</em> or a short date, in accent when late. Click the chip to change the date.</p>

<h2>Task menu</h2>
<p><strong>⋯</strong> opens Rename, Due, Mark as done, Move to and Delete. Double-click to rename. Drag a card between lists on a computer; on a phone, use <strong>Move to</strong>.</p>

<h2>Lists</h2>
<p><strong>New list</strong> adds a column. Click a list name to rename it. The list menu adds a task, clears completed ones, or deletes the list and its tasks after asking. One list always remains.</p>

<div class="help-callout">A due task appears in the calendar until you tick it off.</div>
`,
        },
        {
          slug: 'calendar',
          title: 'Calendar',
          icon: 'calendar',
          summary: 'Months, calendars, events and .ics import.',
          body: `
<p>The calendar shows one month. The arrows move between months, <strong>Today</strong> returns to this month, and the chip counts visible events.</p>

<h2>Calendars and colours</h2>
<p>Every event belongs to a calendar with a name and colour. The left panel lists them with counts. <strong>+</strong> adds one; its menu renames, recolours or deletes it; the eye hides it. A view-only calendar is marked <em>Read only</em>.</p>

<h2>Events</h2>
<p>Click or tap a day. On a wide screen it opens in the right panel; on a phone it opens as a sheet. Type a title, choose a calendar and press <strong>Add</strong>. Click an event to change its title, date, calendar or notes, or to delete it. Drag an event to another day on a computer; on a phone, change the date in the sheet.</p>

<h2>Tasks with dates</h2>
<p>A due planner task appears on its day with a tick. Ticking it here also completes it in the planner.</p>

<h2>Importing</h2>
<p><strong>Import .ics</strong> takes a calendar from Google Calendar, Apple Calendar or Outlook. It becomes a calendar named after the file or its calendar name. Importing the same file again adds only new events.</p>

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
<p>Chats is for group messages. A group is a hidden file in <code>/data/chats</code>, so it never appears in Files. It needs a name, a colour icon and at least two people before messages can be sent. There is no member limit.</p>

<h2>Create and invite</h2>
<p>Choose <strong>+</strong>. Pick a name and icon, then add people by username or send a join link. The creator is admin: they add or remove people, make the link and delete the group. Members can leave. <strong>People</strong> shows the admin, members and count.</p>

<h2>Messages</h2>
<p>New messages appear while the page is open. Messages from one person within five minutes are grouped. Click a message to reply; the quote stays with your reply. A new message can raise a desktop notification while Yoph Suite is in the background. Turn notifications on in Settings → Chats, or accept the prompt the first time you open Chats. Mute a group from its header or <strong>⋯</strong> menu.</p>
<p>Type <code>@</code> to list people; choose one to fill it in. Type <code>@yophai</code> to summon the assistant. It reads the last 50 messages, replies in the group and uses the file access of the person who summoned it. Group replies are plain text, without Markdown. You can keep writing while it answers. See <a href="help.html#/ai">Yoph AI</a>.</p>

<h2>Switching chats</h2>
<p>On a phone, tap a group and use the back arrow or back gesture to return to the list. Recent messages stay cached, so reopening a chat shows them at once while it checks for new ones.</p>

<h2>Sharing files</h2>
<p>The paperclip shares a file from your account as a view or edit link. The link works like any share link, so people can open it without being in the group.</p>

<h2>Leaving and deleting</h2>
<p>The admin can delete the group; every message and the join link are removed. A member can leave from <strong>⋯</strong>. Either way, the group leaves your account.</p>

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
<p>Points alternate above and below the line so labels do not collide. Year marks appear when the range is wide enough. The legend hides or shows calendars; the timeline remembers its own switches.</p>

<h2>Zooming</h2>
<p><kbd>+</kbd> and <kbd>-</kbd> zoom, <kbd>0</kbd> fits the whole line, and <kbd>Ctrl</kbd> + wheel zooms around the pointer.</p>

<h2>Adding, moving and deleting</h2>
<p>Pick a date, type what happened, choose a calendar and press <strong>Add</strong>. A point is an event, so it appears in the calendar too. Drag a point sideways to move it. Click a point to delete it; the dialog names the event and asks first.</p>

<h2>Shared calendars</h2>
<p>A view-only calendar is marked in the legend. Its points cannot be dragged, and the add form is hidden if every calendar is read only.</p>
`,
        },
        {
          slug: 'paint',
          title: 'Paint',
          icon: 'paint',
          summary: 'Tools, layers, canvas size and saving.',
          body: `
<p>Paint opens your drawings as thumbnails. <strong>New</strong> opens a blank canvas. Draw with a mouse, pen or finger; on a touchscreen the canvas keeps touch input for drawing instead of scrolling.</p>

<h2>Tools</h2>
<table>
  <tr><th>Tool</th><th>What it does</th></tr>
  <tr><td>Brush</td><td>Freehand.</td></tr>
  <tr><td>Eraser</td><td>Removes what is under the pointer.</td></tr>
  <tr><td>Line</td><td>Drag to the end point.</td></tr>
  <tr><td>Rectangle</td><td>Drag from corner to corner.</td></tr>
  <tr><td>Ellipse</td><td>Drag out a circle or oval.</td></tr>
  <tr><td>Text</td><td>Click, then type in the dialog.</td></tr>
  <tr><td>Fill</td><td>Floods to the first edge.</td></tr>
  <tr><td>Picker</td><td>Copies the colour under the pointer.</td></tr>
</table>
<p>Each tool has a letter shortcut; see <a href="help.html#/shortcuts">Keyboard shortcuts</a>. The square button switches outline and filled. Eight swatches and a colour field set the colour; the slider sets the size.</p>

<h2>Layers</h2>
<p><strong>+</strong> adds a layer. Click to draw on it, double-click its name to rename, use the eye to hide, and the bin to delete. <strong>Clear</strong> removes strokes on the active layer only. Undo and redo cover layer changes.</p>

<h2>Canvas size</h2>
<p>The size button offers 1200 × 800, 1600 × 1000, 1080 × 1080, 800 × 600, or a custom size from 100 to 4000 pixels. Strokes scale with the canvas.</p>

<h2>Saving and exporting</h2>
<p>A drawing is stored as strokes in a <code>.yophpaint</code> file. <strong>Save</strong> or <kbd>Ctrl</kbd> + <kbd>S</kbd> writes it; leaving with unsaved changes asks first. For a PNG, open the drawing in Files and use <strong>Export PNG</strong>.</p>

<div class="help-callout">Drawings use more space than text. A few large ones can fill the account's 1 MB; check Settings → Files and data.</div>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant that can read your files, planner, calendar, help library and group chats.',
          body: `
<p>Yoph AI answers with Markdown and can use your files, planner, calendar, the built-in help library and group chats when you allow it.</p>

<h2>What it can do</h2>
<ul>
  <li>Write a first draft, summarise or rewrite a document.</li>
  <li>Find files and quote what they say.</li>
  <li>Add, move and complete planner tasks.</li>
  <li>Add, move and delete calendar events, including rescheduling a week.</li>
  <li>Explain how an app works by reading its help article.</li>
  <li>Read group chats when Chat access allows it.</li>
</ul>

<h2>File access</h2>
<table>
  <tr><th>Level</th><th>Behaviour</th></tr>
  <tr><td>Off</td><td>The assistant will not answer.</td></tr>
  <tr><td>Read</td><td>It can read files, planner, calendar and help.</td></tr>
  <tr><td>Read and write</td><td>It can also create, change and delete them. It cannot rename or delete system folders.</td></tr>
</table>

<h2>Chat access</h2>
<p>Chat access is separate from file access. <strong>Never</strong> stops Yoph AI from reading group chats. <strong>Ask</strong> shows a popup each time it wants to read one. <strong>Allow</strong> lets it read them without asking. This affects Yoph AI outside the Chats app. The assistant summoned with <code>@yophai</code> inside a group always sees that group and is not changed by this setting.</p>

<h2>Help answers</h2>
<p>Ask how a feature works, where a control lives or what a setting does. Yoph AI searches the same help library as the Help page and answers from the matching articles. If the help does not cover it, it says so.</p>

<h2>Chats</h2>
<p>These are assistant conversations, not group chats. A chat is saved with the first message and stays in the sidebar, titled from that message. Click one to continue it. The <strong>×</strong> deletes the chat; files it made stay. A shared chat opens read only or editable.</p>

<h2>Providers and keys</h2>
<p>The built-in Yoph AI uses Yoph's server key; there is nothing to paste. It has a daily limit. With your own provider, add its key in Settings; the key stays in this browser.</p>

<h2>When it is wrong</h2>
<p>It is a language model: it can be confidently wrong, and it can write a file you did not want. Read what it produced. If a change is wrong, delete the file or ask it to undo it; there is no automatic rollback.</p>

<div class="help-callout">Start with <strong>Read</strong> while you get a feel for it, then allow writing when you trust the results.</div>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'The file tree, previews, sharing and storage.',
          body: `
<p>Files is one tree for documents, drawings, assistant chats and any folders you make. Group chats live with app data in <code>/data</code> and do not appear here.</p>

<h2>Folders</h2>
<table>
  <tr><th>Folder</th><th>What is in it</th></tr>
  <tr><td><code>/documents</code></td><td>Documents, Markdown and text files.</td></tr>
  <tr><td><code>/drawings</code></td><td>Paint files.</td></tr>
  <tr><td><code>/chats</code></td><td>Assistant conversations.</td></tr>
  <tr><td><code>/data</code></td><td>Planner, calendar and group-chat data. Hidden.</td></tr>
</table>
<p>Shared files keep their path in the owner's tree, so they can appear outside these folders. If a name clashes, yours keeps the plain name and the shared one is shown as <code>name (Owner)</code>.</p>

<h2>Working with a file</h2>
<p>Click a row to preview it. The buttons above the preview open, share, rename, download or delete it. Rename appears only for files you own; for a shared file, delete removes it from your list. Drawings also have <strong>Export PNG</strong>.</p>
<p><strong>Open with…</strong> lists every app that can open the file. Double-click opens the default app. A <code>.txt</code> file opens in Text; a document offers Word and Text.</p>

<h2>Adding and moving</h2>
<p><strong>New folder</strong> makes a folder. <strong>Upload</strong> adds files from your device as text; files over 400 KB are refused. Drag a row onto a folder, or drag files in from your desktop. System folders keep their names.</p>

<h2>Storage</h2>
<p>An account holds about 1 MB, and one file can be up to 1 MB. Settings → Files and data shows what you use.</p>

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
          summary: 'Links, people and what recipients can do.',
          body: `
<p>Share a file or a whole calendar. A shared file appears in the other person's Files; a shared calendar appears in Calendar.</p>

<h2>Sharing a file</h2>
<p>Select the file in Files and press <strong>Share</strong>. The sheet makes a link. Choose <strong>Can view</strong> or <strong>Can edit</strong>, then <strong>Copy</strong>. To share with one person, type their username, choose a mode and press <strong>Add</strong>.</p>

<h2>Sharing a calendar</h2>
<p>Calendar and Timeline have <strong>Share</strong>. If you have more than one calendar, pick which one. The same link and people controls apply.</p>

<h2>Opening a link</h2>
<p>The link shows the item's name and owner. Signed out, it asks you to sign in. Signed in, it adds the item to your account and opens it. Opening the same link twice is safe.</p>

<h2>What recipients can do</h2>
<table>
  <tr><th>Access</th><th>What they can do</th></tr>
  <tr><td>Can view</td><td>Read the file, calendar or chat. Editing is refused.</td></tr>
  <tr><td>Can edit</td><td>Read and change it. The owner still controls the file. Removing it from their list leaves the owner's copy.</td></tr>
</table>
<p>A folder share covers everything inside it, including files added later. Recipients can remove a shared item from their list; the owner's copy stays.</p>

<h2>Working together</h2>
<p>Two people can edit the same file. If both save before seeing each other's work, the server's copy stays at the original path and your text is saved beside it with <code>(conflict)</code> in the name. Word and Text switch to that copy, so neither version is overwritten.</p>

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
<p>Settings → <strong>Files and data</strong> → <strong>Export</strong>. You get one JSON file named like <code>yoph-backup-YYYY-MM-DD.json</code> with every file, folder and preference. It is plain JSON, so you can read it or pull a document out by hand.</p>

<h2>Restoring</h2>
<p>Settings → <strong>Restore</strong>, then pick the file. It asks first. Matching paths are replaced; files not in the backup stay. Preferences and theme are restored too.</p>

<div class="help-callout">A backup is readable by anyone who opens it. It is your documents, not a password vault.</div>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'Your account, the browser cache and the assistant.',
          body: `
<p>Your work is stored in your account on Yoph's server and cached in this browser so pages open quickly.</p>

<h2>What is stored</h2>
<ul>
  <li><strong>In your account:</strong> files, folders, chats, planner, calendars, preferences and shares.</li>
  <li><strong>In this browser:</strong> a session token, preferences, a local copy of your tree, and the assistant API key if you add one.</li>
</ul>

<h2>What leaves the browser</h2>
<p>Your files, account settings and shares go to Yoph's server so they can sync and be shared. When you use Yoph AI, the message, any files it reads, any help article it looks up and, if Chat access allows it, the group chats it reads are sent to the model that answers: through Yoph's server for the built-in assistant, or directly to the provider you chose. Nothing else is sent.</p>

<h2>Sharing</h2>
<p>A view share is read only; an edit share can read and change. A link works for anyone who has it. See <a href="help.html#/sharing">Sharing</a>.</p>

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
  <li>Wait a moment for the first sync.</li>
  <li>Search in Files. Documents are in <code>/documents</code>, drawings in <code>/drawings</code>; shared files can be elsewhere.</li>
  <li>A link share appears only after you open its link. A share sent to your username appears on its own.</li>
</ul>

<h2>Changes do not reach another device</h2>
<p>Refresh and watch the sync ring. If it stays still, sign out and back in. A file deleted by someone else, or a share removed by its owner, will not come back.</p>

<h2>A file appears twice</h2>
<p>A name ending in <code>(conflict)</code> means two people saved before seeing each other's work. Keep what you need and delete the other.</p>

<h2>Saving fails, or the account is full</h2>
<p>An account holds about 1 MB. Delete drawings or large uploads; the uploader refuses files over 400 KB.</p>

<h2>A page looks out of date</h2>
<p>Hard refresh with <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> on a Mac). Assets are versioned, so this only matters after an update.</p>

<h2>No desktop notifications</h2>
<ul>
  <li>Turn them on in Settings → Chats. The browser may block them until you allow the site.</li>
  <li>They appear only while Yoph Suite is in the background, and muted groups stay quiet.</li>
  <li>The first time you open Chats, it asks once; choose <strong>Not now</strong> and the switch in Settings is still there.</li>
</ul>

<h2>The assistant does not answer</h2>
<ul>
  <li>Check <strong>File access</strong> in Settings. <strong>Off</strong> turns the assistant off.</li>
  <li>The built-in assistant has a daily limit. Try again tomorrow or use your own provider.</li>
  <li>If you added your own key, check the status chip and the model name.</li>
  <li>For questions about group chats outside the Chats app, check <strong>Chat access</strong>.</li>
  <li>It needs a connection; it is the only part that cannot work from the local copy.</li>
</ul>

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
