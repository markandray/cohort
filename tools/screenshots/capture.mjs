import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const clientUrl = process.env.CLIENT_URL ?? 'http://localhost:3000';
const apiUrl = process.env.API_URL ?? 'http://localhost:5000';
const password = process.env.SEED_PASSWORD ?? 'demo-password-123';
const output = new URL('../../docs/screenshots/', import.meta.url);
const viewport = { width: 1280, height: 800 };

async function login(page, email) {
  await page.goto(new URL('/login', clientUrl).href);
  const loginButton = page.getByRole('button', { name: 'Log in', exact: true });
  const signupButton = page.getByRole('button', { name: 'Sign up', exact: true });
  await loginButton.or(signupButton).first().waitFor();
  if (!(await loginButton.isVisible())) {
    throw new Error('/login renders a Sign up form. The Log in submit button is missing.');
  }
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await loginButton.click();
  const dashboardLink = page.getByRole('navigation').getByRole('link', {
    name: 'Dashboard', exact: true,
  });
  await dashboardLink.waitFor();
  if (new URL(page.url()).pathname !== '/dashboard') await dashboardLink.click();
  await page.getByRole('heading', { name: 'Dashboard', exact: true }).waitFor();
}

const captures = [
  {
    file: 'student-dashboard.png',
    email: 'priya.nair@example.com',
    async prepare(page) {
      const section = (title) => page.locator('section').filter({
        has: page.getByRole('heading', { name: title }),
      });
      const overdue = section(/^Overdue/).getByRole('link', { name: /Typography Sketchbook/ });
      const upcoming = section('Upcoming').getByRole('link', { name: /Color Palette Study/ });
      const grade = section('Current grades').getByText('Poster Critique', { exact: true });
      await Promise.all([overdue.waitFor(), upcoming.waitFor(), grade.waitFor()]);
    },
  },
  {
    file: 'grading.png',
    showShortPage: true,
    email: 'anita.rao@example.com',
    async prepare(page) {
      await page.getByRole('link', { name: /Arjun Mehta · Poster Critique/ }).click();
      await page.getByRole('heading', { name: 'Poster Critique', exact: true }).waitFor();
      await page.getByText('94/100', { exact: true }).waitFor();
      await page.getByText('Needs grading', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Grade', exact: true }).click();
      await page.getByLabel('Grade (0-100)', { exact: true }).waitFor();
      await page.getByLabel('Feedback (optional)', { exact: true }).waitFor();
    },
  },
  {
    file: 'admin-invites.png',
    email: 'admin@example.com',
    async prepare(page) {
      await page.getByRole('link', { name: 'Invites', exact: true }).click();
      await page.getByRole('heading', { name: 'Invites', exact: true }).waitFor();
      const list = page.locator('section').filter({
        has: page.getByRole('heading', { name: /^Recent invites/ }),
      });
      await list.getByText(/Used by Mr\. Vikram Shah \(vikram\.shah@example\.com\)/).waitFor();
      for (const status of ['PENDING', 'USED', 'EXPIRED']) {
        await list.getByText(status, { exact: true }).waitFor();
      }
    },
  },
];

async function capture(browser, { file, email, prepare, showShortPage }, deviceScaleFactor) {
  const context = await browser.newContext({
    viewport,
    colorScheme: 'light',
    deviceScaleFactor,
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(12_000);
    await login(page, email);
    await prepare(page);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.scrollTo(0, 0));
    const fullPage = showShortPage && await page.evaluate(
      (maxHeight) => document.documentElement.scrollHeight <= maxHeight,
      viewport.height * 1.5,
    );
    return await page.screenshot({ animations: 'disabled', fullPage });
  } catch (error) {
    throw new Error(`${file} (${email}): ${error.message}`);
  } finally {
    await context.close();
  }
}

async function main() {
  const health = await fetch(new URL('/health', apiUrl), { signal: AbortSignal.timeout(5_000) });
  if (!health.ok) throw new Error(`API health check returned HTTP ${health.status}`);
  const browser = await chromium.launch();
  try {
    const images = [];
    for (const target of captures) {
      let png = await capture(browser, target, 2);
      if (png.length > 400_000) png = await capture(browser, target, 1);
      images.push({ file: target.file, png });
    }

    await mkdir(output, { recursive: true });
    for (const { file, png } of images) {
      await writeFile(new URL(file, output), png);
      console.log(`${file}: ${png.length} bytes`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(`Capture failed: ${error.message}`);
  if (error.cause) console.error(error.cause.message);
  process.exitCode = 1;
});
