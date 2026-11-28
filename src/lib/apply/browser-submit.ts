interface PageLike {
  goto(url: string, opts: { waitUntil: "domcontentloaded" }): Promise<unknown>;
  locator(selector: string): {
    count(): Promise<number>;
    first(): {
      fill(value: string): Promise<void>;
      setInputFiles(file: { name: string; mimeType: string; buffer: Buffer }): Promise<void>;
      click(): Promise<void>;
    };
  };
}

interface BrowserLike {
  newPage(): Promise<PageLike>;
  close(): Promise<void>;
}

function cssAttr(name: string): string {
  return name.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function loadPlaywright(): Promise<{ chromium: { launch(opts: { headless: boolean }): Promise<BrowserLike> } }> {
  const importer = new Function("specifier", "return import(specifier)") as (
    specifier: string
  ) => Promise<{ chromium: { launch(opts: { headless: boolean }): Promise<BrowserLike> } }>;
  return importer("playwright-core");
}

export async function submitWithBrowser(options: {
  url: string;
  fields: { name: string; value: string }[];
  resumePdf: Buffer;
  resumeFilename: string;
}): Promise<{ ok: boolean; message: string }> {
  let browser: BrowserLike | null = null;
  try {
    const mod = await loadPlaywright();
    browser = await mod.chromium.launch({ headless: true });
    const page = await browser.newPage();
    await page.goto(options.url, { waitUntil: "domcontentloaded" });
    for (const field of options.fields) {
      if (!field.name || !field.value) continue;
      const selector = `input[name="${cssAttr(field.name)}"], textarea[name="${cssAttr(field.name)}"]`;
      const loc = page.locator(selector);
      if ((await loc.count()) > 0) await loc.first().fill(field.value);
    }
    const file = page.locator('input[type="file"][name="resume"], input[type="file"]');
    if ((await file.count()) > 0) {
      await file.first().setInputFiles({
        name: options.resumeFilename,
        mimeType: "application/pdf",
        buffer: options.resumePdf,
      });
    }
    const submit = page.locator('button[type="submit"], button#btn-submit, input[type="submit"]');
    if ((await submit.count()) === 0) {
      return { ok: false, message: "Opened the form but did not find a submit button." };
    }
    await submit.first().click();
    return { ok: true, message: "Submitted through the public application form in a headless browser." };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Browser submit failed";
    if (/cannot find module|playwright-core/i.test(message)) {
      return {
        ok: false,
        message:
          "Live Lever and Ashby submit needs the optional playwright-core package and Chromium. Dry-run still lists every field. Install with: npm install playwright-core && npx playwright install chromium",
      };
    }
    return { ok: false, message };
  } finally {
    await browser?.close().catch(() => undefined);
  }
}
