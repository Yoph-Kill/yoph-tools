/* The help library: sections, articles and their text. */
const HELP = {
  sections: [
    {
      id: 'start',
      title: 'Start here',
      articles: [
        {
          slug: 'accounts',
          title: 'Your account',
          icon: 'person',
          summary: 'Signing in, the account icon, keeping devices in sync, and what happens when you delete an account.',
          body: `
<p>Yoph Suite is a workspace with accounts. You sign in once and your documents, drawings, plans, chats and settings follow you to every device.</p>
<h2>Signing in</h2>
<p>Open <a href="signin.html">Sign in</a> and use your username and password, or <a href="signup.html">create an account</a> first. Every tool needs an account, so opening the suite while signed out takes you to the sign-in page and brings you back to where you were afterwards.</p>
<p>Your session lasts 90 days on a device. Changing your password signs the other devices out.</p>
<h2>Your account icon</h2>
<p>Every account has a round icon: a colour you choose with an emoji or a letter in the middle. It appears next to your name wherever other people see it, and on its own in tight spots such as the navigation rail.</p>
<h2>Your name</h2>
<p>Your username is what you sign in with and what other people type to share with you. Your display name is how you appear. Both can be changed in <a href="settings.html#s-account">Settings → Account</a>, as can your icon.</p>
<h2>Deleting the account</h2>
<p><a href="settings.html#s-account">Settings → Account</a> has a delete button. It removes your files, your shares and your settings, and cannot be undone. Type your password to confirm.</p>
<h2>What is stored where</h2>
<p>The browser keeps only your session token. Your files live in your account on the server, so clearing the browser or switching devices does not lose anything.</p>`,
        },
        {
          slug: 'getting-started',
          title: 'Getting started',
          icon: 'home',
          summary: 'What the suite is, where everything lives, and the five things worth knowing first.',
          body: `
<p>Yoph Suite is a set of small tools that share one place to keep your work: a document editor, a planner, a calendar, a timeline, a drawing board, and an assistant that can use all of them. There is no account, nothing to install, and no server holding your files.</p>

<h2>The rail</h2>
<p>The rail is the list of tools on the left of the screen. On a phone it turns into a strip of icons along the top. From top to bottom: Home, Word, Planner, Calendar, Timeline, Paint, Yoph AI, then Files, Help and Settings pinned to the bottom.</p>
<p>Home shows the tool cards and the files you touched most recently, so it is usually the fastest way back to what you were doing.</p>

<h2>Everything saves itself</h2>
<p>Every tool writes to the same store in this browser as you work. A document saves when you press <kbd>Ctrl</kbd> + <kbd>S</kbd>, when autosave catches up with you, and when you leave the editor. Tasks, events and drawings save the moment you change them. There is no Save button to forget in most of the suite.</p>

<h2>Five things worth knowing</h2>
<ul>
  <li><strong>You start empty.</strong> New folders, no sample documents, no example tasks. The first thing you make is the first thing in the suite.</li>
  <li><strong>Files are shared.</strong> Word, Paint and Files all read the same store, so a document you write is a file you can download, rename or delete in Files.</li>
  <li><strong>Nothing is uploaded.</strong> Your work stays in this browser on this device. Clearing site data deletes it, and another browser starts empty. <a href="help.html#/backups">Take a backup</a> before you clear anything.</li>
  <li><strong>The assistant can edit your files.</strong> Yoph AI reads and writes the same store. What it may do is set in <a href="help.html#/settings">Settings</a>.</li>
  <li><strong>Shortcuts are everywhere.</strong> Press <kbd>?</kbd> for the full list, or <kbd>g</kbd> then a letter to jump between tools.</li>
</ul>

<h2>A first five minutes</h2>
<ol>
  <li>Open <strong>Word</strong> and write a paragraph. It saves as you type.</li>
  <li>Open <strong>Planner</strong> and add three things you have to do today.</li>
  <li>Open <strong>Calendar</strong> and put one of them on a date.</li>
  <li>Open <strong>Paint</strong> and draw something. Export it as a PNG if you like it.</li>
  <li>Ask <strong>Yoph AI</strong> to summarise the document you wrote.</li>
</ol>

<div class="help-callout">If a page looks stale after an update, a hard refresh (<kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd>) picks up the new version. Nothing you made is lost.</div>
`,
        },
        {
          slug: 'shortcuts',
          title: 'Keyboard shortcuts',
          icon: 'key',
          summary: 'Every key that does something, in one table.',
          body: `
<p>Shortcuts work unless you are typing in a field. Press <kbd>?</kbd> anywhere outside a text box to come back to this page.</p>

<h2>Everywhere</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>g</kbd> then <kbd>h</kbd></td><td>Home</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>w</kbd></td><td>Word</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>p</kbd></td><td>Planner</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>c</kbd></td><td>Calendar</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>t</kbd></td><td>Timeline</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>d</kbd></td><td>Paint (drawings)</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>a</kbd></td><td>Yoph AI</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>f</kbd></td><td>Files</td></tr>
  <tr><td><kbd>g</kbd> then <kbd>s</kbd></td><td>Settings</td></tr>
  <tr><td><kbd>?</kbd></td><td>This page</td></tr>
  <tr><td><kbd>Esc</kbd></td><td>Close a dialog or sheet</td></tr>
</table>
<p>The letter after <kbd>g</kbd> has to come within about a second. If you type <kbd>g</kbd> by accident, nothing happens.</p>

<h2>Documents</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save now</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>B</kbd></td><td>Bold</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>I</kbd></td><td>Italic</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>U</kbd></td><td>Underline</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>P</kbd></td><td>Print, or save as PDF</td></tr>
  <tr><td><kbd>Enter</kbd></td><td>Finish renaming the document</td></tr>
</table>

<h2>Paint</h2>
<table>
  <tr><th>Keys</th><th>What it does</th></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>Z</kbd></td><td>Undo the last stroke</td></tr>
  <tr><td><kbd>Ctrl</kbd> + <kbd>S</kbd></td><td>Save the drawing</td></tr>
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
          title: 'Settings, explained',
          icon: 'settings',
          summary: 'What each switch does, and what it changes.',
          body: `
<p>Settings is a page of its own, at the bottom of the rail. Preferences are stored in this browser, next to your files, and apply to every tool. The search box at the top of the settings page filters the list as you type.</p>

<h2>Appearance</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Theme</td><td><strong>Light</strong>, <strong>Dark</strong>, or <strong>System</strong> to follow your device. The page reads this before it draws, so there is no flash of the wrong colour.</td></tr>
  <tr><td>Text size</td><td><strong>Normal</strong>, <strong>Large</strong> or <strong>Larger</strong>. Scales the whole interface, not just the text, so nothing overlaps.</td></tr>
  <tr><td>Density</td><td><strong>Comfortable</strong> or <strong>Compact</strong>. Compact tightens padding so more rows fit on screen.</td></tr>
  <tr><td>Reduce motion</td><td>Stops transitions and dialog animations. Useful if movement is distracting.</td></tr>
</table>

<h2>Writing</h2>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td>Document font</td><td><strong>Serif</strong> for something that reads like paper, <strong>Sans</strong> to match the rest of the suite.</td></tr>
  <tr><td>Autosave</td><td>On, the editor saves about a second after you stop typing. Off, it saves on <kbd>Ctrl</kbd> + <kbd>S</kbd> and when you leave the page.</td></tr>
  <tr><td>Spellcheck</td><td>Lets the browser underline words it does not know. Turn it off for other languages.</td></tr>
  <tr><td>Ask before deleting</td><td>On, deletes ask first. Off, they happen immediately. Off is faster and easier to regret.</td></tr>
</table>

<h2>Assistant</h2>
<p><strong>File access</strong> is the important one. <strong>Off</strong> means the assistant can only talk. <strong>Read</strong> lets it list and read your files. <strong>Read and write</strong> lets it create, change, rename and delete them.</p>
<p><strong>Provider</strong> picks who answers: the built-in assistant needs no key, and the other entries run on your own account. <strong>Model</strong> and <strong>Endpoint</strong> stay fixed unless you choose a provider of your own.</p>

<h2>Calendar</h2>
<p><strong>Week starts on</strong> moves the first column of the month grid between Monday and Sunday. Nothing else depends on it.</p>

<h2>Files and data</h2>
<ul>
  <li><strong>Storage used</strong> shows how much of the cookie budget your files take. The ceiling is about 158 KB, which is a lot of text and not very many drawings.</li>
  <li><strong>Export</strong> downloads one JSON file with every file, chat and preference.</li>
  <li><strong>Restore</strong> replaces everything with the contents of a backup. It asks first.</li>
  <li><strong>Delete everything</strong> wipes the store and the preferences and starts you on empty folders.</li>
</ul>

<h2>About</h2>
<p>Shows the version, a link to this help library, and <strong>Reset preferences</strong>, which puts the theme, text size, density and font back to their defaults without touching a single file.</p>

<div class="help-callout">Settings are per browser. Another device, or a private window, starts with the defaults.</div>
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
          summary: 'Create, rename, search and delete documents.',
          body: `
<p>Word opens a list of your documents. Pick one to open it, or use <strong>New document</strong> to start a blank page.</p>

<h2>The list</h2>
<p>Each row shows the title, the first line of the document, and when you last touched it. The search box filters by title. The pencil renames, the arrow downloads a copy, and the bin deletes. Deleting asks first unless you turned that off in Settings.</p>

<h2>Two file types</h2>
<table>
  <tr><th>Ending</th><th>What it is</th></tr>
  <tr><td><code>.yophdoc</code></td><td>A normal document with formatting, stored as HTML.</td></tr>
  <tr><td><code>.md</code></td><td>Markdown. Opens in the same editor and is saved back as Markdown.</td></tr>
</table>
<p>Both open in the same place, so you can start a document and decide later how to export it.</p>

<h2>Renaming</h2>
<p>The title at the top of the editor is a field. Type a new name and press <kbd>Enter</kbd>. If the name is taken, the old one stays and a toast tells you.</p>

<h2>Finding a document again</h2>
<p>Home lists the six files you touched most recently. Files shows the whole tree. The Word list is just the documents folder, sorted the way it was last saved.</p>

<div class="help-callout">Nothing is preloaded. An empty list means you have not written anything yet, not that something broke.</div>
`,
        },
        {
          slug: 'word-editor',
          title: 'Writing and formatting',
          icon: 'edit',
          summary: 'The toolbar, the status bar, and the four ways to get a document out.',
          body: `
<p>The editor is one page: a title, a toolbar, the paper, and a status bar. What you type goes into the paper; the toolbar changes what is selected.</p>

<h2>The toolbar</h2>
<ul>
  <li><strong>Bold, italic, underline</strong> work on the selection, and on whatever you type next if nothing is selected.</li>
  <li><strong>Heading, subheading, body</strong> set the block style of the line your cursor is on.</li>
  <li><strong>List, numbered list, quote</strong> wrap the current line.</li>
  <li><strong>Link</strong> asks for an address and applies it to the selection.</li>
  <li><strong>Table</strong> drops in a three by three table you can type into.</li>
</ul>
<p>Everything the toolbar does also works from the keyboard. See <a href="help.html#/shortcuts">shortcuts</a>.</p>

<h2>The status bar</h2>
<p>Under the paper: the word count, the character count, the path of the file, and whether it is saved. <em>Unsaved changes</em> means the editor is holding something that has not been written yet. With autosave on, that state lasts about a second.</p>

<h2>Getting it out</h2>
<table>
  <tr><th>Button</th><th>What you get</th></tr>
  <tr><td>Save</td><td>Writes to the store in this browser.</td></tr>
  <tr><td>Download</td><td>A copy of the file itself: <code>.yophdoc</code> or <code>.md</code>.</td></tr>
  <tr><td>Markdown</td><td>The same document converted to Markdown, whatever it was stored as.</td></tr>
  <tr><td>Print</td><td>The browser print dialog, with the rail and toolbar hidden. Choose <em>Save as PDF</em> to get a PDF.</td></tr>
</table>

<h2>Leaving with unsaved changes</h2>
<p>If the editor is holding changes, the browser asks before you leave the page. Stay, and they save. With autosave on this is rare.</p>

<div class="help-callout">A document is just a file. If you delete it in Files, it is gone from Word too.</div>
`,
        },
        {
          slug: 'planner',
          title: 'Planner',
          icon: 'planner',
          summary: 'A board of lists, with priorities, dates and drag between columns.',
          body: `
<p>The planner is a board of lists. It starts with <strong>Today</strong>, <strong>Doing</strong> and <strong>Done</strong>, and you can add as many more as your work needs: one per project, one per person, one per week.</p>

<h2>Adding a task</h2>
<p>Each list has a field at the bottom. Type and press <kbd>Enter</kbd>. The task appears at the top of the list with a checkbox, a priority dot and a menu.</p>

<h2>Ticking work off</h2>
<p>The checkbox on the left marks a task done and fades it. Ticked tasks stay where they are, so Done is a place you can see rather than a filter you have to remember. The chip at the top right counts the tasks still open across every list.</p>

<h2>Priority</h2>
<p>The dot beside a task is its priority. Click it to cycle normal, high and low. The colour is the only difference, so it is safe to ignore.</p>

<h2>Dates, names and moving</h2>
<p><strong>...</strong> on a task opens its menu: <strong>Due</strong> sets a date, <strong>Rename</strong> edits the title, <strong>Move</strong> sends it to another list, <strong>Delete</strong> asks first. A task with a date shows a chip — <em>Today</em>, <em>Tomorrow</em> or a short date — and the same date appears on the calendar.</p>
<ul>
  <li><strong>On a computer:</strong> drag a card into another list.</li>
  <li><strong>On a phone or tablet:</strong> use the menu and <strong>Move</strong>. Dragging is unreliable on touch.</li>
</ul>

<h2>Lists</h2>
<p><strong>New list</strong> at the top right adds a column and asks for its name. The menu in a list header renames it, or deletes it and its tasks after asking.</p>

<div class="help-callout">On a narrow screen the lists stack into one column, so a long board reads top to bottom instead of sideways.</div>
`,
        },
        {
          slug: 'calendar',
          title: 'Calendar',
          icon: 'calendar',
          summary: 'A month at a time, several calendars, colours and .ics import.',
          body: `
<p>The calendar shows one month. Arrows move back and forward, <strong>Today</strong> comes back to the current month, and the chip counts the events you can see.</p>

<h2>Calendars and colours</h2>
<p>Every event belongs to a calendar, and each calendar has a name and a colour. The panel on the left lists them with a count. <strong>+</strong> adds one, the menu renames or deletes it, the swatch opens a colour picker, and the eye hides a calendar without deleting anything. Hiding is how you keep work and home apart without losing either.</p>

<h2>Adding an event</h2>
<p>Click or tap a day. On a wide screen the day opens in the panel on the right: it lists that day's events and has a field at the bottom where you type a title, choose the calendar and press <strong>Add</strong>. On a phone the same list opens as a sheet.</p>

<h2>Moving an event</h2>
<p>Drag an event onto another day and it moves there. A press that does not travel is still a click, so a mis-drag never moves anything.</p>
<p>Click an event to open it: title, date, calendar and notes. Changing the date there does the same job, which is the easy way on a phone, where the cells show dots instead of bars.</p>

<h2>Removing an event</h2>
<p>Each event in the day panel has a bin, and the event sheet has a delete button. Deleting asks first and names the event, so a stray click cannot lose anything.</p>

<h2>Tasks with dates</h2>
<p>A planner task with a due date appears on its day in grey, with a small tick. It is a reminder of the date, not a second copy: ticking it off in the planner clears it here too.</p>

<h2>Importing</h2>
<p><strong>Import .ics</strong> takes a calendar exported from Google Calendar, Apple Calendar or Outlook. The file becomes a new calendar with its own colour, and importing the same file twice skips what is already there.</p>

<h2>Filling the screen</h2>
<p>The month takes the whole page: the calendars sit on the left, the grid in the middle, and the day you picked on the right. Nothing scrolls unless the window is short.</p>

<h2>On a phone</h2>
<p>A month of cells is too narrow for titles, so each cell shows dots instead: one per event, coloured by calendar. The calendar list and the day panel step aside, and tapping a day opens the full list as a sheet. Tap an event in that list to open it and change its date.</p>

<div class="help-callout">Events have no times, only dates. For a schedule, put the time in the title.</div>
`,
        },
        {
          slug: 'timeline',
          title: 'Timeline',
          icon: 'timeline',
          summary: 'Your events on one line, oldest to newest, coloured by calendar.',
          body: `
<p>The timeline puts dated points on a single line, oldest to newest, spaced by how far apart they are. Two things a week apart sit close together; two things a year apart sit far apart.</p>

<h2>What appears</h2>
<p>Every event in every calendar, coloured by its calendar, so the line is the whole picture rather than one calendar's slice. The legend above the line lists the calendars: click one to hide or show its points. The timeline keeps its own switches, so hiding a calendar on the grid leaves the line alone.</p>

<h2>Adding a point</h2>
<p>Pick a date, type what happened, choose the calendar, press <strong>Add</strong>. A point is an event, so it appears in the calendar too, and the line re-scales to fit.</p>

<h2>Moving a point</h2>
<p>Drag a point left or right and the date in its label follows the pointer. Let go and the event moves to that day in the calendar too. A press that does not travel is still a click.</p>

<h2>Reading it</h2>
<p>Points alternate above and below the line so the labels do not collide, and the ends are nudged inwards so nothing is cut off at the edge. Year marks appear when the range is wide enough to need them.</p>

<h2>On a phone</h2>
<p>The line fits the screen width instead of scrolling sideways, so points can sit close together. The label is the button; tapping it opens the event.</p>

<div class="help-callout">An empty timeline says so. Add two points a month apart to see how the spacing works.</div>
`,
        },
        {
          slug: 'paint',
          title: 'Paint',
          icon: 'paint',
          summary: 'Brush, eraser, shapes, text, fill and a colour picker, saved as strokes.',
          body: `
<p>Paint opens a list of drawings. <strong>New drawing</strong> starts a blank canvas.</p>

<h2>The tools</h2>
<table>
  <tr><th>Tool</th><th>What it does</th></tr>
  <tr><td>Brush</td><td>Freehand. Size and colour apply.</td></tr>
  <tr><td>Eraser</td><td>Removes what is under the pointer, without touching the rest.</td></tr>
  <tr><td>Line</td><td>Press, drag to the end point, release.</td></tr>
  <tr><td>Rectangle</td><td>Drag from corner to corner.</td></tr>
  <tr><td>Ellipse</td><td>Drag out a circle or oval.</td></tr>
  <tr><td>Text</td><td>Click where the words should start and type them in the sheet.</td></tr>
  <tr><td>Fill</td><td>Floods the area under the pointer with the current colour, stopping at the first edge it meets.</td></tr>
  <tr><td>Picker</td><td>Copies the colour under the pointer into the current colour.</td></tr>
</table>

<h2>Filled shapes</h2>
<p>The square button under the swatches switches shapes between outline and filled. It applies to the next shape, not the ones already drawn.</p>

<h2>Colour and size</h2>
<p>Eight swatches, a colour picker for anything else, and a size slider. Changing either affects the next stroke.</p>

<h2>Undo, redo and clear</h2>
<p>The curved arrows step back and forward one stroke at a time. The bin clears the whole canvas and asks first.</p>

<h2>Saving and exporting</h2>
<p>A drawing is stored as a list of strokes, which is why it stays sharp and small. <kbd>Ctrl</kbd> + <kbd>S</kbd> or <strong>Save</strong> writes it. The download button gives you a PNG at the canvas size.</p>

<h2>On a phone</h2>
<p>The toolbar becomes a row above the canvas, so every tool stays reachable and the canvas keeps its width. Draw with one finger; the page does not scroll while you draw.</p>

<div class="help-callout">Strokes take more room than text. A few large drawings can fill the cookie budget; check the meter in Settings if saves start failing.</div>
`,
        },
        {
          slug: 'ai',
          title: 'Yoph AI',
          icon: 'ai',
          summary: 'An assistant that can read and write the files in this suite.',
          body: `
<p>Yoph AI takes a request in plain language and works on the same store as the rest of the suite. It can list files, read them, write new ones, change what is there, and it tells you what it touched.</p>

<h2>What it is good at</h2>
<ul>
  <li>Writing a first draft of a document from a sentence of instruction.</li>
  <li>Summarising or rewriting something you already wrote.</li>
  <li>Adding tasks to the planner, or events to the calendar, and moving work between lists.</li>
  <li>Rescheduling: "move the standup to Friday" or "push everything a week later". Events keep their id, title and calendar.</li>
  <li>Finding things: "what files do I have about the launch?"</li>
</ul>

<h2>What it may do</h2>
<p>Controlled by <strong>File access</strong> in <a href="help.html#/settings">Settings</a>:</p>
<table>
  <tr><th>Level</th><th>Behaviour</th></tr>
  <tr><td>Off</td><td>Chat only. It cannot see or change a file.</td></tr>
  <tr><td>Read</td><td>It can list and read files, and quote them back.</td></tr>
  <tr><td>Read and write</td><td>The full set: create, edit, rename, delete.</td></tr>
</table>

<h2>Chats</h2>
<p>Every conversation is kept in the sidebar with a title taken from your first message. Click one to continue it. The bin beside a chat deletes it; the files it made stay.</p>

<h2>No key needed</h2>
<p>The page talks to a small proxy that keeps the Google key on Google's side, so the assistant works on first visit. If you would rather use your own key, paste it in Settings: it stays in this browser and is never written into a file.</p>

<h2>When it gets it wrong</h2>
<p>It is a language model: it can be confidently wrong, and it can write a file you did not want. Read what it produced. If a change is wrong, delete the file or ask it to undo the change; there is no automatic rollback.</p>

<div class="help-callout">Set access to <strong>Read</strong> while you get a feel for it, then open it up when you trust the results.</div>
`,
        },
        {
          slug: 'files',
          title: 'Files',
          icon: 'files',
          summary: 'The whole store in one tree: preview, rename, download, delete.',
          body: `
<p>Files is the honest view of everything the suite keeps. Documents, drawings, chats and the data behind the planner, calendar and timeline all live here.</p>

<h2>The tree</h2>
<table>
  <tr><th>Folder</th><th>What is in it</th></tr>
  <tr><td><code>/documents</code></td><td>Documents and Markdown files.</td></tr>
  <tr><td><code>/drawings</code></td><td>Paint files.</td></tr>
  <tr><td><code>/data</code></td><td>The planner, calendar and timeline data.</td></tr>
  <tr><td><code>/chats</code></td><td>Assistant conversations.</td></tr>
</table>

<h2>Working with a file</h2>
<p>Click a row to preview it on the right. The buttons above the preview open the file in its own tool, rename it, download it, or delete it. Delete asks first.</p>

<h2>Creating and uploading</h2>
<p>The buttons at the top of the page make a folder, make an empty file, or upload something from your device. An uploaded file is stored as text, so it is best for Markdown, plain text and JSON; a large image will not fit.</p>

<h2>Storage</h2>
<p>The whole store lives in cookies, split into small chunks. The limit is about 158 KB of packed data. Settings shows a meter with what you have used.</p>

<div class="help-callout">Deleting a document here removes it from Word as well. There is no bin to fish it back out of, so download anything you are unsure about.</div>
`,
        },
      ],
    },
    {
      id: 'data',
      title: 'Your data',
      articles: [
        {
          slug: 'backups',
          title: 'Backups and moving devices',
          icon: 'download',
          summary: 'One JSON file with everything, and how to put it back.',
          body: `
<p>Because your work lives in this browser, a backup is the only way to move it or survive clearing site data. Settings has both halves: export and restore.</p>

<h2>Exporting</h2>
<p>Settings, <strong>Files and data</strong>, <strong>Export</strong>. You get one file named like <code>yoph-backup-2026-11-30.json</code> containing:</p>
<ul>
  <li>every file, with its path and contents;</li>
  <li>the folder list;</li>
  <li>your preferences and theme.</li>
</ul>
<p>It is plain JSON. Open it in any text editor if you want to read it or pull a document out by hand.</p>

<h2>Restoring</h2>
<p>Settings, <strong>Restore</strong>, pick the file. It shows how many files the backup holds and asks before replacing anything. Restore replaces everything: it does not merge. If you have made something since the backup that you want to keep, export first.</p>

<h2>Moving to another browser or device</h2>
<ol>
  <li>Export on the old device.</li>
  <li>Open the suite in the new browser.</li>
  <li>Restore the file in Settings.</li>
</ol>
<p>Preferences come with it, including the theme.</p>

<h2>How often</h2>
<p>Whenever a session mattered. The store is small and exports take a second, so there is no reason to be careful about it.</p>

<div class="help-callout">A backup file is readable by anyone who opens it. It is your documents, not a password vault.</div>
`,
        },
        {
          slug: 'privacy',
          title: 'Where your work lives',
          icon: 'shield',
          summary: 'No account, no upload, and what that means in practice.',
          body: `
<p>Yoph Suite has no server of its own for your files. Everything you make is written into this browser's cookies for this site, on this device.</p>

<h2>What that gives you</h2>
<ul>
  <li>No sign-up, no email, no password.</li>
  <li>No copy of your writing anywhere but here.</li>
  <li>It works offline once the page has loaded.</li>
</ul>

<h2>What that costs you</h2>
<ul>
  <li><strong>Clearing site data deletes everything.</strong> So does "clear cookies" in your browser settings, and so does uninstalling the browser.</li>
  <li><strong>Another browser starts empty.</strong> Chrome and Safari on the same machine do not share a store.</li>
  <li><strong>Private windows forget on close.</strong></li>
  <li><strong>There is a size limit</strong>, about 158 KB. Text goes a long way; drawings use more.</li>
</ul>

<h2>The one exception: the assistant</h2>
<p>When you send a message, the text of that message and whatever files it reads are sent to the provider selected in Settings to produce an answer. That is how any assistant works. If you set file access to <strong>Off</strong>, it never sees a file. Nothing else in the suite talks to the network.</p>

<h2>On a shared computer</h2>
<p>Anyone who opens this browser profile can read your files. Use a private window, and export before you close it.</p>

<div class="help-callout">Take a <a href="help.html#/backups">backup</a> before clearing anything, and keep it somewhere you would keep a document.</div>
`,
        },
        {
          slug: 'troubleshooting',
          title: 'If something goes wrong',
          icon: 'help',
          summary: 'The handful of things that actually happen, and what to do.',
          body: `
<h2>My work disappeared</h2>
<ul>
  <li>Did you clear cookies or site data, or close a private window?</li>
  <li>Are you in the same browser and the same profile as before?</li>
  <li>Check Files: documents live in <code>/documents</code>, drawings in <code>/drawings</code>.</li>
</ul>
<p>If the store is empty, it is empty; there is no server copy. This is what backups are for.</p>

<h2>Saving fails, or a change does not stick</h2>
<p>The cookie budget is full. Open Settings and look at the storage meter. Delete drawings or large uploads you do not need, then export a backup and start again. Uploaded images are the usual culprit.</p>

<h2>A page looks out of date</h2>
<p>Hard refresh with <kbd>Ctrl</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> (<kbd>Cmd</kbd> + <kbd>Shift</kbd> + <kbd>R</kbd> on a Mac). Assets are versioned, so this only matters right after an update.</p>

<h2>The assistant does not answer</h2>
<ul>
  <li>Check <strong>File access</strong> in Settings: <strong>Off</strong> still allows chat, so that is not it.</li>
  <li>If you added your own key, check the status chip says <em>Key works</em>.</li>
  <li>Model names change. If the answer is an error about the model, set it back to the default in Settings.</li>
  <li>It needs a connection; it is the only part of the suite that does.</li>
</ul>

<h2>Something is too small to read</h2>
<p>Settings, <strong>Text size</strong>, <strong>Large</strong> or <strong>Larger</strong>. For the document itself, browser zoom still works.</p>

<h2>I want a clean slate</h2>
<p>Settings, <strong>Delete everything</strong>. Export first if there is anything worth keeping. To keep your files but reset the look, use <strong>Reset preferences</strong> in the About section.</p>

<h2>Still stuck</h2>
<p>Files has a preview for everything, so you can look at the raw JSON behind the planner or calendar and see whether the data is there. Nothing is hidden from you.</p>
`,
        },
      ],
    },
  ],
};
