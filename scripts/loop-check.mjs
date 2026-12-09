import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = 4179;
const url = `http://127.0.0.1:${port}`;
const demo = "Please break it into steps and give examples.";

const vite = spawn(
  "npx",
  ["vite", "--port", String(port), "--strictPort", "--host", "127.0.0.1"],
  { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
);

let viteLog = "";
vite.stdout.on("data", (chunk) => {
  viteLog += chunk.toString();
});
vite.stderr.on("data", (chunk) => {
  viteLog += chunk.toString();
});

try {
  await waitForUrl(url);
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
    defaultViewport: { width: 600, height: 340, deviceScaleFactor: 2 },
  });
  try {
    await run(browser);
  } finally {
    await browser.close();
  }
} catch (error) {
  console.error(viteLog);
  vite.kill("SIGTERM");
  throw error;
}
vite.kill("SIGTERM");

async function run(browser) {
  const page = await browser.newPage();
  await page.goto(url, { waitUntil: "networkidle0" });
  await page.waitForSelector("[data-testid=paste]");

  const title = await page.title();
  assert(title === "Keen", `window title should be Keen, got ${title}`);
  const placeholder = await page.$eval("[data-testid=paste]", (el) => el.getAttribute("placeholder"));
  assert(placeholder === "Paste something fuzzy…", `placeholder was ${placeholder}`);

  const buttons = await page.$$eval("button", (nodes) => nodes.map((node) => node.textContent || ""));
  assert(!buttons.some((label) => /paste/i.test(label)), "a Paste button is on screen");
  await page.waitForSelector("[data-testid=hints]");
  const hint = await page.$eval("[data-testid=hints]", (el) => el.textContent || "");
  assert(!/footer/i.test(hint), "hints should be the fading key line");
  assert(hint.includes("Enter"), "first-summon key hint missing");

  const shakeBefore = await page.$eval("[data-testid=match-list]", (el) => el.dataset.shake);
  assert(shakeBefore === "0", "empty summon should not shake");

  await page.focus("[data-testid=paste]");
  await page.keyboard.type(demo);
  await page.waitForFunction(
    () => [...document.querySelectorAll("[data-testid=match]")].map((el) => el.dataset.term).join(",") === "decompose,few-shot",
  );
  const idleMarks = await page.$$eval(".layer mark", (nodes) => nodes.map((node) => node.textContent));
  assert(idleMarks.length === 0, `paste should stay clear until a row is focused, saw ${idleMarks.join(", ")}`);
  await mkdir("/tmp/keen-shots", { recursive: true });
  await page.screenshot({ path: "/tmp/keen-shots/matches.png" });

  await page.keyboard.press("Tab");
  const selected = await page.$eval("[data-testid=match][aria-selected=true]", (el) => ({
    term: el.dataset.term,
    gloss: el.querySelector("[data-testid=gloss]")?.textContent || "",
    text: el.innerText,
  }));
  const underlined = await page.$$eval(".layer mark", (nodes) => nodes.map((node) => node.textContent));
  assert(underlined.length === 1 && underlined[0] === "break it into steps", `expected one underline, saw ${underlined.join(", ")}`);
  assert(selected.term === "decompose", `tab landed on ${selected.term}`);
  assert(selected.gloss.length > 0, "focused row should show a gloss");
  assert(selected.text.includes("break it into steps"), "focused row should show the fuzzy span");
  assert(selected.text.includes("decompose"), "focused row should show the sharp term");

  const unfocused = await page.$$eval("[data-testid=match][aria-selected=false]", (nodes) =>
    nodes.map((node) => node.innerText),
  );
  assert(unfocused.length === 1, "the other row should stay visible");
  assert(!unfocused[0].includes("→"), "bad→good stays on the focused row");

  await page.keyboard.press("Enter");
  await page.waitForFunction(() => {
    const value = document.querySelector("[data-testid=paste]")?.value || "";
    return value.includes("decompose") && !value.includes("break it into steps");
  });
  await page.waitForSelector("[data-testid=trail]");
  const order = await page.evaluate(() =>
    [...document.querySelectorAll("[data-testid=paste], [data-testid=match-list], [data-testid=trail]")].map(
      (el) => el.getAttribute("data-testid"),
    ),
  );
  assert(order.join(",") === "paste,match-list,trail", `trail should follow the list, saw ${order.join(",")}`);
  await page.waitForSelector("[data-testid=snap]");
  const sharpened = await page.$eval("[data-testid=paste]", (el) => el.value);
  assert(sharpened === "Please decompose and give examples.", `applied text was ${sharpened}`);
  await page.screenshot({ path: "/tmp/keen-shots/applied.png" });

  await page.keyboard.down("Control");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Control");
  await page.waitForFunction(() => window.__KEEN_DISMISS?.mode === "commit");
  const committed = await page.evaluate(() => window.__KEEN_DISMISS);
  assert(committed.text === sharpened, "copy-back should put the sharpened text on the clipboard path");
  assert(committed.replaceSelection === false, "typed text is not an original selection");

  await page.evaluate(() => window.__KEEN_TEST__.summon("give examples", true));
  await page.waitForFunction(() => document.querySelector("[data-testid=paste]")?.value === "give examples");
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => (document.querySelector("[data-testid=paste]")?.value || "").includes("few-shot"));
  await page.keyboard.down("Control");
  await page.keyboard.press("Enter");
  await page.keyboard.up("Control");
  await page.waitForFunction(() => window.__KEEN_DISMISS?.replaceSelection === true);
  const replaced = await page.evaluate(() => window.__KEEN_DISMISS);
  assert(replaced.text.includes("few-shot"), "selection commit should copy the sharpened selection");

  await page.evaluate((sentence) => window.__KEEN_TEST__.summon(sentence, false), demo);
  await page.waitForFunction(
    () => document.querySelectorAll("[data-testid=match]").length === 2,
  );
  await page.keyboard.press("Tab");
  await page.keyboard.type("few");
  await page.waitForFunction(
    () => [...document.querySelectorAll("[data-testid=match]")].map((el) => el.dataset.term).join(",") === "few-shot",
  );
  const beforeMiss = Number(await page.$eval("[data-testid=match-list]", (el) => el.dataset.shake));
  await page.keyboard.type("zzz");
  await page.waitForFunction(() => document.querySelectorAll("[data-testid=match]").length === 0);
  const afterMiss = Number(await page.$eval("[data-testid=match-list]", (el) => el.dataset.shake));
  assert(afterMiss === beforeMiss + 1, "a filter miss should shake once");
  const quiet = await page.$eval("body", (el) => el.innerText);
  assert(!/glossary|no matches|browse/i.test(quiet), "a miss should stay quiet");

  await page.evaluate(() => {
    window.__KEEN_TEST__.setLatest(
      [
        {
          term: "role",
          patterns: ["hello"],
          bad: "hello",
          good: "role",
          visual: "ink",
          gloss: "Set who is speaking.",
        },
      ],
      "rev-stale",
    );
  });
  await page.waitForSelector("[data-testid=refresh]");
  const beforeRefresh = await page.evaluate(() => window.__KEEN_TEST__.state().snapshotRevision);
  await page.click("[data-testid=refresh]");
  const afterRefresh = await page.evaluate(() => window.__KEEN_TEST__.state().snapshotRevision);
  assert(beforeRefresh === afterRefresh, "refresh must not jump the pack mid-paste");

  await page.keyboard.press("Escape");
  await page.waitForFunction(() => window.__KEEN_DISMISS?.mode === "abort");
  const kept = await page.evaluate(() => window.__KEEN_TEST__.state().paste);
  assert(kept.length > 0, "Esc keeps the draft until the next summon");

  await page.evaluate(() => window.__KEEN_TEST__.summon("", false));
  await page.waitForFunction(() => document.querySelector("[data-testid=paste]")?.value === "");
  const matchesAfterEmpty = await page.$$("[data-testid=match]");
  assert(matchesAfterEmpty.length === 0, "an empty summon must not list the pack");

  const reduced = await browser.newPage();
  await reduced.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await reduced.goto(url, { waitUntil: "networkidle0" });
  const duration = await reduced.evaluate(() => {
    const probe = document.createElement("div");
    probe.className = "shell arrive";
    document.body.appendChild(probe);
    const value = getComputedStyle(probe).animationDuration;
    probe.remove();
    return value;
  });
  assert(
    duration === "0.01ms" || duration === "1e-05s",
    `reduced motion should cut animation, got ${duration}`,
  );

  console.log("keen loop ok");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForUrl(target) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (vite.exitCode != null) {
      throw new Error(`vite exited ${vite.exitCode}\n${viteLog}`);
    }
    try {
      const response = await fetch(target);
      if (response.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 150));
  }
  throw new Error(`vite did not start\n${viteLog}`);
}
