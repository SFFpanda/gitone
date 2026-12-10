# Samiha Farhat Fiza — Portfolio

Personal portfolio site: plain HTML, CSS and a little JavaScript. No build step.

## Preview locally
Open `index.html` in a browser, or run `python3 -m http.server` in this folder and visit http://localhost:8000.

## How to edit

| I want to change… | Edit this |
|---|---|
| Any text (bio, projects, timeline, skills) | `index.html`: each section is marked with a `<!-- ==== NAME ==== -->` comment |
| My photo | Replace `assets/img/avatar.jpg` with a square image of the same name |
| Colours | The variables at the top of `css/style.css` (`--gold`, `--teal`, …) |
| The words typed in the hero | The `words` list near the top of `js/main.js` |
| A certificate | Put the image in `assets/certs/` and add a timeline item with `data-cert="assets/certs/your-file.jpg"` |

**Adding a workshop:** copy one `<li class="tl reveal">…</li>` block in the *journey* section, paste it at the right date, and change the text.

**Adding a project:** copy one `<article class="project reveal">…</article>` block inside `<div class="grid">` and change the text and tags.

## Publish with GitHub Pages
Repository **Settings → Pages → Build and deployment → Deploy from a branch**, pick the branch and `/ (root)`, then save.
For the cleanest address (`https://sffpanda.github.io`), name the repository `SFFpanda.github.io`.

## Folder layout
```
index.html          the page
css/style.css       all styling
js/main.js          helix animation, typing effect, pop-ups
assets/img/         avatar and project photos
assets/certs/       certificate images
assets/video/       robotic arm clips
```
