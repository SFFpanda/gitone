# Sticky Board

Sticky notes, to-do lists and website links. Use it as a small **desktop widget** or as your browser's **home / new-tab page**.
It's one file (`index.html`), with no account and no internet needed. Your notes are saved in the browser on your own computer.

## What it does
- **+ Note**: a free-text sticky note. Any website you type (like `www.youtube.com`) becomes a clickable link under the note.
- **+ To-do list**: checkboxes. Press Enter for a new item, or Backspace on an empty item to remove it.
- **+ Links**: paste one website per line to get a list of quick links.
- 🎨 change the color · 📌 pin a note so it can't be moved · ✕ delete it (you can **Undo**)
- Drag a note by its top bar, resize it from the corner, and double-click empty space to add a note there.
- Search box, **Tidy** (puts the notes in a neat grid), **Backup / Restore** (saves a `.json` file).
- Keyboard: `Ctrl + Alt + N` (Mac: `Cmd + Option + N`) adds a new note.
- In a small window it switches to a compact **widget layout**: notes stacked in one column.

First, download this `sticky-notes` folder and keep it somewhere permanent, such as Documents.

## 1. As a desktop widget (small app window)
- **Windows:** double-click `Open Sticky Widget (Windows).bat`. It opens a small Edge window with no address bar.
  To have it start with your PC, press `Win + R`, type `shell:startup`, and put a shortcut to the `.bat` file in that folder.
- **Mac:** double-click `Open Sticky Widget (Mac).command`. Google Chrome needs to be installed.
  If macOS blocks it the first time, right-click the file → Open.
  To have it start when you log in: System Settings → General → Login Items → add the file.

## 2. As your browser's new-tab page (Chrome / Edge / Brave)
1. Go to `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `sticky-notes` folder.
4. Open a new tab: your sticky board is there.

## 3. As your browser's home page (any browser)
Open `index.html` in your browser, copy the address (it starts with `file:///`), and paste it under
Settings → *On startup* / *Home page*.

## Good to know
Each of these setups (widget, new-tab, home page) keeps its own set of notes, because browsers store data separately for each.
To move notes from one to another, click **Backup** in one and **Restore** in the other.
Clearing your browser's site data deletes the notes, so make a backup now and then.
