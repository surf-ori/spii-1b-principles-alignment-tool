# Presentation: Open Science NL, 2 December 2026

Fourteen slides (about 10 minutes) introducing the Principles Alignment Tool, based on Nida’s talking notes. Updated 27 November 2026 for the new interface, with a QR code (edu.nl/axnnx, to these slides) on the first and last slide a six-slide walk through a POSI report (the same steps as the tour in the tool, ending with saving it to Word for an NWO proposal), one slide with two extras, and one with the call's letters of intent on the research landscape.

- Open `index.html` in a browser, or online: https://surf-ori.github.io/spii-1b-principles-alignment-tool/docs/presentation/2026-12-02-osnl/
- Keys: ← → (or click) to browse, N shows the speaker notes, F full screen, P print (one slide per page, also to PDF).
- `#slide-3` in the address opens slide 3.
- PowerPoint with speaker notes: [`spii-1b-principles-alignment-tool-osnl-2026-12-02.pptx`](spii-1b-principles-alignment-tool-osnl-2026-12-02.pptx). The text is real PowerPoint text in Arial (Outfit is not on most devices; per text block the size is fitted so it wraps as on the web slide), so it stays sharp when zoomed in, also in phone viewers that shrink pictures. The screenshots and diagrams are pictures at their own resolution, the rest of each slide (colours, cards, lines) is a background picture, links are still clickable and the notes are the speaker notes. Made on 2 December 2026; rebuild it after changing the slides.
- PDF: [`spii-1b-principles-alignment-tool-osnl-2026-12-02.pdf`](spii-1b-principles-alignment-tool-osnl-2026-12-02.pdf), printed from the web slides on 3 December 2026 (14 pages, text and diagrams as vectors, screenshots at their own resolution, links clickable, no speaker notes). Rebuild it after changing the slides.
- One self-contained file (slides are 1920×1080, scaled to the window); the screenshots are the PNG files next to it (t1–t6.png, t7-word-report.png, word.png, framework.png, overview.png), the Outfit font comes from `../../../fonts/`, and the favicon from the SPII design system.

## Live demo (28 November 2026)

Slide 4 has a button **Show it live in the tool**. It opens the tool with the tour running in presentation mode
(`?tour=1&present=1&return=…#slide-11`): a larger card, a presenter clicker or the arrow keys step through it, and the
last step, *Back to the presentation*, returns to slide 11 (the extras, past the screenshots) and removes the examples the tour loaded. Press **F** again
for full screen. If the live demo is not possible, the tour is also in slides 5 to 10, right after slide 4, and as a video
(`tour.webm`, 1:42; recorded again on 30 November 2026 with the MaLDReTH research landscape and the Governance steps).

## Letters of intent on the research landscape (1 December 2026)

Slide 12 maps the 115 letters of intent of the Open Science NL call *Open Science Infrastructure 2026*
([doi.org/10.5281/zenodo.24527662](https://doi.org/10.5281/zenodo.24527662), CC BY-NC-ND 4.0) onto the 18 research
activities of the [SPII research landscape](https://surf-ori.github.io/spii-2a-landscape-researcher-journey/taxonomy/research-landscape.jsonld).
The full analysis is in [`loi/`](loi/): the circle, research activity × collaboration interest, research activity × theme,
and every letter with its activities; the data as `loi-research-landscape.json` and `.csv`. Only titles and project numbers
are quoted from the source. The mapping is AI-assisted (Claude, from each letter's title, keywords and the start of its
summary) and indicative: it is not an assessment of the proposals. Themes are keyword matches on title and keywords.
