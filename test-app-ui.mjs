// Browser tests for test-app.mjs --ui. Serves the repo over http and drives Chromium via Playwright.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const MIME = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".css": "text/css", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png" };

function serve(root) {
    return new Promise((resolve) => {
        const server = http.createServer((req, res) => {
            const rel = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/^\/+/, "") || "index.html";
            const file = path.join(root, rel);
            if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end("not found"); }
            res.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
            res.end(fs.readFileSync(file));
        }).listen(0, () => resolve(server));
    });
}

export default async function ({ check, ROOT }) {
    const { chromium } = await import(process.env.PW_MODULE || "playwright");
    const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {});
    const server = await serve(ROOT);
    const base = "http://localhost:" + server.address().port + "/";
    const ignorable = (e) => /net::|ERR_/.test(e);

    // The shared SPII top bar (spii-nav.js, spii.css) comes from the design system's GitHub Pages site;
    // tests serve it from a local clone next to this repo (SPII_DS_DIR to override), or leave it out.
    const DS_DIR = process.env.SPII_DS_DIR || path.join(ROOT, "..", "spii-design-system");
    const HAVE_DS = fs.existsSync(path.join(DS_DIR, "spii-nav.js"));
    // The research landscape taxonomy comes from SPII 2A's GitHub Pages site; tests serve it from a local clone
    // next to this repo (SPII_2A_DIR to override), or leave it out (the tool then uses the previous activities).
    const A2_DIR = process.env.SPII_2A_DIR || path.join(ROOT, "..", "spii-2a-landscape-researcher-journey");
    const HAVE_2A = fs.existsSync(path.join(A2_DIR, "taxonomy", "research-landscape.jsonld"));
    // The one app (December 2026) embeds the service catalogue (eosc-services-catalog) and assesses interoperability
    // with 3B's framework and checks: served from sibling clones too (SPII_CAT_DIR, SPII_3B_DIR), or left out.
    const SIBLINGS = { "eosc-services-catalog": process.env.SPII_CAT_DIR || path.join(ROOT, "..", "eosc-services-catalog"),
        "spii-3b-toolbox-shared-tools": process.env.SPII_3B_DIR || path.join(ROOT, "..", "spii-3b-toolbox-shared-tools") };
    async function routeDS(ctx, withDS = true) {
        await ctx.route(/services\.eosc\.nl\//, (r) => r.abort());
        await ctx.route(/surf-ori\.github\.io\/(eosc-services-catalog|spii-3b-toolbox-shared-tools)\//, (r) => {
            const u = new URL(r.request().url()), repo = u.pathname.split("/")[1], dir = SIBLINGS[repo];
            const file = path.join(dir, u.pathname.replace("/" + repo + "/", ""));
            if (!withDS || !file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return r.abort();
            return r.fulfill({ status: 200, contentType: MIME[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
        });
        await ctx.route(/surf-ori\.github\.io\/spii-2a-landscape-researcher-journey\//, (r) => {
            const file = path.join(A2_DIR, new URL(r.request().url()).pathname.replace(/^\/spii-2a-landscape-researcher-journey\//, ""));
            if (!withDS || !file.startsWith(A2_DIR) || !fs.existsSync(file)) return r.abort();
            return r.fulfill({ status: 200, contentType: file.endsWith(".jsonld") ? "application/ld+json" : MIME[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
        });
        await ctx.route(/surf-ori\.github\.io\/spii-design-system\//, (r) => {
            const file = path.join(DS_DIR, new URL(r.request().url()).pathname.replace(/^\/spii-design-system\//, ""));
            if (!withDS || !file.startsWith(DS_DIR) || !fs.existsSync(file)) return r.abort();
            return r.fulfill({ status: 200, contentType: MIME[path.extname(file)] || "application/octet-stream", body: fs.readFileSync(file) });
        });
    }

    // The three example reports, through expert mode's Import (the tool no longer offers them as a button, December 2026)
    const EXAMPLES = ["openaire-posi-assessment-report-2026.json", "openalex-posi-assessment-report-2026.json", "hal-posi-assessment-report-2024.json"].map((f) => path.join(ROOT, "data", "examples", f));
    async function expertMode(page, on = true) {
        await page.click("#btn-settings"); if (on) await page.check("#st-expert"); else await page.uncheck("#st-expert");
        await page.keyboard.press("Escape"); await page.waitForTimeout(100);
    }
    async function loadExamples(page) {
        if (!(await page.locator("#btn-import").isVisible())) await expertMode(page);
        await page.click("#btn-import"); await page.setInputFiles("#drop-input", EXAMPLES);
        await page.waitForFunction(() => !document.querySelector("#dlg-import").open);
        await page.locator(".tab", { hasText: "OpenAIRE" }).first().waitFor();
    }
    // Opens the page in a fresh context (fresh localStorage); returns { page, errors, ctx }.
    // `others`: start with "Show other alignment frameworks" on (most tests need the picker); `ds`: load the SPII top bar.
    async function open(url = "old/index.html", width = 1280, height = 900, { others = true, ds = true, scheme, ready = "#app > *" } = {}) {
        const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true, colorScheme: scheme });
        await routeDS(ctx, ds);
        if (others) await ctx.addInitScript(() => { if (!localStorage.getItem("spii-principles-tool.prefs.v1")) localStorage.setItem("spii-principles-tool.prefs.v1", JSON.stringify({ showOtherFrameworks: true })); });
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push("pageerror: " + e.message + (process.env.STACK ? e.stack : "")));
        page.on("console", (m) => { if (m.type() === "error" && !ignorable(m.text())) errors.push("console: " + m.text()); });
        await page.route(/unpkg\.com|html2canvas/, (r) => r.abort());
        await page.goto(base + url, { waitUntil: "load" });
        await page.waitForSelector(ready);
        return { page, errors, ctx };
    }

    // A dialog's "close" event (which switches its toggle off) fires asynchronously: wait for it.
    const closed = (page, dialog) =>
        page.waitForFunction((d) => !document.getElementById(d).open, dialog, { timeout: 3000 }).then(() => true, () => false);
    const closedAndOff = (page, dialog, toggle) =>
        page.waitForFunction(([d, t]) => !document.getElementById(d).open && !document.getElementById(t).checked, [dialog, toggle], { timeout: 3000 }).then(() => true, () => false);

    try {
        {
            const { page, errors, ctx } = await open();
            check("page loads and renders the intro", /Self-assess how your Open Science infrastructure/.test(await page.locator("#app").innerText()));
            check("no console or page errors on load", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        // ---- UI tests per task are added below ----
        {
            // POSI: adoption scale, intro accordion, complementary principles
            const { page, errors, ctx } = await open("old/index.html#posi");
            const panel = page.locator('.framework-panel:visible');
            const first = panel.locator('details[id^="principle-posi-"]').first();
            await first.locator("summary").click();
            const labels = await first.locator(".status-label").allInnerTexts();
            check("POSI cards: Low alignment / Making progress / High alignment (+ Not applicable)", labels.join() === "Low alignment,Making progress,High alignment,Not applicable", labels.join());
            const detailsTitles = await panel.locator("#framework-posi > details > summary").allInnerTexts();
            check("About POSI is the only accordion above the principles, open, highlighted", detailsTitles.join("|") === "About POSI" && (await panel.locator("#framework-posi > details.framework-about").evaluate((d) => d.open && getComputedStyle(d).backgroundColor !== "rgba(0, 0, 0, 0)")), detailsTitles.join("|"));
            check("About POSI has no approved paragraph", !/Approved assessment framework/.test(await panel.locator("#framework-posi > details").first().innerText()));
            check("SPII intro accordion sits on top of the page, outside POSI", (await page.locator("#intro-section details.spii-intro > summary").innerText()).trim() === "Introduction to the Strategic Plan for Integrated Infrastructure");
            check("23 principle accordions", (await panel.locator('details[id^="principle-posi-"]').count()) === 23);
            const aut = panel.locator("#principle-posi-autonomy");
            await aut.locator("summary").click();
            check("Autonomy text links to the DAAF", (await aut.locator('a[href="https://utrechtuniversity.github.io/digital-autonomy-assessment-tool/"]').count()) === 2);
            check("cards show the criteria from SPII v0.1", /Data, infrastructure control, and critical decisions remain/.test(await aut.innerText()));
            await first.locator('.status-card[data-status="high-adoption"]').click();
            const heading = (await panel.locator('[id^="summary-heading-posi"]').first().innerText()).trim();
            check("one High alignment answer gives 100% average score", heading === "Alignment summary: 100%", heading);
            check("the status chip colours follow the level", (await first.locator('.status-card[data-status="high-adoption"]').evaluate((el) => getComputedStyle(el).getPropertyValue("--status-accent"))).trim() !== "");
            check("no console or page errors (POSI)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Layout: intro, infrastructure accordion, selected framework; dropdown + sidebar accordions
            const { page, errors, ctx } = await open("old/index.html");
            check("no tab strip", (await page.locator('[role="tab"], [role="tablist"]').count()) === 0);
            const groups = await page.$$eval("#framework-select optgroup", (gs) => gs.map((g) => [g.label, [...g.querySelectorAll("option")].map((o) => o.value)]));
            check("dropdown groups: Default / Other alignment frameworks", groups.length === 2 && groups[0][0] === "Default" && groups[0][1].join() === "posi" && groups[1][0] === "Other alignment frameworks", JSON.stringify(groups));
            check("other assessments order", groups[1] && groups[1][1].join() === "gorc,fair,bd,osr,7gpri,care,forest", groups[1] && groups[1][1].join());
            check("POSI is selected by default", (await page.inputValue("#framework-select")) === "posi");
            check("option label shows the scored count", /^POSI v2\.0 \(0\/23 scored\)$/.test(await page.locator('#framework-select option[value="posi"]').innerText()));
            const order = await page.$$eval("#app > *", (els) => els.map((e) => e.id || e.tagName.toLowerCase()));
            check("main page: intro, infra description, selected framework", order.join() === "intro-section,infra-description-section,framework-section", order.join());
            check("infra description is an open accordion", await page.$eval("#infra-description-section", (e) => e.tagName === "DETAILS" && e.open));
            check("sidebar starts with a link to the infrastructure description", (await page.locator("#sidebar-sections li").first().innerText()).trim() === "OS Infrastructure Description");
            await page.fill("#infra-name", "Test infra");
            check("infra description fields work", (await page.inputValue("#infra-name")) === "Test infra");
            check("8 framework panels, only POSI visible", (await page.locator(".framework-panel").count()) === 8 && (await page.locator(".framework-panel:visible").count()) === 1 && (await page.locator("#framework-panel-posi:visible").count()) === 1);
            check("sidebar shows POSI's 4 section accordions", (await page.locator("#sidebar-sections details").count()) === 4);
            check("sidebar principles carry status icons", (await page.locator("#sidebar-sections .nav-status-icon").count()) === 23);
            await page.click('#sidebar-sections a[href="#principle-posi-autonomy"]');
            check("sidebar link opens its principle", await page.$eval("#principle-posi-autonomy", (e) => e.open));
            await page.selectOption("#framework-select", "forest");
            check("selecting FOREST shows its panel only", (await page.locator(".framework-panel:visible").count()) === 1 && (await page.locator("#framework-panel-forest:visible").count()) === 1);
            check("sidebar rebuilt for FOREST (6 sections)", (await page.locator("#sidebar-sections details").count()) === 6);
            check("hash follows the selection", (await page.evaluate(() => location.hash)) === "#forest");
            check("option label updates", /\(0\/96 scored\)$/.test(await page.locator('#framework-select option[value="forest"]').innerText()));
            const banner = await page.locator("#framework-panel-forest [role=alert]").first().innerText();
            check("experimental banner", /^Experimental/.test(banner), banner);
            const optionTexts = await page.$$eval("#framework-select option", (os) => os.map((o) => o.textContent));
            check("no 'draft' in the dropdown", !optionTexts.some((t) => /draft/i.test(t)), optionTexts.join("|"));
            check("experimental suffix present", optionTexts.filter((t) => /\(experimental\)/.test(t)).length >= 7, optionTexts.join("|"));
            check("no console or page errors (layout)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            const { page, ctx } = await open("old/index.html#gorc");
            check("#gorc selects GORC", (await page.inputValue("#framework-select")) === "gorc" && (await page.locator("#framework-panel-gorc:visible").count()) === 1);
            await page.evaluate(() => { location.hash = "#fair"; });
            await page.waitForTimeout(200);
            check("hashchange selects FAIR", (await page.inputValue("#framework-select")) === "fair");
            await ctx.close();
        }
        {
            const { page, ctx } = await open("old/index.html?framework=data/frameworks/cris-tender-v0.1.json#cris-tender");
            await page.waitForTimeout(800);
            check("runtime-loaded framework opens from the hash and lands under Other", (await page.inputValue("#framework-select")) === "cris-tender" && (await page.locator('optgroup[label="Other alignment frameworks"] option[value="cris-tender"]').count()) === 1);
            await ctx.close();
        }
        for (const width of [412, 375, 320]) {
            const { page, ctx } = await open("old/index.html#forest", width, 800);
            const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
            check("no horizontal overflow at " + width + "px", sw <= iw, sw + "/" + iw);
            await ctx.close();
        }
        {
            // Settings button, the Settings dialog and the badge overlay
            const { page, errors, ctx } = await open("old/index.html");
            check("Settings button with a cog icon", (await page.locator("#sidebar-footer #settings-btn svg path").evaluate((p) => p.getAttribute("d").length > 400)) && /Settings/.test(await page.locator("#settings-btn").innerText()));
            check("no theme toggle in the sidebar any more", (await page.locator('#sidebar-footer [role="radiogroup"], #sidebar-footer input').count()) === 0);
            await page.locator("#framework-panel-posi details[id^=principle-posi-]").first().locator("summary").click();
            await page.locator("#framework-panel-posi .status-card[data-status='making-progress']").first().click();
            await page.click("#settings-btn");
            check("Settings opens a dialog", await page.$eval("#settings-dialog", (d) => d.open));
            const switches = await page.$$eval('#settings-dialog input[role="switch"]', (els) => els.map((e) => e.closest("label").innerText.trim()));
            check("switches: Show other alignment frameworks, Show badge (experimental)", switches.join("|") === "Show other alignment frameworks|Show badge (experimental)", switches.join("|"));
            check("Start a new alignment sits in Settings", (await page.locator("#settings-dialog .start-new").count()) === 1);
            await page.check("#toggle-badge");
            check("badge switch closes Settings and opens the badge overlay", (await page.$eval("#badge-dialog", (d) => d.open)) && !(await page.$eval("#settings-dialog", (d) => d.open)));
            check("overlay holds the badge and its buttons", (await page.locator("#badge-dialog #badge-preview svg").count()) === 1 && (await page.locator("#badge-dialog button", { hasText: /Download badge \(SVG\)|Download badge \(PNG\)|Embed badge/ }).count()) === 3);
            check("badge shows the score (50%)", /50%/.test(await page.locator("#badge-dialog #badge-preview").innerText()));
            const [download] = await Promise.all([page.waitForEvent("download"), page.click("#badge-dialog >> text=Download badge (SVG)")]);
            check("SVG download works", download.suggestedFilename() === "badge.svg");
            await page.keyboard.press("Escape");
            check("Escape closes the overlay and flips the switch off", await closedAndOff(page, "badge-dialog", "toggle-badge"));
            await page.click("#settings-btn");
            await page.check("#toggle-badge");
            await page.click("#badge-dialog footer >> text=Close");
            check("Close button also flips the switch off", await closedAndOff(page, "badge-dialog", "toggle-badge"));
            check("no console or page errors (badge)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Show other alignment frameworks: off by default, POSI only
            const { page, errors, ctx } = await open("old/index.html", 1280, 900, { others: false });
            check("by default only POSI: the framework picker is hidden", await page.locator("#framework-picker").isHidden());
            await page.click("#settings-btn");
            check("the switch is off by default", !(await page.isChecked("#toggle-other-frameworks")));
            await page.check("#toggle-other-frameworks");
            check("switching it on shows the picker", await page.locator("#framework-picker").isVisible());
            check("the choice is stored", JSON.parse(await page.evaluate(() => localStorage.getItem("spii-principles-tool.prefs.v1"))).showOtherFrameworks === true);
            await page.keyboard.press("Escape");
            await page.reload();
            await page.waitForSelector("#app > *");
            check("and survives a reload", await page.locator("#framework-picker").isVisible());
            check("scale button above the principles", (await page.locator("#framework-panel-posi .customize-scale-btn").innerText()).trim() === "Customize and define your own alignment scale");
            check("no console or page errors (other frameworks)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
            const g = await open("old/index.html#gorc", 1280, 900, { others: false });
            check("a link to another framework still opens it, with the picker to go back", (await g.page.locator("#framework-panel-gorc:visible").count()) === 1 && (await g.page.locator("#framework-picker").isVisible()));
            await g.ctx.close();
        }
        {
            // Alignment level descriptions above the POSI principles
            const { page, errors, ctx } = await open("old/index.html");
            const first = page.locator("#principle-posi-coverage");
            await first.locator("summary").click();
            const sw = page.locator("#toggle-descriptions-posi");
            check("switch 'Show alignment level descriptions' sits next to the scale button, off by default", (await sw.count()) === 1 && !(await sw.isChecked()) && /Show alignment level descriptions/.test(await page.locator("#framework-panel-posi .framework-tools").innerText()));
            check("with a work-in-progress note", /Work in progress/.test(await page.locator("#framework-panel-posi .descriptions-note").innerText()));
            check("descriptions hidden while off", (await first.locator(".status-guidance").first().isHidden()) && (await first.locator(".principle-guidance").isHidden()));
            await sw.check();
            const texts = await first.locator(".status-guidance").allInnerTexts();
            check("switched on: a description on each level card", texts.length === 3 && /limited evidence/.test(texts[0]) && /broad reach and demonstrable evidence/.test(texts[2]), texts.join(" | "));
            check("plus ideas to improve and examples", /Ideas on how to improve adoption/.test(await first.locator(".principle-guidance").innerText()) && /ROR/.test(await first.locator(".principle-guidance").innerText()));
            check("principles without descriptions stay as they were", (await page.locator("#principle-posi-autonomy .status-guidance, #principle-posi-autonomy .principle-guidance").count()) === 0);
            await page.reload();
            await page.waitForSelector("#app > *");
            check("the choice survives a reload", await page.locator("#toggle-descriptions-posi").isChecked());
            // a custom scale switches them off
            await page.click(".framework-panel:not([hidden]) .customize-scale-btn");
            await page.click("#scales-dialog .scale-add, #scales-dialog button:has-text('Add option')");
            await page.locator("#scales-dialog .scale-row").last().locator(".scale-title").fill("Extra");
            page.once("dialog", (d) => d.accept());
            await page.click("#scales-dialog-footer button:has-text('Save')");
            await page.waitForFunction(() => !document.getElementById("scales-dialog").open);
            check("with a custom scale the switch is off and disabled, and says why", (await page.locator("#toggle-descriptions-posi").isDisabled()) && !(await page.locator("#toggle-descriptions-posi").isChecked()) && /your own scale/.test(await page.locator("#framework-panel-posi .descriptions-note").innerText()) && (await page.locator("#framework-panel-posi .status-guidance").count()) === 0);
            check("no console or page errors (descriptions)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Priority star
            const { page, errors, ctx } = await open("old/index.html");
            const p = page.locator("#principle-posi-coverage");
            const star = p.locator("summary .priority-star");
            check("each principle has a star, off by default", (await page.locator("#framework-panel-posi .priority-star").count()) === 23 && (await star.getAttribute("aria-pressed")) === "false");
            await star.click();
            check("clicking the star marks it, without opening the accordion", (await star.getAttribute("aria-pressed")) === "true" && !(await p.evaluate((d) => d.open)));
            check("the sidebar shows the star too", await page.locator("#sidebar-sections a.is-priority").count() === 1);
            await page.waitForTimeout(500);
            await page.reload();
            await page.waitForSelector("#app > *");
            check("the star survives a reload", (await page.locator("#principle-posi-coverage .priority-star").getAttribute("aria-pressed")) === "true");
            await page.click('button:has-text("Export")');
            const [download] = await Promise.all([page.waitForEvent("download"), page.click("#export-report-btn")]);
            const exported = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
            check("the exported report carries the star", exported.frameworks.posi.coverage.priority === true);
            check("no console or page errors (star)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Proof of concept (poc/): loads, examples, overview charts, an infrastructure page
            const { page, errors, ctx } = await open("index.html", 1280, 900, { ready: "#view > *" });
            page.on("dialog", (d) => d.accept());
            // December 2026 feedback (plan G): the address opens the assessment itself, in simple mode
            await page.waitForSelector("#i-principles .p-row");
            check("Tool (G1, G2, G3): the address opens the Principles step of “Your infrastructure”, named Principles Alignment Self-Assessment Tool", new URL(page.url()).hash === "#infrastructure/principles" && (await page.locator(".tab.infra").innerText()).trim() === "Your infrastructure" && (await page.title()) === "Principles Alignment Self-Assessment Tool", page.url());
            check("Tool: Settings links to the presentation (edu.nl/axnnx)", (await page.locator('#dlg-settings a[href="https://edu.nl/axnnx"]').count()) === 1);
            check("Tool (G12, G13): simple mode: the bar has Export and Settings only (no Import, frameworks or tour)", JSON.stringify(await page.locator(".toolbar .icon-btn:visible").evaluateAll((b) => b.map((x) => x.id))) === '["btn-export","btn-settings"]');
            check("Tool (G4): the introduction to POSI comes first, with the link to the adopters' reports", (await page.locator("#i-intro[open]").count()) === 1 && /community-maintained framework for running and sustaining open scholarly infrastructure/.test(await page.locator("#i-intro").innerText()) && (await page.locator('#i-intro a[href="https://openscholarlyinfrastructure.org/adopters/"]').innerText()) === "POSI Adopters - The Principles of Open Scholarly Infrastructure");
            {
                const posi = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "frameworks", "posi-v2.0.json"), "utf8")), want = posi.about.split(/\n{2,}/);
                const paras = await page.locator("#i-intro p:not(:has(button))").allInnerTexts();
                check("Tool: “About this self-assessment” is the framework's own about (posi-v2.0.json), paragraph for paragraph, with its citation", paras.length === want.length + 1 && paras.slice(0, -1).every((t, i) => t === want[i].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")) && paras.at(-1) === "Cite as: " + posi.citation, JSON.stringify(paras));
            }
            check("Tool (G9, G10): no generated questions and no stars", (await page.locator(".p-row .q, .p-row .star").count()) === 0);
            check("Tool (G16): the scale is off by default for the principles: no levels, a reflection to write", !(await page.isChecked("#i-scale")) && (await page.locator(".p-row .levels").count()) === 0 && (await page.locator(".p-row .refl-chip").count()) === 23);
            check("Tool (G6): the research activities: the question as title, one row, no MaLDReTH headers", /Which research activities does your infrastructure support\?/.test(await page.locator(".land-head").innerText()) && !/MaLDReTH|SPII addition|Map it/i.test((await page.locator(".land-head").innerText()) + (await page.locator(".landscape").innerText())));
            check("Tool (G17, G5): progress in the step bar, and saved in this browser", /0 of 23 done/.test(await page.locator(".i-progress").innerText()) && /Saved in this browser/.test(await page.locator(".i-progress").innerText()));
            await page.locator("#p-coverage .refl-chip").click(); await page.waitForSelector("#p-coverage textarea.note");
            const ta = page.locator("#p-coverage textarea.note");
            check("Tool (G8): the reflection is required, with the instruction", (await ta.getAttribute("required")) !== null && /^Provide a reflection on how this principle applies to your infrastructure\. .*explain why the principle does not apply in your context\.$/.test(await ta.getAttribute("placeholder")));
            check("Tool (G8): ideas to improve and examples come under the reflection", await page.evaluate(() => { const r = document.querySelector("#p-coverage"); const t = r.querySelector("textarea.note"), g = r.querySelector(".tips"); return !!g && !!(t.compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING); }));
            await ta.fill("We know our users by discipline and region; we report on it yearly.");
            await page.waitForTimeout(200);
            check("Tool (G17): a written reflection counts as done", /1 of 23 done/.test(await page.locator(".i-progress").innerText()));
            await page.click("#i-save"); await page.waitForSelector("#export-menu:popover-open");
            check("Tool (G12, G18): Save (and Export) in simple mode: Save to Word and Send to share", JSON.stringify((await page.locator("#export-menu [data-export]:visible").allInnerTexts()).map((x) => x.split("\n")[0]).sort()) === '["Save to Word (.docx)","Send to share"]');
            await page.keyboard.press("Escape");
            await page.check("#i-scale"); await page.waitForSelector("#p-coverage .levels");
            check("Tool (G16): with the scale on, levels per principle; a level and a reflection count as done", (await page.locator(".p-row .levels").count()) === 23 && /0 of 23 done/.test(await page.locator(".i-progress").innerText()));
            await page.click("#i-scale-edit"); await page.waitForSelector("#dlg-framework[open] #lvl-rows .lvl-row");
            check("Tool (G15): in simple mode the scale is colours and names only (order, remove); no details or principles to edit", (await page.locator("#lvl-rows input[type=color]:visible").count()) === 3 && (await page.locator('#lvl-rows [data-f="label"]:visible').count()) === 3 && (await page.locator('#lvl-rows select:visible, #lvl-rows [data-f="description"]:visible, #fw-body .ed-grid:visible, #acc-sections:visible, #fw-import:visible').count()) === 0);
            await page.keyboard.press("Escape");
            check("Tool (G7): the summaries are folded below Next step", await page.evaluate(() => { const n = document.querySelector(".i-next"), f = [...document.querySelectorAll("details.fold")]; return f.length === 2 && f.every((d) => !d.open && (n.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING)); }));
            await page.locator("#p-coverage .lvl").nth(2).click();
            check("Tool (G16): …and then it is done", /1 of 23 done/.test(await page.locator(".i-progress").innerText()));
            check("Tool (G7): no percentages on the assessment page", !/\d+\s?%/.test(await page.locator("#view").innerText()));
            await page.locator("#i-fold-summary summary").click();
            check("Tool (G7): the summary counts the answers per level, per section", /1/.test(await page.locator("#i-results .sbar").first().innerText()) && (await page.locator("#i-results .sbar-row").count()) === 5);
            // G14: × closes an infrastructure from the bar; it can be opened again
            await page.locator(".tab-x").first().click(); await page.waitForSelector(".routes");
            check("Tool (G14): × closes it from the bar, its work stays; + Add infrastructure lists it", (await page.locator(".tab.infra").count()) === 0 && (await page.locator(".closed-list li").count()) === 1);
            await page.click('.closed-list [data-reopen]'); await page.waitForSelector("#i-principles .p-row");
            check("Tool (G14): opened again, with its work", (await page.locator(".tab.infra").count()) === 1 && /1 of 23 done/.test(await page.locator(".i-progress").innerText()));
            // expert mode: the examples, through Import
            await loadExamples(page);
            check("Tool (G12): expert mode shows Import and the frameworks; the examples come in through Import", (await page.locator("#btn-import").isVisible()) && (await page.locator("#btn-framework").isVisible()) && (await page.locator(".tab.infra").count()) === 4);
            await page.locator(".tab", { hasText: "OpenAIRE" }).click();
            check("Tool: readable address for an infrastructure and its step", new URL(page.url()).hash === "#openaire/principles", page.url());
            await page.evaluate(() => { location.hash = "openalex"; });
            await page.waitForFunction(() => /OpenAlex/.test(document.querySelector("#i-name") && document.querySelector("#i-name").value));
            check("Tool: a #name link opens that infrastructure", true);
            await page.evaluate(() => { location.hash = "openaire"; });
            await page.waitForFunction(() => /OpenAIRE/.test(document.querySelector("#i-name") && document.querySelector("#i-name").value));
            await page.check("#i-scale"); await page.waitForSelector("#p-coverage .levels");
            await page.locator("#i-fold-radar summary").click();
            check("Tool: infrastructure page with radar and 23 principles", (await page.locator("#i-radar svg").count()) === 1 && (await page.locator(".p-row").count()) === 23);
            if (!(await page.locator("#p-coverage .p-more").count())) await page.locator("#p-coverage .p-title").click();
            check("Tool: the rating buttons show the scale icons", (await page.locator("#p-coverage .levels .lvl svg").count()) === 4 && (await page.locator("#p-coverage .levels .lvl").first().innerText()).trim() === "Low");
            {
                // the POSI guidance is the text of "POSI principles and guidelines" (December 2026), with its links
                const posi = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "frameworks", "posi-v2.0.json"), "utf8"));
                const cov = posi.sections[0].principles[0].guidance;
                check("POSI guidance (Dec 2026): the levels, ideas and examples of the document; its link a link", /^The coverage of infrastructure is to a few communities/.test(cov.levels["low-adoption"]) && cov.examples[0].includes("[Members Map - World Data System](https://worlddatasystem.org/members/members-map/)") && posi.sections.slice(0, 3).every((s) => s.principles.every((p) => p.guidance && Object.keys(p.guidance.levels).length === 3 && p.guidance.improve.length && p.guidance.examples.length)));
            }
            check("Tool: a principle unfolds its level descriptions", (await page.locator("#p-coverage .rubric > div").count()) === 3 && /broad reach and demonstrable evidence/.test(await page.locator("#p-coverage .rubric").innerText()));
            await page.click('.info-i[data-info="landscape"]');
            check("Tool (G6): the (i) of the research activities credits MaLDReTH", /MaLDReTH/.test(await page.locator("#info-pop").innerText()));
            await page.keyboard.press("Escape");
            {
                // G21.7: the new tour, on the infrastructure in view; nothing loaded, back where it started
                const t = await ctx.newPage(); const terr = []; t.on("pageerror", (e) => terr.push(e.message));
                await t.goto(base + "index.html?tour=1"); await t.waitForSelector("#tour-card:not([hidden])");
                const before = await t.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1") || "{}").infras || []);
                const seen = [];
                for (let i = 0; i < 12 && await t.locator("#tour-card").isVisible(); i++) {
                    seen.push([await t.locator("#tour-title").innerText(), await t.locator("#tour-ring").isVisible()]);
                    await t.click("#tour-next"); await t.waitForTimeout(250);
                }
                const after = await t.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1") || "{}").infras || []);
                check("Tool (G21.7): ?tour=1 starts the new tour, every step points at something on the page", seen.length === 9 && seen.every((x) => x[1]) && seen[0][0] === "Your infrastructures" && seen.some((x) => x[0] === "Interoperability"), JSON.stringify(seen));
                check("Tool (G21.7): the tour loads nothing (no examples) and ends back in the step it started from", after.length === before.length && /\/principles$/.test(new URL(t.url()).hash) && terr.length === 0, t.url() + " " + terr.join(" | "));
                check("Tool (G21.7): the tour is offered in About this self-assessment and in Settings, not in the bar", (await t.locator("#i-intro #i-tour").count()) === 1 && (await t.locator("#st-tour").count()) === 1 && !(await t.locator("#btn-tour").isVisible()));
                await t.close();
            }
            // embed a chart: a snapshot in the link, only that chart, nothing saved
            await page.locator("#i-fold-radar .embed-btn").click();
            const embUrl = (await page.locator("#em-code").inputValue()).match(/src="([^"]+)"/)[1].replace(/^https?:\/\/[^/]+\//, "");
            await page.keyboard.press("Escape");
            const emb = await ctx.newPage();
            await emb.goto(base + embUrl); await emb.waitForSelector("body.embed #i-radar svg");
            check("Tool: an embedded chart shows only that chart", (await emb.locator("#i-radar svg").isVisible()) && !(await emb.locator(".toolbar").isVisible()) && !(await emb.locator("#i-principles").isVisible()));
            await emb.close();
            // export menu: the options of the current tool, for the open infrastructure
            await page.click("#btn-export");
            await page.waitForFunction(() => /openaire/i.test(document.querySelector("#export-scope").textContent));
            check("Tool: export menu with GitHub, JSON, print and Word, no framework", (await page.locator("#export-menu [data-export]").count()) === 4 && /openaire/i.test(await page.locator("#export-scope").innerText()));
            let dl = page.waitForEvent("download");
            await page.click('#export-menu [data-export="word"]');
            const docx = fs.readFileSync(await (await dl).path());
            check("Tool: Word export is a zip with a document", docx[0] === 0x50 && docx[1] === 0x4b && docx.includes(Buffer.from("word/document.xml")));
            {
                // no percentages: with the scale on (as here), how many principles have which level; without it, the progress as a bar
                const t = docx.toString("utf8");
                check("Report (18 Dec): with the scale on, the levels as bars (overall and per section) with a legend; no percentages", /Levels: /.test(t) && (t.match(/w:trHeight w:val="170"/g) || []).length >= 1 + 4 && /\(a level and a reflection each\)/.test(t) && !/Alignment: |% aligned|\d%</.test(t));
                await page.keyboard.press("Escape").catch(() => {});
                await page.uncheck("#i-scale"); await page.waitForTimeout(300);
                await page.click("#btn-export"); const dl2 = page.waitForEvent("download"); await page.click('#export-menu [data-export="word"]');
                const t2 = fs.readFileSync(await (await dl2).path()).toString("utf8");
                check("Report (18 Dec): without a scale, the progress as text and a bar, and the reflections; no levels, no percentages", /\d+ of \d+ principles done/.test(t2) && /\(a reflection each\)/.test(t2) && t2.includes('w:trHeight w:val="170"') && !/Levels: /.test(t2) && !/\d%</.test(t2) && t2.includes(">Reflection<"));
                await page.check("#i-scale"); await page.waitForSelector(".p-row .levels"); // as it was
            }
            await page.click("#btn-export");
            dl = page.waitForEvent("download");
            await page.click('#export-menu [data-export="json"]');
            const ej = JSON.parse(fs.readFileSync(await (await dl).path(), "utf8"));
            check("Tool: JSON export of the open infrastructure, answers per framework", ej.infras.length === 1 && Object.keys(ej.infras[0].alignments.posi || {}).length > 0);
            // import dialog with drag and drop
            await page.click("#btn-import");
            check("Tool: import opens a dialog with a drop zone", (await page.$eval("#dlg-import", (d) => d.open)) && (await page.locator("#drop input[type=file]").count()) === 1);
            await page.setInputFiles("#drop-input", { name: "r.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(ej)) });
            await page.waitForFunction(() => !document.querySelector("#dlg-import").open);
            check("Tool: importing the file adds an infrastructure", (await page.locator(".tab").count()) === 7);
            // framework catalogue and editor
            await page.locator(".tab", { hasText: "OpenAIRE" }).first().click();
            await page.click("#btn-framework");
            const opts = await page.locator("#fw-select .fw-opt").evaluateAll((os) => os.map((o) => o.dataset.id));
            check("Tool: catalogue lists the frameworks, approved first, POSI selected", opts.length >= 8 && opts[0] === "posi" && !opts.some((id) => /^spii-interop/.test(id)) && (await page.$eval("#fw-select .fw-opt[aria-selected=true]", (s) => s.dataset.id)) === "posi" && /scholarly infrastructure/i.test(await page.locator('#fw-select .fw-opt[data-id="posi"]').innerText()), opts.join());
            check("Tool (G15): About is plain text (no About HTML field), links written as addresses", (await page.locator('#fw-body [data-top="about"]').count()) === 1 && (await page.locator('#fw-body [data-top="aboutHtml"]').count()) === 0 && !/<[a-z]/i.test(await page.locator('#fw-body [data-top="about"]').inputValue()) && /https:\/\/openscholarlyinfrastructure\.org/.test(await page.locator('#fw-body [data-top="about"]').inputValue()));
            check("Tool: id, title, short name and approved are editable", (await page.locator('#fw-body [data-top="id"]').count()) === 1 && (await page.locator('#fw-body [data-top="shortName"]').count()) === 1 && (await page.locator('#fw-body [data-top="approved"]').isChecked()));
            check("Tool: scale and sections are closed accordions, with a warning", !(await page.$eval("#acc-scale", (d) => d.open)) && !(await page.$eval("#acc-sections", (d) => d.open)) && (await page.locator("#acc-scale .warn").count()) === 1);
            await page.click("#acc-scale summary");
            check("Tool: the scale editor has 3 levels with icon, colour and title", (await page.locator(".lvl-row").count()) === 3 && (await page.locator('.lvl-row input[type="color"]').count()) === 3);
            await page.locator('.lvl-row [data-f="label"]').nth(2).fill("Fully aligned");
            await page.click("#acc-sections summary");
            await page.locator("details.sec-ed summary").first().click();
            await page.locator("details.sec-ed").first().locator(".pr-ed").first().waitFor();
            const before = await page.locator("details.sec-ed").first().locator(".pr-ed").count();
            await page.locator("details.sec-ed").first().locator("[data-padd]").click();
            check("Tool: a principle can be added to a section", (await page.locator("details.sec-ed").first().locator(".pr-ed").count()) === before + 1, before + " -> " + (await page.locator("details.sec-ed").first().locator(".pr-ed").count()) + " open " + (await page.$eval("details.sec-ed", (d) => d.open)));
            await page.locator("details.sec-ed").first().locator(".pr-ed").last().locator('[data-p="title"]').fill("Test principle");
            await page.click("#fw-save");
            check("Tool: Save and use applies the edited framework", !(await page.$eval("#dlg-framework", (d) => d.open)) && (await page.locator(".p-row").count()) === 24 && /Fully aligned/.test(await page.locator(".p-row").first().innerText()));
            await page.click("#btn-framework");
            await page.click('#fw-select .fw-opt[data-id="gorc"]');
            await page.click("#fw-save");
            check("Tool: switching to another framework from the catalogue", (await page.locator(".p-row").count()) > 0 && (await page.locator(".p-row").count()) !== 24);
            await page.click("#btn-framework");
            await page.click('#fw-select .fw-opt[data-id="posi"]');
            await page.click("#fw-reset");
            await page.click("#fw-save");
            check("Tool: reset brings back the original POSI", (await page.locator(".p-row").count()) === 23);
            check("no console or page errors (POC)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        if (HAVE_2A) {
            // The research landscape from the 2A taxonomy: the report's buttons, hover, own choice, and the switch back
            const { page, errors, ctx } = await open("index.html", 1280, 900, { ready: "#view > *" });
            await page.waitForSelector("#i-principles .p-row"); await loadExamples(page);
            // OpenAIRE with previous activities (as the examples had): they map onto the stages of the taxonomy
            await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("spii-alignment-poc.v1")); const o = d.infras.find((i) => /OpenAIRE/.test(i.name)); o.activities = ["Discover", "Collect", "Analyse", "Manage & Organise", "Document & Preserve", "Publish & Communicate", "Evaluate & Monitor"]; delete o.landscape; localStorage.setItem("spii-alignment-poc.v1", JSON.stringify(d)); });
            await page.goto(page.url().split("#")[0]); await page.waitForSelector("#i-principles .p-row");
            await page.locator(".tab", { hasText: "OpenAIRE" }).click();
            await page.waitForSelector(".landscape .chip");
            const chips = await page.locator(".landscape .chip").count();
            const on = await page.locator('.landscape .chip[aria-pressed="true"]').evaluateAll((b) => b.map((x) => x.dataset.act));
            check("Report: 13 stage buttons, OpenAIRE's previous ones mapped (Document & Preserve -> Store, Preserve; Discover -> Conceptualise, Collect)", chips === 13 && on.includes("store") && on.includes("preserve") && on.includes("conceptualise") && on.includes("collect"), chips + " " + on.join());
            await page.hover('.landscape .chip[data-act="transform"]');
            const tip = await page.locator("#land-tip").innerText();
            check("Report: hovering a button shows the description from the taxonomy", (await page.locator("#land-tip").isVisible()) && /Transform/.test(tip) && /To create new research objects from the original/.test(tip), tip.slice(0, 80));
            check("Report (G6): hovering shows only what the activity means (no MaLDReTH, SPII or tool lists)", !/PRISM|SPII activities|MaLDReTH|EOSC service classes/.test(tip), tip);
            await page.click('.info-i[data-info="landscape"]');
            check("Report (G6): its (i) credits MaLDReTH and links to the 2A taxonomy", /MaLDReTH/.test(await page.locator("#info-pop").innerText()) && (await page.locator('#info-pop a[href*="spii-2a-landscape-researcher-journey/taxonomy/"]').count()) >= 1);
            await page.keyboard.press("Escape");
            await page.click('.landscape .chip[data-act="transform"]');
            const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras.find((i) => /OpenAIRE/.test(i.name)));
            check("Report: a click stores the own choice, the previous activities stay", saved.landscape.includes("transform") && saved.landscape.includes("store") && saved.activities.includes("Document & Preserve"), JSON.stringify(saved.landscape));
            // Settings: switch back to the previous activities, with the (i) and the link to 2A
            await page.click("#btn-settings");
            check("Settings: link and (i) to the 2A taxonomy", (await page.locator('#st-landscape-note a[href*="spii-2a-landscape-researcher-journey/taxonomy/"]').count()) === 1 && (await page.locator('#dlg-settings .info-i[data-info="taxonomy"]').count()) === 1);
            await page.check("#st-previous");
            await page.keyboard.press("Escape");
            await page.waitForTimeout(200);
            const prev = await page.locator(".landscape .chip").count();
            check("Settings: the previous activities come back (12 buttons, no taxonomy hover)", prev === 12 && (await page.locator(".landscape [data-tip-id]").count()) === 0, prev + " buttons");
            await page.click("#btn-settings"); await page.uncheck("#st-previous"); await page.keyboard.press("Escape"); await page.waitForTimeout(200);
            check("Settings: and back to the taxonomy, with the own choice kept", (await page.locator(".landscape .chip").count()) === 13 && (await page.locator('.landscape .chip[data-act="transform"][aria-pressed="true"]').count()) === 1);
            check("no console or page errors (landscape)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
            // without the taxonomy (offline): the previous activities, and Settings says why
            const off = await open("index.html?report=data/examples/openaire-posi-assessment-report-2026.json#posi", 1280, 900, { ready: "#view > *", ds: false });
            await off.page.waitForSelector(".landscape .chip");
            await off.page.click("#btn-settings");
            check("Offline: the previous activities, and the switch explains it", (await off.page.locator(".landscape .chip").count()) === 12 && (await off.page.locator("#st-previous").isDisabled()) && /could not be loaded/.test(await off.page.locator("#st-landscape-note").innerText()));
            await off.ctx.close();
        }
        {
            // Links: ?report=<url> and ?framework=<url> load into the new interface (no longer the old one)
            const r = await open("index.html?report=data/examples/openaire-posi-assessment-report-2026.json#posi", 1280, 900, { ready: "#view > *" });
            await r.page.waitForSelector(".tab.active, .tab[aria-selected=true]", { timeout: 5000 }).catch(() => {});
            await r.page.waitForTimeout(500);
            const u = new URL(r.page.url());
            check("Link ?report=: stays in the new interface, query removed", !u.pathname.includes("/old/") && u.search === "" && u.hash === "#openaire/principles", r.page.url());
            check("Link ?report=: the report is open with POSI", /OpenAIRE/.test(await r.page.locator(".tab.active, .tab[aria-current], .tab[aria-selected=true]").first().innerText().catch(() => "") + await r.page.title() + await r.page.locator("#view").innerHTML()) && (await r.page.locator("#i-fw").innerText()).includes("POSI v2.0"), await r.page.locator("#i-fw").innerText().catch(() => "no #i-fw"));
            await r.page.goto(r.page.url().split("#")[0] + "?report=data/examples/openaire-posi-assessment-report-2026.json#posi");
            await r.page.waitForSelector("#view > *"); await r.page.waitForTimeout(500);
            check("Link ?report=: loading it again adds no copy", (await r.page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras.length)) === 1);
            check("no console or page errors (report link)", r.errors.length === 0, JSON.stringify(r.errors));
            await r.ctx.close();
            const f = await open("index.html?framework=data/frameworks/cris-tender-v0.1.json", 1280, 900, { ready: "#view > *" });
            await f.page.waitForTimeout(500);
            check("Link ?framework=: the framework becomes the active one", (await f.page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).activeFw)) === "cris-tender" && new URL(f.page.url()).search === "");
            // A report in the hash, as a data: URL (as the SPII 3B tool sends a check run in the browser), with its framework by URL
            const rep = { name: "Hash report", url: "https://example.org/", assessedOn: "2026-12-14", activities: [], frameworks: { fair: { "fair-f1": { status: "compliant", notes: "via #" } } } };
            const hr = await open("index.html#framework=" + encodeURIComponent("data/frameworks/fair-v1.0.json") + "&report=" + encodeURIComponent("data:application/json," + JSON.stringify(rep).replace(/%/g, "%25").replace(/#/g, "%23")), 1280, 900, { ready: "#view > *" });
            await hr.page.waitForTimeout(700);
            check("Link #report=: a data: report in the hash loads, hash removed", (await hr.page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras.some((i) => i.name === "Hash report" && i.alignments.fair && i.alignments.fair["fair-f1"].level === "compliant"))) && !/report=/.test(hr.page.url()), hr.page.url());
            check("no console or page errors (hash report link)", hr.errors.length === 0, JSON.stringify(hr.errors));
            await hr.ctx.close();
            // A link can carry a whole report, framework or embed snapshot: hostile ones run no script (texts, ids, links)
            {
                const X = (n) => `"'><img src=x onerror="window.__x=${n}"><svg onload="window.__x=${n}">`;
                const scan = (pg) => pg.evaluate(() => ({ x: window.__x, on: [...document.querySelectorAll("*")].some((e) => [...e.attributes].some((a) => /^on/i.test(a.name))),
                    js: [...document.querySelectorAll("a[href]")].some((a) => /^\s*(javascript|data):/i.test(a.getAttribute("href"))) }));
                const clean = (f) => f.x === undefined && !f.on && !f.js;
                const fw = (pid, lid) => ({ id: "evil", title: X(1), shortName: X(2), aboutHtml: `<img src=x onerror="window.__x=3"><a href="javascript:window.__x=4">a</a>`,
                    levels: [{ id: lid, label: X(5), color: "red;background:url(javascript:x)" }, { id: "progress", label: X(6) }, { id: "non-compliant", label: X(7) }],
                    sections: [{ section: X(8), sourceUrl: "javascript:window.__x=9", principles: [{ id: pid, title: X(10), text: X(11), criteria: { compliant: X(12) }, improvementAction: X(13) }, { id: "p2", title: X(14), text: X(15) }] }] });
                const rep = (f) => ({ name: X(20), description: X(21), url: "javascript:window.__x=22", assessedOn: X(23), activities: [X(24)], customFrameworks: [f],
                    frameworks: { evil: { [f.sections[0].principles[0].id]: { status: "compliant", notes: X(25) }, p2: { status: X(26), notes: X(27) } } } });
                const link = (r) => "index.html#report=" + encodeURIComponent("data:application/json," + JSON.stringify(r).replace(/%/g, "%25").replace(/#/g, "%23"));
                // texts everywhere, with ids that are fine: shown as text
                const h1 = await open(link(rep(fw("p1", "compliant"))), 1280, 900, { ready: "#view > *" });
                await h1.page.waitForTimeout(600);
                await h1.page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
                for (const el of (await h1.page.locator("#view [title], #view summary, #view a").all()).slice(0, 40)) await el.hover({ timeout: 200 }).catch(() => {});
                const s1 = await scan(h1.page);
                check("Hostile report link: texts are shown as text, no script, no javascript: links", clean(s1) && (await h1.page.locator("body").innerText()).includes("window.__x=10"), JSON.stringify(s1));
                await h1.ctx.close();
                // ids with markup: the framework is refused
                const h2 = await open(link(rep(fw(X(30), X(31)))), 1280, 900, { ready: "#view > *" });
                await h2.page.waitForTimeout(600);
                const s2 = await scan(h2.page);
                check("Hostile report link: a framework whose ids carry markup is refused", clean(s2) && !(await h2.page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).frameworks || {}).includes("evil"))), JSON.stringify(s2));
                await h2.ctx.close();
                // an embed snapshot with hostile ids and names
                const snap = { infras: [{ id: X(40), name: X(41), activities: [X(42)], alignments: {} }, { id: "ok", name: "B", alignments: {} }], fw: fw(X(43), X(44)), view: X(40) };
                const d = Buffer.from(JSON.stringify(snap)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
                for (const chart of ["table", "circle", "scatter", "radar"]) {
                    const e = await open("index.html?embed=" + chart + "#d=" + d, 900, 700, { ready: "body" });
                    await e.page.waitForTimeout(500);
                    const s = await scan(e.page);
                    check(`Hostile embed link (${chart}): no script`, clean(s), JSON.stringify(s));
                    await e.ctx.close();
                }
            }
            // The SPII journey: reports with the service's catalogue id find the same infrastructure again and only fill what is empty
            {
                const link = (r) => "index.html#report=" + encodeURIComponent("data:application/json," + JSON.stringify(r).replace(/%/g, "%25").replace(/#/g, "%23"));
                const sid = "surf-node:servicebundle:research-drive";
                const j = await open(link({ serviceId: sid, name: "Research Drive", description: "From 2B", url: "https://example.org/", landscape: ["store", "share", "<b>x</b>"], frameworks: {} }), 1280, 900, { ready: "#view > *" });
                await j.page.waitForTimeout(600);
                const first = await j.page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras);
                // since the UX round of 16 Dec the service's own description (the Describe step, here the published catalogue) wins over the link's
                check("Journey link: the infrastructure gets the service id and a landscape of valid ids (the service's own, once known)", first.length === 1 && first[0].serviceId === sid && first[0].landscape.length >= 2 && first[0].landscape.every((x) => /^[a-z0-9-]+$/.test(x)) && first[0].landscape.includes("store"), JSON.stringify(first));
                check("Journey link: a service without principles answers opens on POSI+SPII (POSI v2.0 with the complementary principles)", (await j.page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).activeFw)) === "posi" && /^POSI v2\.0/.test((await j.page.locator("#i-fw").innerText()).trim()));
                // the person answers a principle, then a second link (as from 3B) brings answers for the same service, with a date
                await j.page.evaluate(() => { const d = JSON.parse(localStorage.getItem("spii-alignment-poc.v1")); d.infras[0].alignments.posi = { coverage: { level: "progress", note: "mine", star: false } }; localStorage.setItem("spii-alignment-poc.v1", JSON.stringify(d)); });
                const base1b = j.page.url().split(/[?#]/)[0];
                await j.page.goto(new URL(link({ serviceId: sid, name: "Research Drive (other name)", assessedOn: "2026-01-02", frameworks: { posi: { coverage: { status: "compliant", notes: "from the link" }, "stakeholder-governed": { status: "compliant" } }, fair: { "fair-f1": { status: "compliant" } } } }), base1b).href);
                await j.page.reload(); // a link to the same page with another # is no new page load
                await j.page.waitForSelector("#view > *"); await j.page.waitForTimeout(600);
                const after = await j.page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras);
                const a0 = after[0] || { alignments: {} };
                check("Journey link: same service, no copy, even with another name and date", after.length === 1, JSON.stringify(after.map((i) => i.name)));
                check("Journey link: the person's answer stays, empty ones are filled", a0.alignments.posi.coverage.level === "progress" && a0.alignments.posi.coverage.note === "mine" && a0.alignments.posi["stakeholder-governed"].level === "compliant" && a0.alignments.fair["fair-f1"].level === "compliant", JSON.stringify(a0.alignments));
                check("no console or page errors (journey links)", j.errors.length === 0, JSON.stringify(j.errors));
                await j.ctx.close();
            }
            // The interoperability guidelines are assessed in 3B: 1B does not take them as a framework, but keeps answers for 3B
            {
                const dataUrl = (o) => encodeURIComponent("data:application/json," + JSON.stringify(o).replace(/%/g, "%25").replace(/#/g, "%23"));
                const fw = { id: "spii-interop", title: "SPII Interoperability v0.3", sections: [{ section: "G1", principles: [{ id: "spii-g1-1", title: "G1.1", text: "An API catalogue" }] }] };
                const sid = "surf-node:servicebundle:interop-test";
                const rep = { serviceId: sid, name: "Interop test", frameworks: { "spii-interop": { "spii-g1-1": { status: "compliant", notes: "seen by a person" } } } };
                const k = await open("index.html#framework=" + dataUrl(fw) + "&report=" + dataUrl(rep), 1280, 900, { ready: "#view > *" });
                await k.page.waitForSelector(".toast", { timeout: 4000 }).catch(() => {});
                const toasts = await k.page.locator(".toast").allInnerTexts();
                await k.page.waitForTimeout(800);
                const st = await k.page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")));
                // one app (December 2026): the interoperability guidelines are its third step; the principles keep POSI+SPII
                check("Interop link: opens in the Interoperability step, the principles stay on POSI+SPII", /\/interoperability$/.test(new URL(k.page.url()).hash) && st.activeFw === "posi" && st.activeFw3b === "spii-interop", k.page.url() + " " + toasts.join(" | ") + " " + st.activeFw + " " + st.activeFw3b);
                if (!(await k.page.locator("#btn-framework").isVisible())) await expertMode(k.page);
                await k.page.click("#btn-framework");
                const ids = await k.page.locator("#fw-select .fw-opt").evaluateAll((os) => os.map((o) => o.dataset.id));
                check("Interop link: in that step the framework list has only the interoperability framework", ids.length > 0 && ids.every((id) => /^spii-interop/.test(id)), ids.join());
                await k.page.keyboard.press("Escape");
                await k.page.click('.i-step[data-step="principles"]');
                if (!(await k.page.locator("#btn-framework").isVisible())) await expertMode(k.page);
                await k.page.click("#btn-framework");
                const pids = await k.page.locator("#fw-select .fw-opt").evaluateAll((os) => os.map((o) => o.dataset.id));
                check("Interop link: the Principles step lists the principle frameworks, without it", pids.includes("posi") && !pids.some((id) => /^spii-interop/.test(id)), pids.join());
                const inf = st.infras.find((i) => i.serviceId === sid);
                const parts = await k.page.evaluate(() => localStorage.getItem("spii-dossier.parts.v1") || "");
                check("Interop link: the answers are kept and go to 3B with the joint summary", inf && inf.alignments["spii-interop"]["spii-g1-1"].level === "compliant" && /seen by a person/.test(parts) && /spii-g1-1/.test(parts), parts.slice(0, 300));
                check("no console or page errors (interop link)", k.errors.length === 0, JSON.stringify(k.errors));
                await k.ctx.close();
            }
            const bad = await open("index.html?report=data/examples/missing.json", 1280, 900, { ready: "#view > *" });
            await bad.page.waitForSelector(".toast", { timeout: 3000 }).catch(() => {});
            check("Link ?report=: a missing file gives a message, not an error", /Could not load the report/.test(await bad.page.locator("body").innerText()) && bad.errors.filter((e) => !/Failed to load resource.*404/.test(e)).length === 0, JSON.stringify(bad.errors));
            await bad.ctx.close();
            check("no console or page errors (framework link)", f.errors.length === 0, JSON.stringify(f.errors));
            await f.ctx.close();
        }
        {
            // Customize scales
            const { page, errors, ctx } = await open("old/index.html");
            const rows = () => page.locator("#scales-dialog .scale-row");
            const cards = () => page.locator("#framework-panel-posi details[id^=principle-posi-]").first().locator(".status-card");
            await page.click(".framework-panel:not([hidden]) .customize-scale-btn");
            check("switch opens the scales dialog with POSI's 3 options", (await page.$eval("#scales-dialog", (d) => d.open)) && (await rows().count()) === 3);
            check("rows run worst to best", (await rows().locator(".scale-title").evaluateAll((els) => els.map((e) => e.value))).join() === "Low alignment,Making progress,High alignment");
            const row0 = rows().first();
            check("a row has icon, colour, title, description, counts, move and remove controls", (await row0.locator("select.scale-icon option").count()) === 14 && (await row0.locator('input[type="color"]').count()) === 1 && (await row0.locator("input.scale-description").count()) === 1 && (await row0.locator("input.scale-counts").isChecked()) && (await row0.locator(".scale-up, .scale-down, .scale-remove").count()) === 3);
            check("footer: Save, Cancel and a labelled reset icon button", (await page.locator('#scales-dialog-footer button[aria-label="Reset to the default scale"]').count()) === 1 && (await page.locator("#scales-dialog-footer >> text=Save").count()) === 1 && (await page.locator("#scales-dialog-footer >> text=Cancel").count()) === 1);
            // an empty title is refused
            await page.click("#scales-dialog >> text=Add option");
            check("add option gives a 4th row", (await rows().count()) === 4);
            await page.click("#scales-dialog-footer >> text=Save");
            check("an empty title keeps the dialog open with a message", (await page.$eval("#scales-dialog", (d) => d.open)) && /title/i.test(await page.locator("#scales-dialog [role=alert]").innerText()));
            const last = rows().nth(3);
            await last.locator(".scale-title").fill("Not applicable");
            await last.locator("select.scale-icon").selectOption("question");
            await last.locator("input.scale-counts").uncheck();
            await last.locator(".scale-description").fill("Does not apply to us");
            await page.click("#scales-dialog-footer >> text=Save");
            check("Save closes the dialog", await closed(page, "scales-dialog"));
            await page.locator("#framework-panel-posi details[id^=principle-posi-]").first().locator("summary").click();
            check("POSI now has 4 cards, the last one is Not applicable", (await cards().count()) === 4 && (await cards().nth(3).locator(".status-label").innerText()) === "Not applicable");
            check("the generic description shows on the card", /Does not apply to us/.test(await cards().nth(3).innerText()));
            check("the question-mark icon is used", (await cards().nth(3).locator(".status-icon svg text").textContent()) === "?");
            await cards().nth(2).click();
            const second = page.locator("#framework-panel-posi details[id^=principle-posi-]").nth(1);
            await second.locator("summary").click();
            await second.locator('.status-card[data-status^="level-"]').click();
            const heading = (await page.locator('[id^="summary-heading-posi"]').first().innerText()).trim();
            check("Not applicable is not part of the average", heading === "Alignment summary: 100%", heading);
            check("both answers count as scored", /\(2\/23 scored\)$/.test(await page.locator('#framework-select option[value="posi"]').innerText()));
            // persistence
            await page.reload();
            await page.waitForSelector("#framework-panel-posi");
            check("the scale survives a reload (localStorage)", (await page.locator("#framework-panel-posi details[id^=principle-posi-]").first().locator(".status-card").count()) === 4);
            // answers are saved in the browser, so they are still there after the reload
            // export
            await page.click('button:has-text("Export")');
            const [download] = await Promise.all([page.waitForEvent("download"), page.click("#export-report-btn")]);
            const exported = JSON.parse(fs.readFileSync(await download.path(), "utf8"));
            check("the exported report carries the scale", Array.isArray(exported.scales && exported.scales.posi) && exported.scales.posi.length === 4 && exported.scales.posi[3].excludeFromScore === true);
            // reset: dismiss first, then accept
            await page.click(".framework-panel:not([hidden]) .customize-scale-btn");
            check("reopened with the custom scale (4 rows)", (await rows().count()) === 4);
            let confirms = 0;
            page.once("dialog", (d) => { confirms++; d.dismiss(); });
            await page.click('#scales-dialog-footer button[aria-label="Reset to the default scale"]');
            check("reset asks before clearing answers; Cancel keeps the scale", confirms === 1 && (await page.$eval("#scales-dialog", (d) => d.open)));
            page.once("dialog", (d) => { confirms++; d.accept(); });
            await page.click('#scales-dialog-footer button[aria-label="Reset to the default scale"]');
            await page.waitForFunction(() => !document.getElementById("scales-dialog").open);
            check("reset restores the default cards (3 + Not applicable)", (await cards().count()) === 4);
            check("reset removes the saved scale", (await page.evaluate(() => localStorage.getItem("spii-principles-tool.scales.v1"))) === null);
            check("the answer on a removed option is cleared, the others stay", /\(1\/23 scored\)$/.test(await page.locator('#framework-select option[value="posi"]').innerText()));
            check("no console or page errors (scales)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Reordering, legacy frameworks, scoring frameworks, mobile
            const { page, ctx } = await open("old/index.html#gorc");
            const rows = () => page.locator("#scales-dialog .scale-row");
            await page.click(".framework-panel:not([hidden]) .customize-scale-btn");
            check("legacy framework lists worst to best", (await rows().locator(".scale-title").evaluateAll((els) => els.map((e) => e.value))).join() === "Not compliant,Making progress,Compliant");
            await rows().first().locator(".scale-down").click();
            check("move down reorders the rows", (await rows().locator(".scale-title").evaluateAll((els) => els.map((e) => e.value))).join() === "Making progress,Not compliant,Compliant");
            await rows().nth(1).locator(".scale-remove").click();
            check("remove drops a row, at least 2 remain", (await rows().count()) === 2 && (await rows().locator(".scale-remove:disabled").count()) === 2);
            await page.click("#scales-dialog-footer >> text=Save");
            await page.locator("#framework-panel-gorc details[id^=principle-gorc-]").first().locator("summary").click();
            const labels = await page.locator("#framework-panel-gorc details[id^=principle-gorc-]").first().locator(".status-label").allInnerTexts();
            check("saved legacy scale: cards follow the new order", labels.join() === "Making progress,Compliant,Not applicable", labels.join());
            await ctx.close();
        }
        {
            const { page, ctx } = await open("old/index.html?framework=data/frameworks/cris-tender-v0.1.json#cris-tender");
            await page.waitForTimeout(800);
            check("scales cannot be customised for points-based frameworks", await page.$eval("#framework-panel-cris-tender .customize-scale-btn", (e) => e.disabled));
            await ctx.close();
        }
        {
            const { page, ctx } = await open("old/index.html", 375, 800);
            await page.click(".framework-panel:not([hidden]) .customize-scale-btn");
            const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
            const fits = await page.$eval("#scales-dialog", (d) => d.getBoundingClientRect().right <= window.innerWidth + 1 && d.scrollWidth <= d.clientWidth + 1);
            check("scales dialog fits a 375px phone", sw <= iw && fits, sw + "/" + iw);
            await page.keyboard.press("Escape");
            check("Escape closes the scales dialog", await closed(page, "scales-dialog"));
            await ctx.close();
        }
        {
            // Every framework opens without errors; example reports load on the new POSI scale
            const { page, errors, ctx } = await open("old/index.html");
            const values = await page.$$eval("#framework-select option", (os) => os.map((o) => o.value));
            for (const v of values) {
                await page.selectOption("#framework-select", v);
                const ok = (await page.locator(".framework-panel:visible").count()) === 1 && (await page.locator("#sidebar-sections details").count()) > 0;
                if (!ok) check("framework " + v + " opens", false);
            }
            check("all " + values.length + " frameworks open", true);
            check("no console or page errors across frameworks", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
            const ex = await open("old/index.html?report=data/examples/openaire-posi-assessment-report-2026.json#posi");
            await ex.page.waitForTimeout(800);
            const opt = await ex.page.locator('#framework-select option[value="posi"]').innerText();
            check("OpenAIRE example loads its POSI scores", /\(20\/23 scored\)$/.test(opt) || /\(19\/23 scored\)$/.test(opt), opt);
            check("example report shows no console errors", ex.errors.length === 0, JSON.stringify(ex.errors));
            await ex.ctx.close();
        }
        {
            // Classify: heading, stable stored values, cog icon
            const { page, errors, ctx } = await open("old/index.html");
            const headings = await page.locator("#infra-description-section h4").allInnerTexts();
            check("Classify headings", headings.includes("Research life cycle activities") && headings.includes("Research administrative activities") && !headings.some((h) => /related/i.test(h)), headings.join("|"));
            check("checkbox values keep the stored key", (await page.locator('input[value="Research related activities > Manage & Organise"]').count()) === 1);
            check("an old saved selection still counts", await page.evaluate(() => { state.activities = ["Research related activities > Manage & Organise"]; return selected_activity_items(state).join() === "Manage & Organise"; }));
            const process = page.locator('label:has(input[value="Research life cycle activities > Process"]) svg');
            check("Process icon is a cog", (await process.locator("path").first().getAttribute("d")).startsWith("M19.4 15") || (await process.innerHTML()).includes("M19.4 15"));
            check("no console or page errors (classify)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            const { page, errors, ctx } = await open("old/index.html");
            const items = await page.$$eval("nav[data-topnav] > button, nav[data-topnav] > a", (els) => els.map((e) => e.textContent.trim()).filter((t) => /^(About|Changelog|Feedback)$/.test(t)));
            check("top menu: About, Changelog (Feedback moved to the floating button)", items.join() === "About,Changelog", items.join());
            check("the tool's logo is its 1B hexagon from the design system", (await page.getAttribute("nav[data-topnav] > img.tool-logo", "src")) === "https://surf-ori.github.io/spii-design-system/assets/hex/1b.svg" && (await page.locator("nav[data-topnav] > svg").count()) === 0);
            if (HAVE_DS) {
                const fb = page.locator("#spii-feedback");
                check("floating Feedback button at the bottom right", await fb.locator(".fab").evaluate((b) => { const r = b.getBoundingClientRect(); return getComputedStyle(b).position === "fixed" && r.right > window.innerWidth - 40 && r.bottom > window.innerHeight - 40; }));
                await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); }; });
                await fb.locator(".fab").click();
                await fb.locator("#fb-text").fill("Great tool");
                await fb.locator("#fb-gh").click();
                const url = new URL((await page.evaluate(() => window.__opened[0])) || "http://x/");
                check("it opens this repo's feedback form with the text in 'Anything else?'", url.pathname === "/surf-ori/spii-1b-principles-alignment-tool/issues/new" && url.searchParams.get("template") === "feedback.yml" && /^Great tool/.test(url.searchParams.get("other") || ""), url.href);
            }
            check("no console or page errors (menu)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
            for (const width of [412, 375, 320]) {
                const m = await open("old/index.html", width, 800);
                const [sw, iw] = await m.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
                check("no horizontal overflow at " + width + "px (menu)", sw <= iw, sw + "/" + iw);
                await m.ctx.close();
            }
        }
        {
            // Theme: the choice lives in the shared SPII top bar
            const bg = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
            const theme = (page) => page.evaluate(() => document.documentElement.dataset.theme);
            if (HAVE_DS) {
                const { page, ctx, errors } = await open("old/index.html", 1280, 900, { scheme: "dark" });
                const links = await page.$$eval(".spii-topbar__nav a", (as) => as.map((a) => a.textContent.trim()));
                check("SPII top bar: Overview and the six deliverables", links.length === 7 && links[0] === "Overview" && links[2] === "1BAlignment", links.join("|"));
                check("no old back bar", (await page.locator(".back-bar").count()) === 0);
                check("System follows a dark OS", (await theme(page)) === "dark" && (await bg(page)) === "rgb(16, 20, 15)");
                await page.click("#spii-theme-btn");
                check("top-bar theme button: System -> Light overrides a dark OS", (await theme(page)) === "light" && (await bg(page)) === "rgb(246, 244, 236)");
                check("the choice is stored for all SPII sites", (await page.evaluate(() => localStorage.getItem("spii-theme"))) === "light");
                // colors that are set per answer follow the theme without a re-render
                await page.locator("#framework-panel-posi details[id^=principle-posi-]").first().locator("summary").click();
                const card = page.locator("#framework-panel-posi details[id^=principle-posi-]").first().locator('.status-card[data-status="high-adoption"]');
                await card.click();
                const accent = () => card.evaluate((el) => getComputedStyle(el).getPropertyValue("--status-accent").trim());
                const lightAccent = await accent();
                await page.click("#spii-theme-btn");
                const darkAccent = await accent();
                check("answer colors follow the theme (#1f5c43 light, #59b98a dark)", lightAccent === "#1f5c43" && darkAccent === "#59b98a", lightAccent + " / " + darkAccent);
                await page.reload();
                await page.waitForSelector("#app > *");
                check("the choice survives a reload", (await theme(page)) === "dark");
                await page.click("#spii-theme-btn");
                await page.emulateMedia({ colorScheme: "light" });
                await page.waitForTimeout(100);
                check("System follows the OS live", (await theme(page)) === "light");
                const shell = await page.$eval("#app-shell", (e) => e.getBoundingClientRect().bottom <= window.innerHeight + 1);
                check("the app shell fits under the top bar (Settings stays in view)", shell && (await page.locator("#settings-btn").isVisible()));
                check("no page errors (theme)", errors.length === 0, errors.join("|"));
                await ctx.close();
                const old = await open("old/index.html", 1280, 900, { scheme: "light" });
                await old.page.evaluate(() => localStorage.setItem("spii-principles-tool.theme", "dark"));
                await old.page.reload();
                await old.page.waitForSelector("#app > *");
                check("an older choice made in this tool moves to the SPII top bar", (await theme(old.page)) === "dark" && (await old.page.evaluate(() => localStorage.getItem("spii-theme"))) === "dark");
                await old.ctx.close();
                const mobile = await open("old/index.html", 320, 800, { scheme: "dark" });
                const [sw, iw] = await mobile.page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
                check("top bar fits at 320px", sw <= iw && (await mobile.page.locator("#spii-theme-btn").isVisible()), sw + "/" + iw);
                await mobile.ctx.close();
            } else {
                console.log("SKIP  SPII top bar tests: no design system clone at " + DS_DIR);
            }
            const bare = await open("old/index.html", 1280, 900, { ds: false, scheme: "dark" });
            check("without the design system the page still works and follows the OS theme", (await theme(bare.page)) === "dark" && bare.errors.length === 0 && (await bare.page.locator(".spii-topbar").count()) === 0, bare.errors.join("|"));
            await bare.ctx.close();
        }
        {
            // Not applicable, the short printed report, copy changes
            const { page, errors, ctx } = await open("old/index.html");
            check("no external PDF scripts any more", (await page.locator('script[src*="jspdf"], script[src*="html2canvas"]').count()) === 0);
            const intro = await page.locator("#intro-section").innerText();
            check("short intro pointing to the About", /^Self-assess how your Open Science infrastructure puts open science values and principles into practice\. For examples, read the About\./.test(intro), intro);
            await page.click('#intro-section a:has-text("About")');
            check("the About link opens the About dialog", await page.$eval("#about-dialog", (d) => d.open));
            await page.keyboard.press("Escape");
            check("infra accordion title says what it is for", /Fill in some basic details about the Open Science infrastructure this alignment is for\./.test(await page.locator("#infra-description-section > summary").innerText()));
            check("new Classify sentence", /Tell us what activities this infrastructure fits in the research activities landscape:/.test(await page.locator("#infra-description-section").innerText()));
            const first = page.locator("#framework-panel-posi details[id^=principle-posi-]").first();
            await first.locator("summary").click();
            const labels = await first.locator(".status-label").allInnerTexts();
            check("POSI cards end with Not applicable", labels.join() === "Low alignment,Making progress,High alignment,Not applicable", labels.join());
            await first.locator('.status-card[data-status="not-applicable"]').click();
            const second = page.locator("#framework-panel-posi details[id^=principle-posi-]").nth(1);
            await second.locator("summary").click();
            await second.locator('.status-card[data-status="making-progress"]').click();
            const heading = (await page.locator('[id^="summary-heading-posi"]').first().innerText()).trim();
            check("N/A does not pull the score down", heading === "Alignment summary: 50%", heading);
            await page.selectOption("#framework-select", "gorc");
            const g = page.locator("#framework-panel-gorc details[id^=principle-gorc-]").first();
            await g.locator("summary").click();
            check("legacy frameworks have Not applicable too", (await g.locator(".status-label").allInnerTexts()).join() === "Compliant,Making progress,Not compliant,Not applicable");
            await page.selectOption("#framework-select", "posi");
            // answer all of POSI, with notes, then print
            await page.evaluate(() => {
                const posi = all_frameworks().find((f) => f.id === "posi");
                posi.sections.flatMap((s) => s.principles).forEach((p, i) => {
                    state.frameworks.posi[p.id].status = ["low-adoption", "making-progress", "high-adoption", "not-applicable"][i % 4];
                    state.frameworks.posi[p.id].notes = "A short explanation of why we chose this answer for this principle, two lines at most.";
                });
                window.__printed = 0;
                window.print = () => { window.__printed++; };
            });
            await page.click('button:has-text("Export")');
            await page.click("#print-report-btn");
            check("Export → Print report fills the report and opens the print dialog", (await page.evaluate(() => window.__printed)) === 1 && (await page.locator("#print-report h2").count()) === 1);
            await page.emulateMedia({ media: "print" });
            check("printing shows only the report", (await page.locator("#print-report").isVisible()) && !(await page.locator("#app-shell").isVisible()) && !(await page.locator(".back-bar").isVisible()));
            const pdf = await page.pdf({ format: "A4" });
            const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
            check("a fully answered POSI report fits in at most 5 A4 pages", pages >= 1 && pages <= 5, pages + " pages");
            await page.emulateMedia({ media: "screen" });
            check("the menu item says what it does", /Print report \/ save as PDF/.test(await page.locator("#print-report-btn").innerText()));
            check("no console or page errors (N/A, report)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Import/Export menus: icons, reports first, frameworks after a separator
            const { page, errors, ctx } = await open("old/index.html");
            const menu = (id) => page.$$eval("#" + id + " > *", (els) => els.map((e) => e.getAttribute("role") === "separator" ? "---" : e.querySelector(".menuitem-title").textContent.trim()));
            const exp = await menu("export-menu");
            check("Export: GitHub tracker on top, frameworks last after a separator", exp.join("|") === "Save Report to GitHub Tracker|Save alignment to a file (JSON)|Print report / save as PDF|Save to Word (.docx)|---|Download Alignment Framework (JSON)", exp.join("|"));
            const imp = await menu("import-menu");
            check("Import: report first, frameworks after a separator", imp.join("|") === "Import Alignment Report (JSON)|---|Import Alignment Framework (JSON)|Download Alignment Framework Template (JSON)", imp.join("|"));
            check("every menu item has an icon", (await page.locator('[role="menuitem"]').count()) === 8 && (await page.locator('[role="menuitem"] > svg.menuitem-icon').count()) === 8);
            check("the frameworks item explains save, edit, import again", /edit/i.test(await page.locator("#download-frameworks-btn .menuitem-desc").textContent()) && /import/i.test(await page.locator("#download-frameworks-btn .menuitem-desc").textContent()));
            await page.click('button:has-text("Export")');
            const box = await page.$eval("#export-menu", (m) => { const r = m.getBoundingClientRect(); return r.right <= window.innerWidth + 1; });
            check("Export menu fits in the window", box);
            check("no console or page errors (menus)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Export downloads: names and content
            const { page, errors, ctx } = await open("old/index.html");
            await page.fill("#infra-name", "OpenAIRE");
            await page.fill("#infra-assessed-on", "2026-11-09");
            const dl = async (id) => {
                await page.click('button:has-text("Export")');
                const [d] = await Promise.all([page.waitForEvent("download"), page.click("#" + id)]);
                return { name: d.suggestedFilename(), json: JSON.parse(fs.readFileSync(await d.path(), "utf8")) };
            };
            const rep = await dl("export-report-btn");
            check("report download name", rep.name === "2026-11-09-posi-v2-0-openaire.json", rep.name);
            await page.click('button:has-text("Export")');
            const [word] = await Promise.all([page.waitForEvent("download"), page.click("#word-report-btn")]);
            const wordBytes = fs.readFileSync(await word.path());
            check("Save to Word downloads a .docx (a zip)", word.suggestedFilename() === "2026-11-09-alignment-report-openaire.docx" && wordBytes.subarray(0, 2).toString() === "PK", word.suggestedFilename());
            check("report download: selected framework only, with readme", Object.keys(rep.json.frameworks).join() === "posi" && typeof rep.json._readme === "string");
            const fw = await dl("download-frameworks-btn");
            const today = await page.evaluate(() => today_iso_date());
            check("framework download name", fw.name === today + "-posi-v2-0-framework.json", fw.name);
            check("framework download: the selected framework only", !Array.isArray(fw.json) && fw.json.id === "posi" && typeof fw.json._readme === "string");
            check("menu says it is the selected framework", /selected framework/i.test(await page.locator("#download-frameworks-btn").innerText()) && /selected framework/i.test(await page.locator("#export-report-btn").innerText()));
            check("no console or page errors (downloads)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // Ben: HTML from a framework file cannot run script
            const evil = {
                id: "import-alert-repro", title: "Import alert reproduction", shortName: "<img src=x onerror=window.__x=3>",
                aboutHtml: "<img src=\"/missing-review-image.png\" onerror=\"window.__x=1\"><p>Kept <strong>bold</strong> <a href=\"javascript:window.__x=4\">bad link</a> <a href=\"https://example.org\" onclick=\"window.__x=5\">good link</a></p><script>window.__x=6<\/script>",
                intro: { title: "Intro", html: "<p onmouseover=\"window.__x=2\">Intro text</p><svg onload=\"window.__x=7\"></svg>" },
                levels: [{ id: "a", label: "A", color: "red\" onload=\"window.__x=8" }, { id: "b", label: "B" }],
                sections: [{ section: "S", sourceUrl: "javascript:window.__x=9", principles: [{ id: "p", title: "P", text: "T" }] }],
            };
            const { page, errors, ctx } = await open("old/index.html");
            await page.evaluate((fw) => { import_custom_frameworks([fw]); }, evil);
            await page.selectOption("#framework-select", "import-alert-repro");
            const panel = page.locator("#framework-panel-import-alert-repro");
            await page.evaluate(() => document.querySelectorAll("#framework-panel-import-alert-repro details").forEach((d) => { d.open = true; }));
            await panel.locator("p:has-text('Intro text')").hover();
            await page.locator("#framework-panel-import-alert-repro .status-card").first().click({ trial: false }).catch(() => {});
            await page.waitForTimeout(300);
            check("no script from an imported framework ran", (await page.evaluate(() => window.__x)) === undefined, String(await page.evaluate(() => window.__x)));
            const aboutHtml = await panel.locator("section > details").nth(1).evaluate((d) => [...d.children].filter((c) => c.tagName !== "SUMMARY").map((c) => c.outerHTML).join(""));
            check("unsafe markup is removed, simple formatting kept", !/\son\w+=|<script|<img|<svg|href="javascript/i.test(aboutHtml + await panel.locator("section > details").first().evaluate((d) => [...d.children].filter((c) => c.tagName !== "SUMMARY").map((c) => c.outerHTML).join(""))) && /<strong>bold<\/strong>/.test(aboutHtml) && /href="https:\/\/example.org"/.test(aboutHtml), aboutHtml);
            check("the short name is shown as text", (await panel.locator("section > details").nth(1).locator("summary").innerText()).includes("<img src=x"));
            check("a non-http source is not a link", (await panel.locator('a[href^="javascript"]').count()) === 0);
            check("no console or page errors (sanitizer)", errors.filter((e) => !/missing-review-image/.test(e)).length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // every assessment shows its framework's own about: the interoperability step too (3B's spii-interop JSON)
            const { page, errors, ctx } = await open("index.html", 1280, 900, { ready: "#view > *" });
            await page.waitForSelector('.i-step[data-step="interop"]');
            await page.click('.i-step[data-step="interop"]');
            await page.waitForFunction(() => /\/interoperability$/.test(location.hash) && document.querySelector("#i-intro"), null, { timeout: 8000 }).catch(() => {});
            const fw = JSON.parse(fs.readFileSync(path.join(SIBLINGS["spii-3b-toolbox-shared-tools"], "data", "frameworks", "spii-interop-v0.5.json"), "utf8"));
            const first = (fw.about || "").split(/\n{2,}/)[0].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
            const paras = await page.locator("#i-intro p:not(:has(button))").allInnerTexts();
            check("Tool: the Interoperability step's “About this self-assessment” is spii-interop-v0.5.json's about", !!fw.about && paras.length === fw.about.split(/\n{2,}/).length && paras[0] === first, JSON.stringify(paras.slice(0, 1)));
            check("Tool: the interop intro's links come from the JSON", (await page.locator('#i-intro a[href="https://surf-ori.github.io/spii-3a-capabilities-interoperability/guidelines/"]').count()) >= 1);
            // H1: the two kinds of interoperability above their sections, named by what they are about
            const parts = await page.locator(".part-head h2").allInnerTexts();
            check("Interop (H1): the sections under “research objects in your service” and “the service”, without the guidelines' part letters", JSON.stringify(parts) === JSON.stringify(fw.sections.map((x) => x.part).filter((x, i, a) => a.indexOf(x) === i).map((k) => fw.parts[k].title)) && parts.length === 2 && /research objects/.test(parts[0]) && !(await page.locator(".section-band h2", { hasText: "Part B" }).count()), JSON.stringify(parts));
            // H2: a concrete question with choices; the ticks set the level they point to
            const f2 = fw.sections.flatMap((x) => x.principles).find((x) => x.guideline === "F2");
            await page.check("#i-scale"); await page.waitForSelector("#p-spii-f2 .levels"); // the ticks set a level when the scale is on
            check("Interop (H2): F2 shows its question under the title", (await page.locator("#p-spii-f2 .p-q").innerText()) === f2.question);
            await page.click("#p-spii-f2 .p-title");
            const boxes = page.locator("#p-spii-f2 [data-choice]");
            check("Interop (H2): F2's choices are the elements of the guidelines", (await boxes.count()) === f2.choices.length && /resource type/.test(await page.locator("#p-spii-f2 fieldset.choices").innerText()));
            for (const id of ["resource-type", "name-or-title", "creator"]) await page.check(`#p-spii-f2 [data-choice="${id}"]`);
            check("Interop (H2): some critical elements ticked: Making progress, with the count", (await page.getAttribute('#p-spii-f2 .lvl[data-level="progress"]', "aria-pressed")) === "true" && /3 of the 6 critical choices ticked/.test(await page.locator("#p-spii-f2 .choice-hint").innerText()));
            for (const id of ["creation-date", "date-of-open-availability", "version"]) await page.check(`#p-spii-f2 [data-choice="${id}"]`);
            check("Interop (H2): all critical elements ticked: Compliant (publisher, if applicable, does not count)", (await page.getAttribute('#p-spii-f2 .lvl[data-level="compliant"]', "aria-pressed")) === "true");
            await page.uncheck('#p-spii-f2 [data-choice="version"]');
            // an answer of one's own: ticked when written, kept, and it leaves the level as the ticks set it
            await page.fill("#p-spii-f2 [data-own]", "dc:identifier with a local id");
            const f2a = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("spii-alignment-poc.v1")); const inf = d.infras.find((i) => i.id === d.lastOpen) || d.infras[0]; return Object.values(inf.alignments).map((a) => a["spii-f2"]).find(Boolean); });
            check("Interop (own answer): a choice of one's own, ticked when written and saved; the level stays Making progress", (await page.isChecked("#p-spii-f2 [data-own-on]")) && f2a && f2a.other === "dc:identifier with a local id" && f2a.otherOn === true && f2a.level === "progress", JSON.stringify(f2a));
            // Part C has questions too: G1.1's critical elements set the level; G1.7's all depend on the service
            await page.click("#p-spii-g1-1 .p-title");
            check("Interop (Part C): G1.1 asks about the API catalogue, with its elements as choices", /What does the API catalogue of your service offer\?/.test(await page.locator("#p-spii-g1-1 fieldset.choices legend").innerText()) && (await page.locator("#p-spii-g1-1 [data-choice]").count()) === 5);
            for (const id of await page.locator("#p-spii-g1-1 [data-choice]").evaluateAll((bs) => bs.slice(0, 4).map((b) => b.dataset.choice))) await page.check(`#p-spii-g1-1 [data-choice="${id}"]`);
            check("Interop (Part C): all critical elements of G1.1 ticked: Compliant (service-meta, where available, does not count)", (await page.getAttribute('#p-spii-g1-1 .lvl[data-level="compliant"]', "aria-pressed")) === "true");
            await page.click("#p-spii-g1-7 .p-title");
            await page.locator("#p-spii-g1-7 [data-choice]").last().check();
            check("Interop (Part C): G1.7's choices all depend on the service: no level set, the hint says so", (await page.locator('#p-spii-g1-7 .lvl[aria-pressed="true"]').count()) === 0 && /choose the level yourself/.test(await page.locator("#p-spii-g1-7 .choice-hint").innerText()));
            // H3: What to do says where this tool does it
            await page.click("#p-spii-g2-1 .p-title");
            check("Interop (H3): G2.1's What to do points to the Describe step's files", /In this tool: .*Describe step.*eosc-service\.json.*Files for your web server/.test(await page.locator("#p-spii-g2-1 .tips.todo").innerText()));
            // G3.2 (SPII 3A draft 0.5): a choice per section of ODCS; a choice says what it reuses, with the answers already given
            await page.click("#p-spii-a1 .p-title");
            await page.check('#p-spii-a1 [data-choice="oai-pmh-to-harvest-a-collection"]');
            await page.click("#p-spii-g3-2 .p-title");
            const g32 = await page.locator("#p-spii-g3-2 fieldset.choices").innerText();
            check("Interop (G3.2): a choice per section of ODCS, each saying what it reuses; Servers shows the answer at A1", (await page.locator("#p-spii-g3-2 [data-choice]").count()) === 12 && /Fundamentals/.test(g32) && /AI context/.test(g32) && /Reuses the machine interfaces of your description\. Your answers: A1: OAI-PMH, to harvest a collection\./.test(g32), g32.slice(0, 600));
            // H5: the data contract of the Describe step follows the answers: version not ticked, so not required
            await page.click('.i-step[data-step="describe"]'); await page.waitForSelector("#view #catalogue-app #view-add:not([hidden])");
            await page.fill("#i-url", "https://repo.example.org/"); await page.waitForTimeout(300);
            const odcs = await page.locator("#a-helpbox .wk-file", { hasText: "metadata.odcs.yaml" }).locator("pre").textContent();
            check("Describe (H5): the data contract follows the interoperability answers (version not in the records: not required)", /^apiVersion: v3\.2\.0$/m.test(odcs) && /- name: version\n\s+logicalType: string\n\s+required: false/.test(odcs) && /- name: title\n\s+logicalType: string\n\s+required: true/.test(odcs), odcs.slice(0, 400));
            check("no console or page errors (interop intro)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // SPII 3A draft 0.5 renumbered G3: answers saved before it are carried over once (G3.4 and G3.7 to G3.3, G3.6 to G3.4, notes of G3.3 and G3.5 to G3.2)
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await routeDS(ctx, true);
            await ctx.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("spii-alignment-poc.v1", JSON.stringify({ infras: [{ id: "old1", name: "Old repository", alignments: { "spii-interop": {
              "spii-g3-2": { level: "progress", note: "contract has the FAIR elements", choices: ["at-least-the-fair-elements-of-part-b-for"] },
              "spii-g3-3": { level: "compliant", note: "made with the harvester" }, "spii-g3-4": { level: "progress", note: "CLI planned", choices: ["automatically-for-example-with-the-data-"] },
              "spii-g3-5": { otherOn: true, other: "OpenAPI" }, "spii-g3-6": { level: "compliant", note: "COAR Notify inbox" }, "spii-g3-7": { note: "SSSOM to DataCite" } } } }], lastOpen: "old1" })); } });
            const page = await ctx.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
            await page.goto(base + "index.html#overview"); await page.waitForSelector("#view > *"); await page.waitForTimeout(300);
            const m = await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("spii-alignment-poc.v1")); return { flag: d.g3v05, a: d.infras.find((i) => i.id === "old1").alignments["spii-interop"] }; });
            check("G3 draft 0.5: old answers carried over once (levels and notes; old ticks dropped)", m.flag === true &&
              m.a["spii-g3-2"].level === "progress" && !m.a["spii-g3-2"].choices && /^contract has the FAIR elements\n\(G3\.3 before draft 0\.5\) made with the harvester\n\(G3\.5 before draft 0\.5\) Something else: OpenAPI$/.test(m.a["spii-g3-2"].note) &&
              m.a["spii-g3-3"].level === "progress" && /^\(G3\.4 before draft 0\.5\) CLI planned\n\(G3\.7 before draft 0\.5\) SSSOM to DataCite$/.test(m.a["spii-g3-3"].note) && !m.a["spii-g3-3"].choices &&
              m.a["spii-g3-4"].level === "compliant" && /COAR Notify inbox/.test(m.a["spii-g3-4"].note) && !m.a["spii-g3-5"] && !m.a["spii-g3-6"] && !m.a["spii-g3-7"], JSON.stringify(m));
            await page.reload(); await page.waitForSelector("#view > *");
            const again = await page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras.find((i) => i.id === "old1").alignments["spii-interop"]["spii-g3-3"]);
            check("G3 draft 0.5: the carry-over runs only once", again.level === "progress" && /CLI planned/.test(again.note), JSON.stringify(again));
            check("no page errors (G3 carry-over)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // built-in frameworks look the same after sanitizing
            const { page, ctx } = await open("old/index.html");
            const same = await page.evaluate(() => FRAMEWORKS.every((f) => {
                const tmp = document.createElement("div");
                tmp.appendChild(sanitized_fragment(f.aboutHtml));
                const raw = document.createElement("div");
                raw.innerHTML = f.aboutHtml;
                return tmp.textContent === raw.textContent && tmp.querySelectorAll("a, strong, em, p").length === raw.querySelectorAll("a, strong, em, p").length;
            }));
            check("built-in About texts are unchanged by the sanitizer", same);
            await ctx.close();
        }
        {
            // Nida: dropdown, score chart, embed, autosave
            const { page, errors, ctx } = await open("old/index.html");
            const groups = await page.$$eval("#framework-select optgroup", (gs) => gs.map((g) => g.label + ":" + [...g.querySelectorAll("option")].map((o) => o.value).join(",")));
            check("dropdown: Default (POSI) and Other alignment frameworks without the SPII frameworks", groups.join("|") === "Default:posi|Other alignment frameworks:gorc,fair,bd,osr,7gpri,care,forest", groups.join("|"));
            const first = page.locator("#framework-panel-posi details[id^=principle-posi-]").first();
            await first.locator("summary").click();
            await first.locator('.status-card[data-status="high-adoption"]').click();
            check("summary heading: Self-assessment score", (await page.locator("#summary-heading-posi").innerText()).trim() === "Alignment summary: 100%");
            check("the score is explained on the page", /from Low alignment \(0%\) to High alignment \(100%\)/.test(await page.locator("#framework-panel-posi .summary-explanation").innerText()));
            const chart = page.locator("#summary-chart-posi");
            check("chart: one bar per section with a legend", (await chart.innerText()).includes("Governance") && (await chart.innerText()).includes("Not answered") && (await chart.innerText()).includes("Complementary Principles"));
            check("relative is the default", (await page.locator('#framework-panel-posi .chart-mode[data-mode="relative"]').getAttribute("aria-pressed")) === "true");
            const width = () => chart.locator('span[title^="High alignment"]').first().evaluate((el) => el.style.width);
            const rel = await width();
            await page.click('#framework-panel-posi .chart-mode[data-mode="absolute"]');
            const abs = await width();
            check("switching to absolute changes the bars", rel === "14.29%" && abs === "12.5%" && (await page.locator('#framework-panel-posi .chart-mode[data-mode="absolute"]').getAttribute("aria-pressed")) === "true", rel + " / " + abs);
            await page.click('#framework-panel-posi .chart-mode[data-mode="relative"]');
            await page.click("#framework-panel-posi .chart-embed");
            const code = await page.inputValue("#embed-code");
            check("embed dialog gives a self-contained snippet", (await page.$eval("#embed-dialog", (d) => d.open)) && code.startsWith("<div") && code.includes("Alignment summary: 100%") && code.includes("spii-1b-principles-alignment-tool"));
            await page.keyboard.press("Escape");
            check("badge is titled self-assessment score", (await page.evaluate(() => build_badge_svg_markup(state))).includes("POSI alignment summary"));
            // autosave
            await page.fill("#infra-name", "Saved Repo");
            await page.waitForTimeout(500);
            await page.reload();
            await page.waitForSelector("#app > *");
            check("answers and description survive a reload", (await page.inputValue("#infra-name")) === "Saved Repo" && (await page.locator("#summary-heading-posi").innerText()).trim() === "Alignment summary: 100%");
                        await page.click("#settings-btn");
            check("the saving is explained in Settings", /saved automatically in this browser/.test(await page.locator("#settings-dialog .saved-note").innerText()));
            page.once("dialog", (d) => d.accept());
            await page.click("#settings-dialog .start-new");
            await page.waitForTimeout(400);
            await page.reload();
            await page.waitForSelector("#app > *");
            check("Start a new alignment clears it", (await page.inputValue("#infra-name")) === "" && /\(0\/23 scored\)$/.test(await page.locator('#framework-select option[value="posi"]').innerText()));
            check("Export menu: Save alignment to a file", /Save alignment to a file \(JSON\)/.test(await page.locator("#export-report-btn").innerText()));
            check("no console or page errors (Nida)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        if (fs.existsSync(SIBLINGS["eosc-services-catalog"])) {
            // The one app (December 2026): the catalogue as Overview, the providers' three steps, Describe -> Principles -> Interoperability
            const { page, errors, ctx } = await open("index.html#overview", 1280, 900, { ready: "#view > *" });
            await page.waitForSelector("#view #catalogue-app #cards article");
            const services = await page.locator("#view #catalogue-app #cards article").count();
            check("One app: the Overview lists the catalogue's services, the tabs only Overview and + Add", services > 5 && (await page.locator(".tab").count()) === 2, services + " services");
            await page.click(".tab.add"); await page.waitForSelector(".routes");
            await page.click('[data-new="describe"]'); await page.waitForSelector("#view #catalogue-app #view-add:not([hidden])");
            check("One app: Describe a new infrastructure opens the catalogue's form in its Describe step", /\/describe$/.test(new URL(page.url()).hash) && (await page.locator('.i-step[data-step="describe"][aria-current="step"]').count()) === 1, page.url());
            // the basic description is the app's own first card, the same as in the assessments; the form's own fields follow it
            check("One app (H7): Describe starts with the same basic card as the assessments; the form's own fields for it are hidden", (await page.locator("#i-basic #i-name, #i-basic #i-url, #i-basic #i-date, #i-basic #i-who, #i-basic #i-desc").count()) === 5 && !(await page.locator("#a-name").isVisible()) && !(await page.locator("#a-desc").isVisible()) && !(await page.locator("#f-principles").isVisible()));
            await page.fill("#i-name", "One App <b>Test</b>"); await page.fill("#i-desc", "A test of the one app"); await page.fill("#i-url", "https://one-app.example.org/");
            check("One app (H7): what is typed in the card goes into the description", (await page.inputValue("#a-name")) === "One App <b>Test</b>" && (await page.inputValue("#a-desc")) === "A test of the one app" && (await page.inputValue("#a-web")) === "https://one-app.example.org/");
            check("One app (H4): the files for the web server are help apart from the form, with the data contract", (await page.locator("#a-helpbox .wk-file b", { hasText: "metadata.odcs.yaml" }).count()) === 1 && (await page.locator("#add-form > fieldset #a-wellknown").count()) === 0);
            check("One app (one bar): the form's own Save, Send and next steps give way to the app's bar, between the form and the files it makes", !(await page.locator("#a-save").isVisible()) && !(await page.locator("#a-next").isVisible()) && (await page.locator("#a-host-bar .i-next #i-save").count()) === 1 && (await page.locator(".i-next").count()) === 1 && await page.evaluate(() => { const b = document.querySelector("#a-host-bar"), h = document.querySelector("#a-helpbox"); return !!(b.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING); }));
            check("One app (progress): Describe shows how many required fields are filled in", /\d+ of \d+ required fields filled in/.test(await page.locator("#i-stepbar .i-progress").innerText()));
            await page.evaluate(() => document.getElementById("a-save").click()); await page.waitForFunction(() => (JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras[0] || {}).serviceId);
            const st = await page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")));
            const inf = st.infras[0];
            check("One app: saving the description links the infrastructure to its service, with its name", st.infras.length === 1 && /^surf-node:servicebundle:/.test(inf.serviceId || "") && inf.name === "One App <b>Test</b>", JSON.stringify(inf).slice(0, 200));
            check("One app: the tab and the step bar show the name as text", (await page.locator(".tab b, .i-stepbar b").count()) === 0 && (await page.locator(".tab", { hasText: "One App <b>Test</b>" }).count()) === 1 && (await page.locator('.i-step[data-step="describe"].done').count()) === 1);
            await page.click("#i-next"); await page.waitForSelector("#i-principles .p-row");
            check("One app: Next goes to the Principles step, on POSI", /\/principles$/.test(new URL(page.url()).hash) && /POSI/.test(await page.locator("#i-fw").innerText()), page.url());
            await page.locator("#i-principles .p-row").first().locator("button.lvl").last().click().catch(() => {});
            await page.click('.i-step[data-step="interop"]'); await page.waitForSelector("#i-check");
            check("One app: the Interoperability step has the guidelines and the automatic checks", /\/interoperability$/.test(new URL(page.url()).hash) && /Interoperability/.test(await page.locator("#i-fw").innerText()) && (await page.locator("#i-check-run").count()) === 1);
            await page.click('.i-step[data-step="describe"]'); await page.waitForSelector("#view #catalogue-app #view-add:not([hidden])");
            check("One app: back in Describe, the form still holds the description", (await page.inputValue("#a-name")) === "One App <b>Test</b>" && (await page.inputValue("#i-name")) === "One App <b>Test</b>");
            // G18: in the Overview a service's detail is for researchers; Edit a copy starts a new infrastructure from it
            await page.click(".tab >> nth=0"); await page.waitForSelector("#view #catalogue-app #view-catalogue:not([hidden])");
            await page.locator('#view #catalogue-app #cards article[data-id="research-drive"]').click(); await page.waitForSelector("#detail[open]");
            const name = (await page.locator("#d-title").innerText()).trim();
            check("One app (G18): the detail has no assessments or provider actions, but Edit a copy; opening it adds no tab", (await page.locator("#detail [data-act], #d-assess").count()) === 0 && await page.locator("#d-copy").isVisible() && (await page.locator(".tab").count()) === 3);
            await page.click("#d-copy"); await page.waitForSelector("#view #catalogue-app #view-add:not([hidden])");
            check("One app (G18): Edit a copy opens “Copy of …” as a new infrastructure, in Describe", (await page.inputValue("#a-name")) === "Copy of " + name && (await page.inputValue("#i-name")) === "Copy of " + name && (await page.locator(".tab").count()) === 4 && /\/describe$/.test(new URL(page.url()).hash), page.url());
            await page.fill("#i-name", "Drive of our own");
            check("One app (G19): the name changes the tab and the address while typing", (await page.locator(".tab[aria-current=page]").innerText()).trim() === "Drive of our own" && new URL(page.url()).hash === "#drive-of-our-own/describe", page.url());
            await page.click("#i-next"); await page.waitForSelector("#i-principles .p-row");
            const svc = (await page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras)).find((i) => i.name === "Drive of our own");
            await page.waitForFunction(() => document.querySelector("#i-url") && document.querySelector("#i-url").value);
            check("UX: Landing page, description and landscape come from the Describe step", /^https?:/.test(await page.inputValue("#i-url")) && (await page.inputValue("#i-desc")).length > 0 && /^surf-node:servicebundle:/.test(svc.serviceId || ""), JSON.stringify(svc).slice(0, 200));
            check("UX: Assessment date, Filled in by, and the assessment framework as text (no choice there)", JSON.stringify((await page.locator(".fields label, .fields .field-label").allInnerTexts()).map((x) => x.replace(/\s+/g, " ").trim().toLowerCase())) === JSON.stringify(["landing page", "assessment date", "filled in by", "assessment framework", "use a scale (a level per principle)"]) && (await page.locator("#i-fw").evaluate((e) => e.tagName)) === "DIV", JSON.stringify(await page.locator(".fields label, .fields .field-label").allInnerTexts()));
            await page.fill("#i-desc", "Changed in the assessment"); await page.waitForTimeout(700);
            const mine = await page.evaluate((id) => (JSON.parse(localStorage.getItem("eosc-catalogue.mine.v1")) || []).find((b) => b.id === id), svc.serviceId);
            check("UX: a change in the assessment goes to the service's description", mine && mine.service.description === "Changed in the assessment");
            check("UX: one bar at the bottom: Save, and What's next with the steps not yet complete, the next one first", /What's next/.test(await page.locator(".i-next").innerText()) && /^3\. Interoperability/.test(await page.locator("#i-next").innerText()) && (await page.locator(".i-next #i-save").count()) === 1);
            await page.click("#i-save"); await page.waitForTimeout(200);
            check("UX: the Save menu does not scroll sideways (its texts wrap)", await page.evaluate(() => { const m = document.getElementById("export-menu"); return m.matches(":popover-open") && m.scrollWidth <= m.clientWidth; }));
            await page.keyboard.press("Escape");
            await page.click('.i-step[data-step="describe"]'); await page.waitForSelector("#view #catalogue-app #view-add:not([hidden])");
            check("UX: Describe shows it too, and its button saves and goes on", (await page.inputValue("#a-desc")) === "Changed in the assessment" && (await page.inputValue("#i-desc")) === "Changed in the assessment" && /^2\. Principles/.test(await page.locator("#i-next").innerText()) && (await page.locator(".i-next").count()) === 1);
            await page.click("#i-next"); await page.waitForSelector("#i-principles .p-row");
            // + Add assessment (expert mode): the frameworks dialog with all frameworks; the one chosen is a step of its own
            check("UX (G12): no + Add assessment in simple mode", !(await page.locator("#i-add-assessment").isVisible()));
            await expertMode(page);
            await page.click("#i-add-assessment"); await page.waitForSelector("#dlg-framework[open]");
            const allIds = await page.locator("#fw-select .fw-opt").evaluateAll((os) => os.map((o) => o.dataset.id));
            check("UX: + Add assessment offers all frameworks", /Add an assessment/.test(await page.locator("#fw-title").innerText()) && allIds.includes("fair") && allIds.some((id) => /^spii-interop/.test(id)), allIds.join());
            await page.click('#fw-select .fw-opt[data-id="fair"]'); await page.click("#fw-save"); await page.waitForSelector("#i-principles .p-row");
            check("UX: the added assessment is a step with its own address and framework", /\/assessment-fair$/.test(new URL(page.url()).hash) && /FAIR/.test(await page.locator("#i-fw").innerText()) && (await page.locator('.i-step[data-step="fw:fair"][aria-current="step"]').count()) === 1, page.url());
            await page.reload(); await page.waitForSelector("#i-principles .p-row");
            check("UX: it stays after a reload", /FAIR/.test(await page.locator("#i-fw").innerText()));
            page.once("dialog", (d) => d.accept());
            await page.click('.i-step-x[data-drop="fair"]'); await page.waitForSelector('.i-step[data-step="principles"][aria-current="step"]');
            check("UX: an added assessment can be removed again", (await page.locator('.i-step[data-step="fw:fair"]').count()) === 0);
            await page.click('.i-step[data-step="interop"]'); await page.waitForSelector("#i-check");
            await page.locator(".p-row .p-title").first().click();
            check("UX: a guideline shows what to do", /What to do/.test(await page.locator(".p-row .tips.todo").first().innerText()));
            // UX round 2 (16 Dec): the weekly check as a start (a catalogue service, here through 3B's #check= link), one Export, achievements, the end
            await page.goto(base + "index.html?again=1#check=" + encodeURIComponent("https://www.surf.nl/en/services/storage-data-management/data-archive") + "&service=data-archive");
            await page.waitForSelector("#i-check");
            await page.waitForFunction(() => /weekly check/.test(document.querySelector("#i-check-status").textContent), null, { timeout: 10000 });
            const da = (await page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras)).find((i) => i.serviceId === "surf-node:servicebundle:data-archive");
            const filledW = Object.values(da.alignments["spii-interop"] || {}).filter((x) => x.level && /^Checked automatically by SPII 3B\. Weekly check of/.test(x.note)).length;
            check("UX2: the Interoperability step starts from the weekly check's answers (marked as the check's), its scale off by default (a checkbox)", /\/interoperability$/.test(new URL(page.url()).hash) && filledW > 10 && !(await page.isChecked("#i-scale")) && (await page.locator("#i-scale[role=switch]").count()) === 0, filledW + " filled");
            await page.click("#btn-export"); await page.waitForSelector("#spii-export-menu [data-export]");
            check("UX2: Export (expert mode) in an infrastructure of the catalogue: the joint summary", (await page.locator("#spii-export-menu [data-export]").count()) === 4 && !(await page.evaluate(() => document.querySelector("#export-menu").matches(":popover-open"))));
            await page.keyboard.press("Escape");
            // every guideline but one answered (a level and a reflection), then the last one by hand
            await page.evaluate(() => {
              const d = JSON.parse(localStorage.getItem("spii-alignment-poc.v1")), inf = d.infras.find((i) => i.serviceId === "surf-node:servicebundle:data-archive");
              const rows = [...document.querySelectorAll("#i-principles .p-row")].map((r) => r.id.slice(2)), a = inf.alignments["spii-interop"] = inf.alignments["spii-interop"] || {};
              rows.slice(1).forEach((pid) => { a[pid] = Object.assign({ level: "compliant" }, a[pid], { note: (a[pid] && a[pid].note) || "Seen in our documentation." }); if (!a[pid].level) a[pid].level = "compliant"; });
              delete a[rows[0]]; localStorage.setItem("spii-alignment-poc.v1", JSON.stringify(d));
            });
            // the principles too, so that every step is complete at the end
            const posiIds = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "frameworks", "posi-v2.0.json"), "utf8")).sections.flatMap((x) => x.principles.map((q) => q.id));
            await page.evaluate((ids) => {
              const d = JSON.parse(localStorage.getItem("spii-alignment-poc.v1")), inf = d.infras.find((i) => i.serviceId === "surf-node:servicebundle:data-archive");
              inf.alignments.posi = Object.fromEntries(ids.map((id) => [id, { note: "Our practice, with evidence." }])); localStorage.setItem("spii-alignment-poc.v1", JSON.stringify(d));
            }, posiIds);
            await page.reload(); await page.waitForSelector("#i-principles .p-row");
            if (!(await page.isChecked("#i-scale"))) { await page.check("#i-scale"); await page.waitForSelector("#i-principles .p-row .lvl"); } // levels, as the weekly check filled them in
            const first = page.locator("#i-principles .p-row").first();
            await first.locator(".lvl").first().click();
            if (!(await first.locator(".p-more").count())) await first.locator(".p-title").click();
            await first.locator("textarea.note").fill("We have no API catalogue yet; it is planned.");
            const ach = await page.waitForFunction(() => [...document.querySelectorAll(".achieve")].some((e) => /Interoperability assessed/.test(e.textContent)), null, { timeout: 8000 }).then(() => true).catch(() => false);
            check("UX2: a completed step shows an achievement", ach);
            check("UX2: the last step's button is Finish", /Finish/.test(await page.locator("#i-next").innerText()));
            await page.click("#i-next"); await page.waitForSelector("#dlg-finish[open]");
            check("UX2: Finish goes back to the service's detail, with a dialog to save the summary and propose it for review", (await page.locator("#detail[open]").count()) === 1 && (await page.locator("#fin-export").count()) === 1 && (await page.locator("#fin-propose").count()) === 1 && /Well done: every step is complete/.test(await page.locator("#fin-title").innerText()));
            await page.locator("#dlg-finish [data-close]").last().click();
            check("UX2: the card shows the achievements as badges (all three steps complete)", (await page.locator('#cards article[data-id="data-archive"] .badges img').count()) === 3, String(await page.locator('#cards article[data-id="data-archive"] .badges img').count()));
            check("no console or page errors (one app)", errors.length === 0, JSON.stringify(errors));
            await ctx.close();
        }
        {
            // F1: the checks API of 3B is asked first (here a fake one on this computer, ?checks=); a link may not point elsewhere
            const API = "http://127.0.0.1:9/api/check";
            const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
            await routeDS(ctx);
            const posted = [];
            await ctx.route("https://tool.example.test/**", (r) => r.fulfill({ status: 404, body: "" })); // the browser's own checks stay here
            const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST" };
            await ctx.route(API, (r) => {
                if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
                if (r.request().method() === "GET") return r.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: '{"post":"POST /api/check"}' });
                posted.push(r.request().postDataJSON());
                return r.fulfill({ status: 200, headers: CORS, contentType: "application/json", body: JSON.stringify({ checkedOn: "2026-12-17T06:00:00+00:00", address: "https://tool.example.test/", guidelinesResults: { "G1.1": { verdict: "valid", checks: [{ observed: "an API catalogue, <b>from the server</b>" }] }, "F1": { verdict: "not-checked", checks: [] } } }) });
            });
            const page = await ctx.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(e.message));
            await page.goto(base + "index.html?checks=" + encodeURIComponent(API) + "#add"); await page.waitForSelector(".routes");
            await page.click('[data-new="interop"]'); await page.waitForSelector("#i-check-run");
            await page.fill("#i-check-addr", "https://tool.example.test/"); await page.click("#i-check-run");
            await page.waitForFunction(() => /checks API/.test(document.querySelector("#i-check-status") && document.querySelector("#i-check-status").textContent), null, { timeout: 15000 });
            const a = (await page.evaluate(() => JSON.parse(localStorage.getItem("spii-alignment-poc.v1")).infras[0].alignments))["spii-interop"] || {};
            check("F1: the checks API is asked first, with the address; its report fills in the answers", posted.length === 1 && posted[0].address === "https://tool.example.test/" && a["spii-g1-1"] && a["spii-g1-1"].level === "compliant" && /^Checked automatically by SPII 3B\. On 2026-12-17: an API catalogue, <b>from the server<\/b>/.test(a["spii-g1-1"].note) && !a["spii-f1"], JSON.stringify(a).slice(0, 300));
            check("F1: the status says the checks API checked it; the note is text", /by SPII 3B's checks API/.test(await page.locator("#i-check-status").innerText()) && (await page.locator("#i-principles b b, .chosen b b").count()) === 0);
            check("no page errors (checks API)", errors.length === 0, JSON.stringify(errors));
            const evil = await ctx.newPage(); const reqs = [];
            evil.on("request", (r) => { if (new URL(r.url()).hostname === "evil.example") reqs.push(r.url()); });
            await evil.goto(base + "index.html?checks=" + encodeURIComponent("https://evil.example/api/check") + "#add"); await evil.waitForSelector(".routes");
            await evil.click('[data-new="interop"]'); await evil.waitForSelector("#i-check-run");
            await evil.fill("#i-check-addr", "https://tool.example.test/"); await evil.click("#i-check-run"); await evil.waitForTimeout(1500);
            check("F1: ?checks= pointing to another site is ignored", reqs.length === 0, reqs.join());
            await ctx.close();
        }
    } finally {
        await browser.close();
        server.close();
    }
}
