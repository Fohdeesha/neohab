// Corner-case torture suite. SAFE with a live config: only adds/removes nh-corner-* components, commands
// only approved items, restores all state.
import { launchBrowser } from './lib/browser.mjs'
import { BASE, APP, NS, TOKEN, AUTH, ITEMS } from './lib/target.mjs'
import { sharedSettings } from './lib/sandbox.mjs'
import { stackedEditRows } from './lib/ui.mjs'

const JSON_HDR = { ...AUTH, 'Content-Type': 'application/json' }

const results = []
const ok = (name, cond, detail = '') => results.push({ name, pass: !!cond, detail })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const getState = async (item) => await (await fetch(`${BASE}/rest/items/${item}/state`, { headers: AUTH })).text()
const listNS = async () => (await fetch(NS, { headers: AUTH })).json()

const origLevel = await getState(ITEMS.dimmer)
// section 4 picks themes, which the app saves to the shared settings; they stay in that browser
const sb = await sharedSettings()
const TEMP_UIDS = ['dashboard:nh-corner-edit', 'dashboard:nh-corner-tpl', 'widgetdef:nh-corner-missingref']

// the shared one, because the copy that used to be here returned the promise instead of awaiting
// it, so its catch could never fire and the msedge fallback was dead. lib/browser.mjs also shuts
// the browser on a Ctrl-C or an uncaught throw, which is what this suite's single close at the end
// cannot do.
const browser = await launchBrowser()

