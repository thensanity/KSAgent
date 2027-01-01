import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { join } from 'node:path'

const port = 5287
const server = spawn(process.execPath, ['server.mjs'], {
  env: { ...process.env, PORT: port, KS_DB: ':memory:', OPENAI_API_KEY: '', STRIPE_TEST_SECRET: '' },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'inherit'],
})
let browser
const base = 'http://127.0.0.1:' + port
const errors = []
try {
  await once(server.stdout, 'data')
  const local = join(process.env.PROGRAMFILES || '', 'Google', 'Chrome', 'Application', 'chrome.exe')
  const executablePath = process.env.BROWSER_PATH || (existsSync(local) ? local : undefined)
  browser = await chromium.launch({ headless: true, executablePath })
  mkdirSync('test-results', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  page.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  page.setDefaultTimeout(5000)
  const btn = (name) => page.getByRole('button', { name, exact: true }).first().click()
  const wait = (txt) => page.getByText(txt, { exact: true }).first().waitFor()
  const screen = async (name) => {
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: 'test-results/' + name + '.png', fullPage: true })
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
      false,
      name + ' page overflow'
    )
  }
  await page.goto(base)
  await wait('Top opportunities')
  await screen('dashboard')
  await page.setViewportSize({ width: 390, height: 844 })
  await screen('mobile')
  if (!process.argv.includes('--screenshots')) {
    await btn('Review')
    await wait('Estimated incremental profit')
    await btn('Approve for follow-up')
    await btn('Outcome')
    await btn('Save outcome')
    await page.getByText('Outcome recorded').waitFor()
    await btn('Run agents')
    await wait('Outreach experiment')
    await wait('Review history')
    await screen('agents')
    await page.goto(base + '/#inbox')
    await wait('Review the upgrade proposal')
    await btn('Resolve')
    await page.getByLabel('Resolution').fill('Checked the proposal.')
    await btn('Save resolution')
    await wait('Task resolved')
    await btn('New task')
    await page.getByLabel('Task title').fill('Confirm proposal terms')
    await btn('Add to inbox')
    await wait('Confirm proposal terms')
    await screen('inbox-mobile')
    await page.goto(base + '/#library')
    await btn('New reference')
    await page.getByLabel('Title', { exact: true }).fill('Warranty coverage')
    await page.getByLabel('Approved answer').fill('Hardware coverage lasts six months.')
    await btn('Save reference')
    await wait('Warranty coverage')
    await screen('library-mobile')
    await page.goto(base + '/#market')
    await btn('Run simulation')
    await wait('Simulated equity')
    await wait('Strategy stress test')
    await screen('market-phone')
    await page.setViewportSize({ width: 1360, height: 950 })
    await screen('market')
    await page.goto(base + '/#assistant')
    await btn('What if we discount 10%?')
    await page.getByText(/At 10% off/).waitFor()
    await page.getByLabel('Ask KSAgent').fill('Library: warranty coverage')
    await btn('Send question')
    await page.getByText(/Hardware coverage lasts six months/).waitFor()
    await screen('assistant')
    await page.getByLabel('Ask KSAgent').fill('Library: unknown topic')
    await btn('Send question')
    await btn('Queue for review')
    await btn('Add to inbox')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.goto(base + '/#opportunities')
    await btn('Review')
    await btn('Record reply')
    await page.getByLabel('Customer reply').fill('Please unsubscribe me')
    await wait('Opt-out')
    await btn('Save reply')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.goto(base + '/#inbox')
    await wait('Review customer reply')
    await screen('inbox')
    await page.goto(base + '/#billing')
    await btn('Save scenario')
    await wait('Saved projections')
    await btn('Simulate Starter plan')
    await btn('Simulate Pro plan')
    await btn('Demo data')
    await page.getByLabel('Email', { exact: true }).fill('tester@example.com')
    await page.getByLabel(/Password/).fill('test-password-123')
    await btn('Create account')
    await page.getByText(/No eligible records yet/).waitFor()
    await page.goto(base + '/#customers')
    await btn('Import CSV')
    await page.locator('input[type=file]').setInputFiles({
      name: 'customers.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'name,contact,consent,product,price,cost\nCasey,casey@example.com,true,Service,320,40\nKai,kai@example.com,false,Membership,420,30\n'
      ),
    })
    await btn('Import 2 customers')
    await wait('Permission needed')
    await wait('Casey')
    await page.goto(base + '/#library')
    await wait('No matching references.')
    await page.goto(base + '/#inbox')
    await page.getByText(/No tasks in this view/).waitFor()
    await page.goto(base + '/#customers')
    await page.reload()
    await wait('Casey')
    await page.goto(base + '/#settings')
    await btn('Sign out')
    await wait('Create account')
    await btn('Sign in')
    await page.getByLabel('Email', { exact: true }).fill('tester@example.com')
    await page.getByLabel(/Password/).fill('test-password-123')
    await page.getByRole('dialog').getByRole('button', { name: 'Sign in', exact: true }).click()
    await wait('Casey')
    assert.deepEqual(errors, [])
  }
  console.log('Browser checks passed')
} finally {
  await browser?.close()
  server.kill()
}
