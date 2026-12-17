<h1 align="center">Annotator Plus</h1>

<p align="center">An Obsidian-native annotation system based on <a href="https://github.com/RyotaUshio/obsidian-pdf-plus">RyotaUshio/obsidian-pdf-plus</a>, inspired by <a href="https://github.com/elias-sundqvist/obsidian-annotator">elias-sundqvist/obsidian-annotator</a>.</p>

## The idea

I annotate books and papers in Obsidian, and I tried the two plugins built for that.

[PDF++](https://github.com/RyotaUshio/obsidian-pdf-plus) is the most polished and Obsidian-native way to annotate a PDF. It uses Obsidian's own viewer, and an annotation is just a markdown link to your selection. But every annotation is a copy-and-paste: you select, copy the block, go to your note, and paste it.

[Annotator](https://github.com/elias-sundqvist/obsidian-annotator) automates that part: a note declares which file it annotates, and the annotations end up there. I loved that idea, but it uses its own viewer, and a note can point at only one file.

Annotator Plus is PDF++ with that one idea added and everything else cut down to the essentials. A note that links a PDF in its `up` property (or any property you choose) gets the annotations you make in that PDF, and it can link as many files as it likes.

## How it works

1. Open a PDF. The toolbar shows your colors; pick one.
2. Select some text, then right-click it (or long-press it with a finger).
3. Pick **Annotate**. The passage is added under `## Annotations` in every note that links the PDF in its `up` property (a single link or a list; the property name is a setting), and it shows up highlighted in the PDF in that color. You don't need to open the note.

The menu has only three items:

- **Annotate** adds the selection in the color picked in the toolbar. With nothing selected, it becomes **Annotate region** (see below).
- **Target notes** opens a submenu that lists the notes the annotation will go to. The names stay in the submenu, so the menu keeps the same width.
- **Copy text** copies the plain text.

If no note links the PDF, **Annotate** copies the block to the clipboard instead. A note never gets the same passage twice. A note that is open in the editor is edited through the editor, so your unsaved text and undo history are kept. With a finger (on Android or a touch screen laptop), a long press on text only selects it, so you can adjust it with the handles. A long press on the selected text then opens the same menu with larger items. A long press where there is no text, such as the margin, opens **Annotate region** when nothing is selected. On Android this replaces the system's Copy/Share bar. On iOS, which has no long-press event for pages, the menu opens by itself once you let go of the selection handles.

### Scanned pages and figures

Some pages have no text to select: scanned books, figures, formulas. For those, right-click (or long-press) where nothing is selected and pick **Annotate region**, or run the **Annotate region** command. Then drag a box over the part you want, like a screenshot tool, with a mouse or a finger. Esc, or a tap without dragging, cancels.

The block gets a link to the region and an embed of it:

```markdown
> [!PDF|red] [[Book.pdf#page=12&rect=56,385,392,568&color=red|Book, p.12]]
> ![[Book.pdf#page=12&rect=56,385,392,568]]
```

The embed shows that part of the page as an image. No image file is created: it's drawn from the PDF each time, so it stays sharp and your attachments folder stays clean. In the PDF, the region gets a dashed box in its color.

## Settings

There are four:

- **Property:** the frontmatter property that links a note to its PDF. The default is `up`. A single link or a list both work, and you can give several names separated by commas.
- **Annotation template:** the block that is added for each annotation. The default is a callout, `> [!PDF|{{color}}] {{linkWithDisplay}}` followed by `> {{text}}`.
- **Heading:** the section the annotations go under. The default is `## Annotations`. It's created at the end of the note if it's missing.
- **Default color:** the color selected in the toolbar when you open a PDF.

The parts of PDF++ that make annotating work are kept, with their default behavior: the highlights of your annotations in the PDF (right-click one to change its color), hover previews, opening a link at the passage it points to, and the viewer commands (outline, thumbnails, zoom, fit, go to page). Everything else is removed, including vim mode, page and outline editing, writing into the PDF file, citations, dummy files, Dataview support, and auto-copy/paste. If you need those, use PDF++.

## Not a replacement

This fork isn't meant to replace either plugin, and it isn't going to be contributed back. PDF++ and Annotator are both great at what they do. I just had specific use cases they don't cover, so I made a version that fits the way I work. Annotator Plus patches the same parts of Obsidian as PDF++, so don't enable both at once.

## Credits and support

All the hard work here is theirs. If you find this useful, please support the original authors.

**[PDF++](https://github.com/RyotaUshio/obsidian-pdf-plus)** by [Ryota Ushio](https://github.com/RyotaUshio). This fork is built on it.

<a href="https://github.com/sponsors/RyotaUshio" target="_blank"><img src="https://img.shields.io/static/v1?label=Sponsor&message=%E2%9D%A4&logo=GitHub&color=%23fe8e86" alt="GitHub Sponsors" style="width: 180px; height:auto;"></a>
<a href="https://www.buymeacoffee.com/ryotaushio" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" style="width: 180px; height:auto;"></a>
<a href="https://ko-fi.com/ryotaushio" target="_blank"><img src="https://storage.ko-fi.com/cdn/kofi2.png?v=3" alt="Ko-fi" style="width: 180px; height:auto;"></a>

**[Annotator](https://github.com/elias-sundqvist/obsidian-annotator)** by [Elias Sundqvist](https://github.com/elias-sundqvist). The note-to-file annotation idea comes from here.

<a href="https://github.com/sponsors/elias-sundqvist" target="_blank"><img src="https://img.shields.io/static/v1?label=Sponsor&message=%E2%9D%A4&logo=GitHub&color=%23fe8e86" alt="GitHub Sponsors" style="width: 180px; height:auto;"></a>
<a href="https://www.paypal.com/donate/?hosted_button_id=C5MBC9YBWTYEC" target="_blank">Donate via PayPal</a>

Best regards and best wishes to both projects and their maintainers.

## License

MIT, like PDF++. The original copyright notice is kept in [LICENSE](LICENSE), and bundled third-party licenses are in [THIRD_PARTY_LICENSES](THIRD_PARTY_LICENSES).
