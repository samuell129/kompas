# Files on tasks and projects — design

Owner's request (2026-12-15): add files to tasks and projects, mostly `.pdf`, `.jpg`, `.msg`, `.heic`.
Owner's choice: **real files in OneDrive, fetched only when opened**.

## Intent

Keep the papers that belong to a task or project with it: an invoice PDF, a photo of a receipt or a
damaged wall (`.heic` from the iPhone camera), an Outlook email (`.msg`). Add them on the PC or the
iPhone, open them from either.

- **Goal:** add, list, open and remove files on a task and on a project.
- **Non-goals:** editing files, previews inside Kompas beyond a small picture thumbnail, files on
  notes, goals or other records, offline opening.
- **Anti-goals:** anything that slows or risks note sync; files copied to every device.

## Approaches

1. **Real files in OneDrive, fetched on tap (chosen).** Each file is a normal file in
   `Apps/Kompas/files/…`; the record keeps only its list. No size limit worth worrying about, no space
   used on devices, the files are readable in OneDrive. Opening needs internet.
2. **Copied to every device as `.md` text (as wallpapers).** Works offline, but ~3 MB per file, space on
   every device, unreadable in OneDrive. Rejected by the owner.

## How it works

**Where the files live.** `Apps/Kompas/files/tasks/<task id>/<file name>` and
`Apps/Kompas/files/projects/<project id>/<file name>`. Kompas's permission (`Files.ReadWrite.AppFolder`)
already covers this folder: no new sign-in. The sync ignores everything that isn't `.md`, so these files
never enter note sync.

**What the task or project stores.** One frontmatter field per file, keyed like routine exercises so two
devices adding files at once never conflict:
`file-<key>: { name: "invoice.pdf", path: "files/tasks/T123/invoice.pdf", size: 482113, added: "2026-12-15" }`.

**Adding.** A **Files** section on the task screen and the project screen with **+ File**.
- iPhone: the system picker offers Photo Library, Take Photo and Choose File (iCloud/On My iPhone).
- PC: a file picker, and dropping files onto the section.
- Several files at once. Each shows a progress line while it uploads.
- Up to 4 MB: one upload. Bigger: OneDrive's upload session in 5 MB pieces, so a 60 MB PDF works.
  Limit 250 MB per file (says so if bigger).
- A name already taken in that folder gets " (2)" (OneDrive's own rename on conflict).
- Offline or a failed upload: the row says "Not uploaded — Try again"; nothing is half-saved on the record.

**Listing.** Each file is a row: an icon by type (PDF, picture, email, other), the name, the size and the
date added. Pictures (`.jpg`, `.png`, `.heic`) show a small thumbnail from OneDrive (OneDrive makes
thumbnails for HEIC too), loaded only when the section is on screen.

**Opening (tap a row).**
- `.pdf`, `.jpg`, `.png`: downloaded and opened in a new browser tab with the right type, so the browser
  shows it (PC and iPhone).
- `.heic`: on the iPhone opened the same way (Safari shows HEIC); on the PC, where Chrome and Edge can't,
  opened in OneDrive's web viewer.
- `.msg` and anything else: on the PC downloaded with its name, so it opens in Outlook (or its app); on
  the iPhone opened in OneDrive's web viewer.
- A menu on each row also offers **Download** and **Open in OneDrive** for every file.
- In Expo Go: opened in OneDrive's web viewer.

**Removing.** A row's menu → **Remove file**, with a confirm. Deletes the file in OneDrive (it goes to
the OneDrive recycle bin, so it can be restored there) and its field. Deleting a whole task or project
also deletes its `files/…` folder.

## Decided by the owner

- Real files in OneDrive, fetched on tap.
- Tasks and projects only. Types: mostly `.pdf`, `.jpg`, `.msg`, `.heic` (any type is accepted).

## My calls (owner can change)

- Folder layout `files/tasks/<id>/` and `files/projects/<id>/`, original file names kept.
- 250 MB per file; uploads in 5 MB pieces above 4 MB.
- Thumbnails only for pictures; no PDF thumbnails.
- `.heic` and `.msg` on the PC open in OneDrive's viewer or download, as no browser shows them.
- Removing a file sends it to the OneDrive recycle bin; deleting a task or project removes its files too.

## Left to the builder

- Whether OneDrive's web viewer shows `.msg` on the iPhone — test it; if not, the iPhone offers
  Download only for `.msg`.
- How the iPhone Home Screen app handles a new tab for a downloaded file — test it; fall back to
  OneDrive's viewer if it can't show it.
- Tests must use a stand-in for OneDrive; never upload test files to the owner's OneDrive.