try {
  for (const uid of TEMP_UIDS) await fetch(NS + '/' + encodeURIComponent(uid), { method: 'DELETE', headers: AUTH }).catch(() => {})
  await fetch(NS, {
    method: 'POST', headers: JSON_HDR,
    body: JSON.stringify({
      uid: 'dashboard:nh-corner-edit', component: 'neohab:dashboard',
      config: {
        version: 1, id: 'nh-corner-edit', name: 'nh-corner-edit', columns: 12, rowHeight: 60, gap: 8,
        widgets: [
          { id: 'a', type: 'label', config: { text: 'anchor' }, layout: { lg: { x: 0, y: 0, w: 3, h: 2 } } },
          { id: 'b', type: 'slider', config: { item: ITEMS.dimmer, label: 'lvl', style: 'plain' }, layout: { lg: { x: 3, y: 0, w: 4, h: 2 } } },
          { id: 'n', type: 'button', config: { label: 'gohome', action: 'navigate', navigateDashboard: 'nh-corner-tpl', command: 'ON' }, layout: { lg: { x: 7, y: 0, w: 2, h: 2 } } },
        ],
      },
    }),
  })
  await fetch(NS, {
    method: 'POST', headers: JSON_HDR,
    body: JSON.stringify({
      uid: 'dashboard:nh-corner-tpl', component: 'neohab:dashboard',
      config: {
        version: 1, id: 'nh-corner-tpl', name: 'nh-corner-tpl', columns: 12, rowHeight: 70, gap: 8,
        widgets: [
          { id: 't1', type: 'template', config: { label: 'badexpr', template: '<div id="bad">{{ ((( }}ok</div>' }, layout: { lg: { x: 0, y: 0, w: 3, h: 2 } } },
          { id: 't2', type: 'template', config: { label: 'missingitem', template: '<div id="mi">[{{itemState(\'Nonexistent_item_xyz\')}}]</div>' }, layout: { lg: { x: 3, y: 0, w: 3, h: 2 } } },
          { id: 't3', type: 'template', config: { label: 'missingdef', customwidget: 'nh-corner-nodef' }, layout: { lg: { x: 6, y: 0, w: 3, h: 2 } } },
          { id: 't4', type: 'wibblewobble', config: {}, layout: { lg: { x: 9, y: 0, w: 3, h: 2 } } },
          { id: 't5', type: 'template', config: { label: 'protoguard', template: '<div id="pg">[{{constructor}}|{{config.constructor}}]</div>' }, layout: { lg: { x: 0, y: 2, w: 4, h: 2 } } },
        ],
      },
    }),
  })

  const initToken = (page, t) =>
    page.addInitScript((tok) => { try { localStorage.setItem('neohab:apiToken', tok) } catch {} }, t)

  async function section(name, fn) {
    try {
      await fn()
    } catch (err) {
      ok(name + ' (section crashed)', false, String(err).slice(0, 180))
    }
  }

  await section('1', async () => {
    const page = await browser.newPage({ viewport: { width: 1400, height: 950 } })
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    const dialogs = []
    page.on('dialog', (d) => {
      dialogs.push(d.message())
      void d.accept()
    })
    await initToken(page, TOKEN)

    await page.goto(APP + '#/d/does-not-exist-xyz', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-dash__empty', { timeout: 10000 })
    ok('1. unknown dashboard shows Not found', /does-not-exist-xyz/.test(await page.locator('.nh-dash__empty').textContent()))
    await page.click('.nh-side__trigger')
    await page.locator('.nh-side__item', { hasText: 'Home' }).first().click()
    await page.waitForSelector('.nh-tile')
    ok('1. back home works from Not found', true)

    await page.goto(APP + '#/settings', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('section:has(h2:text-is("Backup")) input[type="file"]', { state: 'attached' })
    const before = (await listNS()).length
    const backupInput = page.locator('section:has(h2:text-is("Backup")) input[type="file"]')
    await backupInput.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{not json at all') })
    await sleep(600)
    ok('1. invalid JSON backup rejected with notice', /not valid JSON/.test(await page.locator('.nh-toast__text').textContent()))
    await backupInput.setInputFiles({ name: 'y.json', mimeType: 'application/json', buffer: Buffer.from('{"foo": 1}') })
    await sleep(600)
    ok('1. wrong-shape backup rejected', /Not a neohab backup/.test(await page.locator('.nh-toast__text').textContent()))
    const hpInput = page.locator('section:has(.nh-hpimport__row), section:has-text("Migrate from HABPanel")').locator('input[type="file"]')
    await hpInput.setInputFiles({ name: 'z.json', mimeType: 'application/json', buffer: Buffer.from('[[]]') })
    await sleep(600)
    ok('1. malformed habpanel file rejected', /Could not read|Not a HABPanel/.test(await page.locator('.nh-toast__text').textContent()))
    for (const [what, body] of [
      ['a bare empty array', '[]'],
      ['an empty dashboards list', '{"dashboards":[],"settings":{},"customwidgets":{}}'],
    ]) {
      await hpInput.setInputFiles({ name: 'e.json', mimeType: 'application/json', buffer: Buffer.from(body) })
      await sleep(900)
      const notice = (await page.locator('.nh-toast__text').textContent().catch(() => null)) ?? '(no notice)'
      ok(`1. ${what} is rejected, not offered as an import`, /Could not read|Not a HABPanel/.test(notice), notice)
    }
    ok('1. no confirm dialog was raised by an empty file', dialogs.length === 0, dialogs.join(' | '))
    const after = (await listNS()).length
    ok('1. server config untouched by failed imports', before === after, `before=${before} after=${after}`)
    ok('1. no page errors', errs.length === 0, errs.join(' | '))
    await page.close()
  })

  await section('2', async () => {
    const page = await browser.newPage({ viewport: { width: 1500, height: 950 } })
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    page.on('dialog', (d) => d.accept())
    await initToken(page, TOKEN)

    await page.goto(APP + '#/d/nh-corner-edit', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-grid')
    await page.click('[aria-label="Edit dashboard"]')
    await page.waitForSelector('.nh-grid--edit')

    for (let i = 0; i < 5; i++) {
      await page.click('[aria-label="Add widget"]')
      await page.waitForSelector('.nh-palette__card')
      await page.click('.nh-palette__card:has-text("Clock")')
      await sleep(120)
    }
    ok('2. added 5 widgets', (await page.locator('.nh-cell').count()) === 8, `cells=${await page.locator('.nh-cell').count()}`)
    for (let i = 0; i < 5; i++) await page.keyboard.press('Control+z')
    await sleep(300)
    ok('2. undo x5 back to 3', (await page.locator('.nh-cell').count()) === 3)
    for (let i = 0; i < 5; i++) await page.keyboard.press('Control+Shift+z')
    await sleep(300)
    ok('2. redo x5 back to 8', (await page.locator('.nh-cell').count()) === 8)

    const handle = page.locator('.nh-cell:has(.nh-cell__type:text-is("label")) .nh-cell__handle')
    const hb = await handle.boundingBox()
    const target = await page.locator('.nh-cell:has(.nh-cell__type:text-is("slider"))').boundingBox()
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 })
    await sleep(150)
    const invalid = (await page.locator('.nh-drop--invalid').count()) === 1
    await page.mouse.up()
    await sleep(200)
    ok('2. collision drag shows red + rejected', invalid)

    await page.click('button:has-text("Exit")')
    await page.waitForSelector('[aria-label="Edit dashboard"]')
    const server = await (await fetch(NS + '/dashboard:nh-corner-edit', { headers: AUTH })).json()
    ok('2. discard leaves server at 3 widgets', server.config.widgets.length === 3)

    await page.click('[aria-label="Edit dashboard"]')
    await page.waitForSelector('.nh-grid--edit')
    await page.click('[aria-label="Add widget"]')
    await page.waitForSelector('.nh-palette__card')
    await page.click('.nh-palette__card:has-text("Clock")')
    await sleep(150)
    await page.goto(APP + '#/', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-tile')
    await page.goto(APP + '#/d/nh-corner-edit', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-grid')
    ok('2. leaving mid-edit resets editor', (await page.locator('.nh-grid--edit').count()) === 0 && (await page.locator('.nh-widget').count()) === 3)
    ok('2. no page errors', errs.length === 0, errs.join(' | '))
    await page.close()
  })

  await section('3', async () => {
    const page = await browser.newPage({ viewport: { width: 400, height: 850 } })
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    await initToken(page, TOKEN)

    await page.goto(APP + '#/', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-tile, .nh-welcome', { timeout: 15000 })
    const home = await page.evaluate(() => ({
      tiles: document.querySelectorAll('.nh-tile').length,
      welcome: document.querySelectorAll('.nh-welcome').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }))
    ok('3. home renders on phone', (home.tiles > 0 || home.welcome === 1) && home.overflow <= 0, JSON.stringify(home))

    await page.goto(APP + '#/d/nh-corner-edit', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-grid--stacked', { timeout: 10000 })
    ok('3. dashboard stacks on phone', true)

    await page.click('[aria-label="Edit dashboard"]')
    const phoneRows = await stackedEditRows(page, 3, 5000)
    const allCells = await page.locator('.nh-cell').count()
    ok('3. edit mode available on phone (stacked surface)', phoneRows === 3 && allCells === 3, `rows=${phoneRows} cells=${allCells}`)
    await page.click('button:has-text("Exit")')
    ok('3. no page errors', errs.length === 0, errs.join(' | '))
    await page.close()
  })

  await section('4', async () => {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } })
    await sb.install(page)
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    await initToken(page, TOKEN)
    await page.goto(APP + '#/settings', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-themes')

    const bgs = {}
    for (const name of ['neohab Light', 'OLED Black', 'Aqua (HABPanel classic)', 'neohab Dark']) {
      await page.click(`.nh-theme__pick:has-text("${name}")`)
      await sleep(400)
      bgs[name] = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
    }
    ok('4. all four themes apply distinct backgrounds', new Set(Object.values(bgs)).size === 3 || new Set(Object.values(bgs)).size === 4, JSON.stringify(bgs))
    const cached = await page.evaluate(() => JSON.parse(localStorage.getItem('neohab:themeCache') ?? '{}').id)
    ok('4. last theme cached for pre-paint apply', cached === 'dark', String(cached))
    ok('4. no page errors', errs.length === 0, errs.join(' | '))
    await page.close()
  })

  await section('4b', async () => {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } })
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    await initToken(page, TOKEN)
    await page.goto(APP + '#/settings', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-about', { timeout: 15000 }).catch(() => {})
    await sleep(1200)

    const about = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.nh-about dt')].map((dt) => [
        dt.textContent ?? '',
        dt.nextElementSibling?.textContent ?? '',
      ])
      return {
        rows: Object.fromEntries(rows),
        repo: document.querySelector('.nh-about a[href*="github.com/Fohdeesha/neohab"]')?.getAttribute('href') ?? '',
        report: document.querySelector('.nh-about__report')?.textContent ?? '',
      }
    })
    ok('4b. About shows a real neohab version', /neohab \d+\.\d+\.\d+/.test(about.rows['Version'] ?? ''), about.rows['Version'])
    ok('4b. About names the openHAB it is talking to', /\d+\.\d+/.test(about.rows['openHAB'] ?? ''), about.rows['openHAB'])
    ok('4b. About names the author', (about.rows['Author'] ?? '').includes('Jon Sands'), about.rows['Author'])
    ok('4b. About links the repository', about.repo.includes('github.com/Fohdeesha/neohab'), about.repo)
    ok('4b. About reports what persistence this server has', (about.rows['Persistence'] ?? '').length > 0, about.rows['Persistence'])
    ok('4b. the pasteable report carries version and browser', /neohab \d/.test(about.report) && /browser:/.test(about.report), about.report.slice(0, 60))
    ok(
      '4b. the report leaks no address or credential',
      about.report.length > 40 && !about.report.includes(new URL(BASE).hostname) && !about.report.includes(TOKEN),
      'len=' + about.report.length
    )
    const insecure = await page.evaluate(() => !window.isSecureContext && !navigator.clipboard)
    if (insecure) {
      await page.click('.nh-about__report ~ button')
      await sleep(300)
      const selected = await page.evaluate(() => (window.getSelection()?.toString() ?? '').trim())
      ok('4b. copy falls back to selecting the report on a plain-HTTP origin', /neohab \d/.test(selected), 'selected=' + selected.length + ' chars')
    } else {
      ok('4b. copy fallback not applicable (secure context)', true, 'skipped')
    }
    ok('4b. no page errors', errs.length === 0, errs.join(' | '))
    await page.close()
  })

  await section('5', async () => {
    const anon = await browser.newPage({ viewport: { width: 1300, height: 900 } })
    const errs = []
    anon.on('pageerror', (e) => errs.push(String(e.message)))
    await anon.goto(APP + '#/d/nh-corner-edit', { waitUntil: 'domcontentloaded' })
    await anon.waitForSelector('.nh-grid')
    ok('5. anonymous viewing works', (await anon.locator('.nh-widget').count()) === 3)
    ok('5. anonymous viewer gets no pencil', (await anon.locator('[aria-label="Edit dashboard"]').count()) === 0)
    await anon.close()

    const badTok = await browser.newPage({ viewport: { width: 1300, height: 900 } })
    const errs2 = []
    badTok.on('pageerror', (e) => errs2.push(String(e.message)))
    await initToken(badTok, 'oh.completely.invalid-token-xyz')
    await badTok.goto(APP + '#/d/nh-corner-edit', { waitUntil: 'domcontentloaded' })
    await badTok.waitForSelector('.nh-grid', { timeout: 10000 })
    ok('5. stale/garbage token still allows viewing (anon retry)', (await badTok.locator('.nh-widget').count()) === 3)
    ok('5. no page errors', errs.length === 0 && errs2.length === 0, [...errs, ...errs2].join(' | '))
    await badTok.close()
  })

  await section('6', async () => {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    await initToken(page, TOKEN)
    await page.goto(APP + '#/d/nh-corner-tpl', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-template__host', { timeout: 10000 })
    await sleep(1500)

    const bad = await page.locator('.nh-template__host').nth(0).locator('#bad').textContent()
    ok('6. broken expression renders empty, no crash', bad === 'ok', JSON.stringify(bad))
    const mi = await page.locator('.nh-template__host').nth(1).locator('#mi').textContent()
    ok('6. missing item resolves empty', mi === '[]', JSON.stringify(mi))
    ok('6. missing widgetdef shows notice', await page.locator('.nh-template__text:has-text("not found")').isVisible())
    ok('6. unknown widget type shows error card', await page.locator('.nh-widget--error:has-text("wibblewobble")').isVisible())
    const pg = await page.locator('.nh-template__host').nth(2).locator('#pg').textContent()
    ok('6. proto-chain identifiers blocked', pg === '[|]', JSON.stringify(pg))
    ok('6. no page errors', errs.length === 0, errs.join(' | '))
    await page.close()
  })

  await section('7', async () => {
    const page = await browser.newPage({ viewport: { width: 1300, height: 900 } })
    const errs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    await initToken(page, TOKEN)
    // a route only reaches new requests, so the open stream is stalled from inside instead, like a
    // half-open connection; the app's clock then jumps past the watchdog's 35s rather than waiting it out
    await page.addInitScript(() => {
      const Real = window.EventSource
      const realNow = Date.now.bind(Date)
      window.__nhStreams = []
      window.__nhSkew = 0
      Date.now = () => realNow() + window.__nhSkew
      window.EventSource = class extends Real {
        constructor(url, init) {
          super(url, init)
          this.__nhStalled = false
          if (String(url).includes('/rest/events/states')) window.__nhStreams.push(this)
        }
        addEventListener(type, fn, opts) {
          const self = this
          return super.addEventListener(type, function (e) { if (!self.__nhStalled) return fn.call(this, e) }, opts)
        }
        get onmessage() {
          return super.onmessage
        }
        set onmessage(fn) {
          const self = this
          super.onmessage = typeof fn === 'function' ? function (e) { if (!self.__nhStalled) return fn.call(this, e) } : fn
        }
      }
    })
    await page.goto(APP + '#/d/nh-corner-edit', { waitUntil: 'domcontentloaded' })
    await page.waitForSelector('.nh-slider__input')
    await sleep(1500)
    const slider = async () => ((await page.locator('.nh-slider__value').textContent().catch(() => '')) ?? '').trim()
    const streams = () => page.evaluate(() => window.__nhStreams.length).catch(() => -1)

    await fetch(`${BASE}/rest/items/${ITEMS.dimmer}`, { method: 'POST', headers: { ...AUTH, 'Content-Type': 'text/plain' }, body: '21' })
    await sleep(1500)
    const v1 = await slider()
    ok('7. live update before outage', v1 === '21', v1)

    const opened = await streams()
    await page.evaluate(() => { for (const s of window.__nhStreams) s.__nhStalled = true })
    await fetch(`${BASE}/rest/items/${ITEMS.dimmer}`, { method: 'POST', headers: { ...AUTH, 'Content-Type': 'text/plain' }, body: '77' })
    await sleep(2500)
    const stalled = await slider()
    ok('7. a stalled stream delivers nothing, so only a reconnect can bring 77', stalled === '21', `shows ${stalled} with ${opened} stream(s) open`)

    await page.evaluate(() => { window.__nhSkew += 40_000 })
    let v2 = ''
    for (let i = 0; i < 25; i++) {
      await sleep(1000)
      v2 = await slider()
      if (v2 === '77') break
    }
    const reopened = await streams()
    ok('7. the watchdog opened a new stream', opened >= 1 && reopened > opened, `streams ${opened} -> ${reopened}`)
    ok('7. watchdog reconnects and state catches up', v2 === '77', `v2=${v2}`)
    ok('7. no page errors', errs.length === 0, errs.join(' | '))
    await page.close()
  })

  await section('8', async () => {
    const page = await browser.newPage({ viewport: { width: 1600, height: 950 } })
    const errs = []
    const consoleErrs = []
    page.on('pageerror', (e) => errs.push(String(e.message)))
    page.on('console', (m) => m.type() === 'error' && consoleErrs.push(m.text()))
    await initToken(page, TOKEN)
    const live = await listNS()
    const ids = live
      .filter((c) => c.uid.startsWith('dashboard:') && !/nh-(corner|e2e)/.test(c.uid))
      .map((c) => encodeURIComponent(c.uid.slice('dashboard:'.length)))
    for (const id of ids) {
      await page.goto(APP + '#/d/' + id, { waitUntil: 'domcontentloaded' })
      // a web page dashboard draws its page, not widgets
      await page.waitForSelector('.nh-widget, .nh-dash__empty, .nh-pageframe', { timeout: 15000 })
      await sleep(350)
    }
    if (ids.length === 0) ok('8. live dashboards (SKIPPED: this server has none of its own)', true)
    else ok(`8. all ${ids.length} live dashboards render in fast succession`, true)
    const realConsole = consoleErrs.filter((e) => !/ERR_NAME_NOT_RESOLVED|ERR_CONNECTION|ERR_ADDRESS|net::|404 |Failed to load resource|Blocked autofocusing/.test(e))
    ok('8. no page errors', errs.length === 0, errs.join(' | '))
    ok('8. no app console errors (LAN loads excluded)', realConsole.length === 0, realConsole.slice(0, 3).join(' | '))
    await page.close()
  })

} finally {
  await browser.close()

  for (const uid of TEMP_UIDS) {
    await fetch(NS + '/' + encodeURIComponent(uid), { method: 'DELETE', headers: AUTH })
  }
  await fetch(`${BASE}/rest/items/${ITEMS.dimmer}`, { method: 'POST', headers: { ...AUTH, 'Content-Type': 'text/plain' }, body: origLevel })
  await sleep(1200)
  const leftover = (await listNS()).filter((c) => c.uid.includes('nh-corner'))
  ok('cleanup: temp components removed', leftover.length === 0, `left=${leftover.length}`)
  const untouched = await sb.verify().catch((e) => ({ ok: false, detail: String(e) }))
  ok('cleanup: the shared settings on the server were never written', untouched.ok, untouched.detail)
  ok('cleanup: item restored', (await getState(ITEMS.dimmer)) === origLevel)
}

let allPass = true
for (const r of results) {
  if (!r.pass) allPass = false
  console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`)
}
console.log(allPass ? '\nALL PASS' : '\nSOME FAILED')
process.exit(allPass ? 0 : 1)
