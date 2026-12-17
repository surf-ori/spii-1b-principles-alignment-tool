# Principles Alignment Self-Assessment Tool

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.24677184.svg)](https://doi.org/10.5281/zenodo.24677184)

SPII deliverable 1B: the tool that puts [1A Values and Principles](https://surf-ori.github.io/spii-overview/) into practice. Part of the [SPII overview](https://surf-ori.github.io/spii-overview/).
This repository hosts both the tool itself and its feedback/issue tracker.

**Live: [surf-ori.github.io/spii-1b-principles-alignment-tool](https://surf-ori.github.io/spii-1b-principles-alignment-tool/)**

Map your Open Science infrastructure and align it with community principles. POSI v2.0 (the Principles of Open Scholarly Infrastructure) plus three complementary SPII principles is the default. You get an alignment summary, a radar of all principles, ideas to improve next, and reports to save as JSON, PDF or Word, or to send to the GitHub tracker. Several infrastructures sit side by side, and the overview maps them on the research landscape.

The design choices and the feedback behind them are in [`docs/interface.md`](docs/interface.md). The previous version of the tool stays available at [`old/`](https://surf-ori.github.io/spii-1b-principles-alignment-tool/old/) (`old/index.html`), with its own saved answers.

The page carries the shared SPII top bar from the [SPII design system](https://surf-ori.github.io/spii-design-system/): the menu to the other SPII deliverables, the theme choice and the floating Feedback button.

## How it works

- **Start.** With nothing saved yet, a welcome screen offers: add an infrastructure, import a report, open the framework, take the tour, or load the three examples (OpenAIRE, OpenAlex, HAL).
- **Tour.** The **?** button in the tool's bar walks you through making your POSI report in nine steps. If the tour loaded the examples, it removes them again when you finish.
- **One tab per infrastructure.** Describe the infrastructure (name, landing page, date, who assessed it, a short description) and **map it on the research landscape** by choosing the research activities it supports, each with its icon. Hover or focus an activity to see its description.
- **Research landscape.** Since 30 November 2026 the activities come from the [research landscape taxonomy of SPII 2A](https://surf-ori.github.io/spii-2a-landscape-researcher-journey/taxonomy/) (draft, SKOS JSON-LD):
  - the 12 stages of the MaLDReTH lifecycle (RDA, 2024), read since version 0.2 of the taxonomy (8 December 2026) for all research objects, not only research data, in green, with Collect, Process, Analyse and Store, the repeating cycle, in a lighter green;
  - Assessment, a thirteenth stage from the Scholarly Communication Lifecycle (Bosman&Kramer) (since version 0.3, 9 December 2026), in purple.

  Hovering a stage shows its tool classes: PRISM tool categories, the earlier SPII activities (Discover, Report, Communicate, Manage & Organise, Review, Curate, Evaluate & Monitor, Maintain) and the EOSC service classes. A saved choice of one of those earlier activities shows on the stage it now falls under.

  The tool reads the taxonomy live from 2A, so a change there shows up here. Earlier choices are converted with the taxonomy's own mapping and kept. Settings can switch back to the previous 12 activities; without the taxonomy (offline) the tool uses those.
- **Align each principle.** Principles come in sections. For POSI these are Governance, Sustainability and Insurance, plus the complementary principles (Autonomy, and the researcher-centric principles Seamless user experience and Recognition and rewards). Each principle is one compact row: code, star, title, a short question and the level buttons (low alignment, making progress, high alignment, or not applicable). Click a button or use the keys 1, 2, 3 and 0. The focus then moves to the next principle.
- **Unfold for rich guidance.** Click a principle to read what it means and what each level looks like, drawn by the SPII working group from earlier POSI self-assessments, with ideas to improve, examples of infrastructures doing it well, and a notes field. ★ marks a principle as a priority.
- **Results.** The alignment summary (overall, and per section the average of its principles), a radar of all principles (the further out, the more aligned) and **Improve next**: starred principles first, then those at the lowest level. Each chart has an embed button that gives an `<iframe>` for other pages.
- **Overview.** Key figures, the research-landscape circle (each slice a research activity; the further out, the more aligned), a scatter plot with a measure of your choice on each axis, and a sortable table.
- **Contents.** A drawer at the bottom left lists all sections and principles, with a dot per answer and ★ for priorities.
- **Alignment frameworks.** The layers button in the tool's bar opens a catalogue: **Approved** (POSI) first, then **Experimental**, then your own frameworks. Below the catalogue every field of the framework is editable, including its scale (levels with icon, colour, order, title, description and whether a level counts) and its sections and principles. The dialog's footer has Import framework, Reset, Download (JSON) and Save and use. Answers are kept per framework, so switching loses nothing.
- **Import and export.** Import takes JSON reports by drop or file choice: this tool's exports, and reports saved with the previous version. The Export menu has: Save report to GitHub tracker, Save alignment to a file (JSON), Print report / save as PDF, and Save to Word (.docx). On an infrastructure's tab it exports that one; on the overview it exports all of them.
- **The feedback round of 16 December 2026** (plan G in [spii-overview](https://github.com/surf-ori/spii-overview/tree/main/docs/plan)): the tool is the *Principles Alignment Self-Assessment Tool*, a reflective self-assessment. Its address opens the assessment itself (the Principles step of *Your infrastructure*, or the one last worked on), with an introduction to POSI first. Every principle needs a written reflection (the instruction is in the box); its scale (levels) is a switch next to *Assessment framework*, off by default for the principles and on for interoperability; a progress bar counts what is done. The summaries (stacked bars of counts, the radar) are folded below *Next step*, without percentages. No generated questions, stars or examples to load; no tour button. **Simple mode** (default) and **expert mode** (Settings): simple has Export (Save to Word, Send to share) and Settings in the bar, and the frameworks dialog shows the catalogue and a scale of colours and names; expert adds Import, the frameworks editor, more export formats and *+ Add assessment*. An infrastructure's tab has a × that closes it from the bar (its work stays; *+ Add infrastructure* lists it to open again or delete). In the Overview a service's detail is for researchers, with *Edit a copy*. A framework's *About* is plain text now (`about`; an older `aboutHtml` is shown as text).
- **One app (December 2026).** This page is SPII's one app for infrastructure providers, in two jackets: here (1B) and as SPII 3B, the [Interoperability Assessment Tool](https://surf-ori.github.io/spii-3b-toolbox-shared-tools/) (3B's `index.html` takes this page's style `#alignment-style`, markup and script `#alignment-app` and runs them with `window.ALIGNMENT_TOOL = "3b"`: its name and pictogram, and an infrastructure opens on Interoperability). The **Overview** is the [SURF EOSC Node service catalogue](https://surf-ori.github.io/eosc-services-catalog/), embedded (`app/catalogue.js` with `window.CATALOGUE.embed`; its markup, style and data stay in that repository), with your infrastructures compared below it. **+ Add infrastructure** shows the three steps for providers. The tabs are only the infrastructures opened here: added, or opened from the catalogue with "Assess this infrastructure", not every service in the catalogue. Each infrastructure has three steps, with their own sticky bar and address (`#<name>/describe`, `/principles`, `/interoperability`): **Describe** is the catalogue's form for that service (saving links the infrastructure to it: `serviceId`), **Principles** the principle frameworks (POSI+SPII by default), **Interoperability** the SPII Interoperability Guidelines (the file is 3B's) with *Run the automatic checks* (3B's `checker.js`, loaded when needed). The framework follows the step (`activeFw` for the principles, `activeFw3b` for interoperability); all answers stay in one store, each framework's apart. "Export the summary" in the step bar gives the joint summary of all three steps. Since the UX round of 16 December: each step ends with a *Next step* button (in Describe: *Save and go to the next step*); the assessment steps show the landing page, description and landscape of the Describe step and write changes back to it (this browser's own copy of the service), while *Assessment date* and *Filled in by* belong to the assessment; the *Assessment framework* is fixed per step, and *+ Add assessment* in the step bar opens the frameworks dialog to add an assessment with another framework (FAIR, GORC, CARE, …) as a step of its own (`inf.assessments`, address `#<name>/assessment-<id>`), removable with its ×; a principle's *What to do* (`improvementAction`, as in the interoperability guidelines) shows when it is unfolded. Round 2 (16 December): **Export** in the bar is one button: in an infrastructure that is a catalogue service it saves the joint summary (its description and every assessment; Word, PDF, Markdown or JSON), elsewhere 1B's own reports (in the Overview of all infrastructures); *Run the automatic checks* asks SPII 3B's checks API first (`https://services.eosc.nl/api/check`, F1; for a test `?checks=http://localhost:…/api/check`, localhost only) and runs the checks in the browser when it cannot be reached; the Interoperability step of a catalogue service starts from the answers of 3B's weekly check (`weeklyFill`, once, a person's answers stay); a completed step is an **achievement** (shown briefly, kept in `inf.achieved`, and a badge on the service's card in the catalogue); the last step's **Finish** goes back to the service's detail in the catalogue, with confetti when every step is complete and a dialog to save the summary and to propose the description with its principles alignment for review in the catalogue. The 1B and 3B addresses are the two entrances; the old links still work (`#report=` opens Principles, `#check=` Interoperability).
- **Saved as you work.** Everything is kept in this browser only (`localStorage`, key `spii-alignment-poc.v1`). Settings (the cog) can hide the short questions and the chosen level's description, load the examples, or remove everything.

## Frameworks

Each framework is a JSON file under [`data/frameworks/`](https://github.com/surf-ori/spii-1b-principles-alignment-tool/tree/main/data/frameworks/). Edit a file to change principles, criteria or copy; no code change is needed. Each file has a descriptive `title` (for example "FAIR v1.0 – Findable, Accessible, Interoperable, Reusable") and a `shortName`. Where space is short, the tool shows only the part of the title before the dash.

**Approved**

- **POSI v2.0 – Principles of Open Scholarly Infrastructure** ([`posi-v2.0.json`](data/frameworks/posi-v2.0.json)). The 20 [POSI](https://openscholarlyinfrastructure.org/) principles across Governance, Sustainability and Insurance, plus the three complementary SPII principles as the section "Complementary principles": 23 principles. On 1 October 2026, SPII's values and principles working group chose POSI v2.0 as the official framework.

**Experimental** (in the catalogue, not approved)

- **GORC v1.1 – Global Open Research Commons International Model** ([`gorc-v1.1.json`](data/frameworks/gorc-v1.1.json)). 55 principles adapting the Research Data Alliance's [GORC International Model 1.1](https://doi.org/10.15497/RDA00119) (2024), across its ten essential elements.
- **FAIR v1.0 – Findable, Accessible, Interoperable, Reusable** ([`fair-v1.0.json`](data/frameworks/fair-v1.0.json)). The 15 [FAIR Guiding Principles](https://www.gofair.foundation/fair-principles) (Wilkinson et al., 2016), for data and metadata.
- **BD v1.0 – Barcelona Declaration on Open Research Information** ([`bd-v1.0.json`](data/frameworks/bd-v1.0.json)). 8 principles adapting the four commitments of the [Barcelona Declaration](https://www.barcelona-declaration.org) (2024).
- **OSR v0.1 – Open Science Resilience model (Bosman & Sondervan)** ([`osr-v0.1.json`](data/frameworks/osr-v0.1.json)). 25 principles adapting Jeroen Bosman and Jeroen Sondervan's [open science resilience model](https://upstream.force11.org/the-resilience-of-open-science-in-times-of-crisis/): five areas of concern, each across five resilience types.
- **7GPRI v1.0 – Seven Guiding Principles for Open Research Information** ([`7gpri-v1.0.json`](data/frameworks/7gpri-v1.0.json)). 7 principles adapting the Dutch Taskforce on Responsible Management of Research Information and Data's [Seven Guiding Principles](https://www.universiteitenvannederland.nl/files/documenten/Nieuwsberichten/Guiding%20Principles%20on%20Management%20of%20Research%20Information%20and%20Data_11May.pdf) (2022).
- **CARE v1.0 – Collective Benefit, Authority to Control, Responsibility, Ethics** ([`care-v1.0.json`](data/frameworks/care-v1.0.json)). 12 sub-principles adapting the [CARE Principles for Indigenous Data Governance](https://www.gida-global.org/careprinciples) (2019; [Carroll et al., 2020](https://doi.org/10.5334/dsj-2020-043)).
- **FOREST v2.0 – Framework for Values-Driven Scholarly Communication** ([`forest-v2.0.json`](data/frameworks/forest-v2.0.json)). 96 indicators under 23 principles and six values, from the [FOREST Framework](https://doi.org/10.5281/zenodo.6557302) (Lippincott & Skinner, Educopia Institute, 2022, CC BY 4.0), with FOREST's own four-step progress scale.
- **CRIS Tender v0.1 – CRIS with repository function, from a European tender** ([`cris-tender-v0.1.json`](data/frameworks/cris-tender-v0.1.json)). 138 principles in 15 sections for assessing CRIS solutions, based on Maastricht University's public 2026 tender ([Mercell](https://app.mercell.com/tender/1548230057/Current-Research-Information-System-(CRIS)-with-repository-function)). Principles carry the tender's question numbers. Drafted with AI assistance and pending review. The tender's points and knock-out questions (the `scoring` block) are only applied in the [previous version](https://surf-ori.github.io/spii-1b-principles-alignment-tool/old/?framework=data/frameworks/cris-tender-v0.1.json&report=data/examples/moris-broccoli-cris-tender-assessment-2026.json#cris-tender); this interface uses the regular levels.

**Not in the catalogue.** The earlier SPII frameworks, SPII v0.1, SPII Alignment v0.3 and POSI+SPII merged v0.5, were mapped to POSI and its complementary principles. Their files stay in `data/frameworks/` and can be loaded with `?framework=` (see below).

## Examples

[`data/examples/`](https://github.com/surf-ori/spii-1b-principles-alignment-tool/tree/main/data/examples/) has three POSI reports based on published self-assessments (OpenAIRE, OpenAlex, HAL+/CCSD). Load them from the welcome screen or Settings. Their research activities are a demo choice, not part of the published reports. It also has a concept example for the CRIS Tender framework (MORIS+ with BROCCOLI): an illustration for discussion, drafted with AI assistance and pending review.

## Links

The tool reads a few parameters from its address. All of them work on GitHub Pages or any http(s) server, not on a `file://` page.

| Link | What it does |
| --- | --- |
| `?report=<url>` | Loads a saved report (this tool's or the previous version's) and opens it in its own tab. The URL can be relative (`data/examples/…json`) or absolute (any server that allows cross-origin requests, such as `raw.githubusercontent.com`). A report that is already there is opened, not added again. |
| `?framework=<url>` | Loads a framework file, adds it to the catalogue and makes it the active one. If you have your own version with the same id, the tool asks before replacing it. |
| `?framework=<url>&report=<url>` | Both: the framework first, then the report. |
| `…#<framework id>` | With `?report=`: opens the report in that framework, e.g. `#posi` (the form older links used). |
| `#<infrastructure>` | Opens that infrastructure's tab, e.g. `#openaire`. The address follows the open tab, so you can share or bookmark it. |
| `?tour=1` | Starts the tour. Add `&present=1` for a projector (larger, clicker and arrow keys) and `&return=<address on this site>` to go back there at the end, as the presentation does. |
| `?embed=<chart>#d=<data>` | Shows one chart from a snapshot carried in the link (made with a chart's embed button); add `&info=1` for the details. Never saves. |

After `?report=` or `?framework=` has loaded, the tool removes the parameter from the address, so reloading the page does not load it twice. A file that cannot be loaded gives a message, and the tool opens as usual.

Examples:
[the OpenAIRE report](https://surf-ori.github.io/spii-1b-principles-alignment-tool/?report=data/examples/openaire-posi-assessment-report-2026.json#posi),
[the FAIR framework](https://surf-ori.github.io/spii-1b-principles-alignment-tool/?framework=data/frameworks/fair-v1.0.json).

## Presentation

Slides for Open Science NL (2 December 2026), with speaker notes:
[docs/presentation/2026-12-02-osnl/](https://surf-ori.github.io/spii-1b-principles-alignment-tool/docs/presentation/2026-12-02-osnl/)
(arrow keys to browse, N for notes, P to print or save as PDF).

## Running it yourself

GitHub Pages serves the tool from this repo's `main` branch; there is no build or deploy step. To run it locally, serve the folder with any static file server (for example `python3 -m http.server`) and open it over http. Opening `index.html` as a `file://` page does not work: the frameworks are loaded with `fetch()`, which browsers block there, and the page says so.

Tests: `node test-app.mjs` (add `--ui` for the browser tests, which need Playwright). The [tests workflow](.github/workflows/test.yml) runs both on every push and pull request, with the design system and SPII 2A checked out next to this repository.

## Feedback

This repository is also SPII deliverable 1B's feedback and issue tracker.
Open an issue to propose a correction, flag a gap, or suggest an
addition, using the feedback template (name, organisation, role, and
"representing infrastructure"), also reachable from the floating **Feedback**
button at the bottom right of every SPII page. If you tried the tool as a tester, the same form asks
about usability (navigation, layout, defining your own scale, exporting and
importing a report) and content (clarity and level of detail of the
principles, guidance or examples that would help, missing principles). See the ["Way of
working"](https://surf-ori.github.io/spii-overview/#way-of-working)
section on the SPII overview for how a curator reviews issues and records
the outcome (accepted, rejected, or already covered) directly on the
issue.

### Saving an assessment report

The Export menu's "Save report to GitHub tracker" downloads your report as JSON and opens a new issue on this repository, with the infrastructure, framework, date and alignment filled in. Drag the downloaded file into the issue to attach it. You can also propose the file as a pull request under [`data/reports/`](https://github.com/surf-ori/spii-1b-principles-alignment-tool/tree/main/data/reports/) (GitHub forks the repository for you if you lack write access); [`data/reports/README.md`](data/reports/README.md) has the filename convention.

Either way, the report (including any name, description or notes you entered) becomes **public** once you submit it. A curator reviews submissions the same way as other feedback; reports are added to the examples and the shared map of infrastructures on the landscape.

## How to cite

Cite all versions with the concept DOI [doi.org/10.5281/zenodo.24677184](https://doi.org/10.5281/zenodo.24677184); it always resolves to the latest release. [`CITATION.cff`](CITATION.cff) has the full metadata (with ORCID and ROR identifiers), which GitHub's "Cite this repository" button uses.

## License

Licensed under the [EUPL-1.2](LICENSE).

Copyright © 2026 the creator and contributors listed under [Acknowledgements](#acknowledgements).

## Acknowledgements

Created by Maurice Vanderfeesten ([ORCID](https://orcid.org/0000-0001-6397-4759)), [SURF](https://ror.org/009vhk114).

Contributors:
- Sander Bosch ([ORCID](https://orcid.org/0000-0001-6845-0911)), [Vrije Universiteit Amsterdam](https://ror.org/008xxew50)
- Till Bey ([ORCID](https://orcid.org/0000-0001-7509-9875)), [SURF](https://ror.org/009vhk114)
- Nida Siddiqui, [Delft University of Technology](https://ror.org/02e2c7k09)
- Kevin Ike ([ORCID](https://orcid.org/0000-0003-2544-9341)), [SURF](https://ror.org/009vhk114)
- Ben Stokmans ([ORCID](https://orcid.org/0009-0007-7022-7795)), [SURF](https://ror.org/009vhk114)

With thanks to everyone in the koppelvlakken (interfaces) consultation and the SPII working group who gave feedback.

The research landscape circle uses the [SPII 2A taxonomy](https://surf-ori.github.io/spii-2a-landscape-researcher-journey/taxonomy/), with thanks to Maurits van der Graaf (SPII landscape model), Rory Macneil ([ORCID](https://orcid.org/0000-0002-8429-096X); MaLDReTH, PRISM and GORC), Louise Bezuidenhout ([ORCID](https://orcid.org/0000-0003-4328-3963); who pointed us to the open science practices of Bosman, Kramer and colleagues), and Jeroen Bosman ([ORCID](https://orcid.org/0000-0001-5796-2727)) and Bianca Kramer ([ORCID](https://orcid.org/0000-0002-5965-6560)), whose openly licensed work on research workflows is used in it.

The code of this tool was written with AI assistance (Claude Code); its content and behaviour were reviewed and tested by the creator and contributors, unless stated otherwise.

## Credits

Styling is provided by [Oat](https://oat.ink), layered with color and font
tokens matching the [SPII overview](https://surf-ori.github.io/spii-overview/) page (Outfit and
IBM Plex Mono, self-hosted under `fonts/`).
The logo (the 1B hexagon) and the favicon come from the [SPII design system](https://surf-ori.github.io/spii-design-system/).
