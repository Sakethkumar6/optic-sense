import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'

// Run against a production build with isolated browser storage and no real camera.
const server = await preview({ preview: { host: '127.0.0.1', port: 0, open: false } })
const url = server.resolvedUrls.local[0]
const errors = []
const historyKey = 'opticsense_history_records_v3'

async function testStudio(engine) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    })
    page.setDefaultTimeout(4500)
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        value: { getUserMedia: () => Promise.reject(new Error('Permission denied')) },
      })
    })
    const dock = page.locator('.dock')
    const button = name => page.getByRole('button', { name, exact: typeof name === 'string' })
    const tab = name => page.getByRole('tab', { name, exact: true })
    const scroll = y => page.evaluate(top => scrollTo(0, top), y)
    const y = () => page.evaluate(() => scrollY)
    const waitTop = () => page.waitForFunction(() => scrollY === 0)
    const waitDock = collapsed => page.locator(`.dock[data-dock-collapsed="${collapsed}"]`).waitFor()
    async function visit(name) {
      if (await dock.getAttribute('data-dock-collapsed') === 'true') {
        await button(/Expand navigation/).tap()
      }
      await tab(name).tap()
      await page.getByRole('tabpanel', { name, exact: true }).waitFor()
    }
    const checkWidth = async label => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(overflow <= 1, `${label} overflows by ${overflow}px`)
    }

    await page.goto(url)
    await page.locator('.rgb-histogram path').first().waitFor()
    for (const [width, height] of [[320, 568], [375, 667], [430, 932], [844, 390], [1024, 768], [1440, 900], [390, 844]]) {
      await page.setViewportSize({width, height})
      await checkWidth(`Studio ${width}`)
      const bounds = await dock.boundingBox()
      assert.ok(bounds.y + bounds.height <= height + 1)
    }
    for (const name of ['Portrait', 'Street', 'Wildlife', 'Seascape', 'Landscape']) {
      await button(name).tap()
      assert.equal(await button(name).getAttribute('aria-pressed'), 'true')
      if (name === 'Portrait' || name === 'Wildlife') {
        const focus = button('Focus on the scene')
        await focus.tap({position:{x: 35, y: 127}})
        await button('Edit Focus distance, ' + (name === 'Portrait' ? '12m' : '48m')).waitFor()
        await focus.tap({position:{x: 180, y: 85}})
        await button('Edit Focus distance, ' + (name === 'Portrait' ? '2.0m' : '14m')).waitFor()
      }
    }
    await button('Composition grid').tap()
    await button('Expand preview').tap()
    await page.getByRole('dialog').waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({state:'detached'})

    await scroll(540)
    await waitDock(true)
    const saved = await y()
    await button(/Expand navigation/).tap()
    await visit('Gear')
    await waitTop()
    await visit('Studio')
    assert.ok(Math.abs(await y() - saved) < 2, 'Studio lost its scroll position')
    await visit('Studio')
    await waitTop()
    await scroll(420)
    await waitDock(true)
    await scroll(375)
    await waitDock(false)
    await scroll(0)
    await waitTop()
    await page.waitForTimeout(400)
    const start = await tab('Studio').boundingBox()
    const target = await tab('History').boundingBox()
    await page.mouse.move(start.x + start.width / 2, start.y + 20)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + 90, {steps: 6})
    await page.mouse.up()
    assert.equal(await tab('Studio').getAttribute('aria-selected'), 'true')
    await page.mouse.move(start.x + start.width / 2, start.y + 20)
    await page.mouse.down()
    await page.mouse.move(target.x + target.width / 2, target.y + 20, {steps: 8})
    await page.mouse.up()
    await page.getByRole('tabpanel', {name:'History'}).waitFor()
    await tab('History').focus()
    await page.keyboard.press('ArrowRight')
    await page.getByRole('tabpanel', {name:'Coach'}).waitFor()
    await page.keyboard.press('Home')
    await page.getByRole('tabpanel', {name:'Studio'}).waitFor()
    await button(/Edit Aperture/).click()
    const entry = page.getByRole('textbox', {name:/Enter exact Aperture/})
    await entry.fill('2.8')
    await entry.press('Enter')
    await button('Edit Aperture, f/2.8').waitFor()
    await button(/Edit Aperture/).click()
    await entry.fill('8')
    await entry.press('Escape')
    await button('Edit Aperture, f/2.8').waitFor()
    await button('Reset').click()
    await button('Edit Aperture, f/5.6').waitFor()

    await button(/Select camera/).tap()
    const handle = page.locator('.sheet header')
    const area = await handle.boundingBox()
    await page.waitForTimeout(380)
    await page.mouse.move(area.x + 55, (await handle.boundingBox()).y + 26)
    await page.mouse.down()
    await page.mouse.move(area.x + 55, (await handle.boundingBox()).y + 150, { steps: 6 })
    await page.mouse.up()
    await page.getByRole('dialog').waitFor({state:'detached'})
    await button(/Select camera/).tap()
    assert.equal(await page.locator('.camera-list button').count(), 10)
    await button(/Sony α6400/).tap()
    await page.locator('.studio summary').click()
    assert.ok(await button('IBIS None').isDisabled())
    await page.getByRole('radio',{name:'MF',exact:true}).click()
    assert.equal(await page.getByLabel('Focus area',{exact:true}).count(), 0)
    await visit('Gear')
    await button('Add').first().click()
    await page.getByPlaceholder(/Sony FE/).fill('Test prime')
    await page.getByLabel('Focal length (mm)').fill('85')
    await page.getByLabel('Max aperture').fill('1.8')
    await button('Save lens').click()
    await page.getByText(/Test prime/).waitFor()
    await visit('History')
    await button('Open Live').tap()
    await page.getByText('Camera unavailable').waitFor()
    assert.equal(await page.locator('.advice').count(), 0)
    const photos = page.locator('input[type=file]')
    await photos.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid image') })
    await page.getByText(/Could not decode/).waitFor()
    assert.equal(await page.locator('.advice').count(), 0)
    await photos.setInputFiles(Array(6).fill('public/scenes/portrait.webp'))
    await page.getByText('Choose up to five photos at a time.').waitFor()
    assert.equal(await page.locator('.advice').count(), 0)
    await photos.setInputFiles('public/scenes/alpine.webp')
    await page.locator('.advice').waitFor()
    await button('Perfect').click()
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))[0]?.feedbackApplied === 'perfect', historyKey)
    await visit('History')
    assert.equal(await page.getByRole('article').count(), 1)
    await page.getByRole('searchbox').fill('nonexistent')
    await page.getByText('No matching shoots').waitFor()
    await page.getByRole('searchbox').blur()
    await visit('Coach')
    await visit('History')
    assert.equal(await page.getByRole('searchbox').inputValue(), 'nonexistent')
    await button('Clear filters').click()
    await button('Open Live camera').tap()
    await page.getByRole('radio',{name:'Video'}).tap()
    await page.getByRole('radio',{name:'60p'}).tap()
    await photos.setInputFiles(['public/scenes/portrait.webp', 'public/scenes/coast.webp'])
    await page.locator('.advice').waitFor()
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.length === 2, historyKey)
    const records = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), historyKey)
    assert.equal(records[0].mode, 'video')
    assert.equal(records[0].videoFps, 60)
    assert.equal(records[0].probeCount, 2)
    assert.equal(records[1].probeCount, 3)
    assert.doesNotMatch(JSON.stringify(records), /data:image|thumbnail/)
    await page.getByRole('radio',{name:'30p'}).click()
    assert.equal(await page.locator('.advice').count(), 0, 'A different frame rate needs a new analysis')
    await page.getByRole('radio',{name:'60p'}).click()
    await page.locator('.advice').waitFor()
    await button(/Select camera/).click()
    await button(/Sony α6700/).click()
    assert.equal(await page.locator('.advice').count(), 0, 'Do not rate an old result for a new body')
    await button(/Select camera/).click()
    await button(/Sony α6400/).click()
    await page.locator('.advice').waitFor()
    // One incomplete entry must not prevent the other two from opening.
    await page.evaluate(key => {
      localStorage.setItem(key, JSON.stringify([null, {}, ...JSON.parse(localStorage.getItem(key))]))
    }, historyKey)
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.reload()
    await button(/Select camera, Sony α6400/).waitFor()
    await visit('Gear')
    await page.getByText(/Test prime/).waitFor()
    await visit('History')
    assert.equal(await page.getByRole('article').count(), 2)
    assert.equal(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).length, historyKey), 4)
    await page.setViewportSize({ width:320, height:568 })
    await checkWidth('History')
    await page.getByRole('radio',{name:'Video'}).click()
    assert.equal(await page.getByRole('article').count(), 1)
    page.once('dialog', dialog => dialog.dismiss())
    await button('Clear all').click()
    assert.equal(await page.getByRole('article').count(), 1)
    page.once('dialog', dialog => dialog.accept())
    await button('Clear all').click()
    await page.getByText('No shoots yet').waitFor()
    for (const name of ['Coach','Gear','Studio']) {
      await visit(name)
      await checkWidth(name)
    }
    for (const theme of ['amoled','light','dark']) {
      await button(/Theme:/).tap()
      await page.waitForFunction(t => document.documentElement.dataset.theme === t, theme)
    }
    await button(/Select camera/).tap()
    await button(/ZV-E10 II/).tap()
    const toolbar = await page.locator('.toolbar').evaluate(el => [el.scrollWidth, el.clientWidth])
    assert.ok(toolbar[0] <= toolbar[1], 'Camera selector does not fit the small screen')
    await page.locator('.optical-section').scrollIntoViewIfNeeded()
    assert.equal(await page.locator('.optical-section animate').count(), 0)
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.locator('.optical-section animate').first().waitFor({state:'attached'})
    console.log(engine.name(), 'Studio, navigation, camera, gear, history, feedback and reduced motion passed')
  } finally {
    await browser.close()
  }
}

// A synthetic MediaStream exercises getUserMedia and actual video frames without
// requesting hardware access. Hold the first permission response past unmount.
async function testCameraLifecycle() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: {width: 393, height: 852} })
    page.setDefaultTimeout(6000)
    page.on('pageerror', err => errors.push(err.message))
    await page.addInitScript(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 320
      canvas.height = 240
      const ctx = canvas.getContext('2d')
      const paint = () => {
        ctx.fillStyle = '#b2b9a7'
        ctx.fillRect(0, 0, 320, 240)
        requestAnimationFrame(paint)
      }
      paint()
      window.testTracks = []
      Object.defineProperty(navigator, 'mediaDevices', { value: {
        getUserMedia() {
          const stream = canvas.captureStream(12)
          window.testTracks.push(stream.getVideoTracks()[0])
          if (window.testTracks.length === 1) {
            return new Promise(resolve => { window.grant = () => resolve(stream) })
          }
          return Promise.resolve(stream)
        },
      } })
    })
    const open = () => page.getByRole('button', {name:'Open Live camera'}).click()
    const leave = async () => {
      if (await page.locator('.dock').getAttribute('data-dock-collapsed') === 'true') {
        await page.getByRole('button', {name:/Expand navigation/}).click()
      }
      await page.getByRole('tab', {name:'Studio'}).click()
    }
    await page.goto(url)
    await open()
    await page.waitForFunction(() => !!window.grant)
    await leave()
    await page.evaluate(() => window.grant())
    await page.waitForFunction(() => window.testTracks[0].readyState === 'ended')
    await open()
    const shutter = page.getByRole('button', {name:'Analyze scene'})
    await shutter.click()
    await page.locator('.scan-progress').waitFor()
    await leave()
    await page.waitForFunction(() => window.testTracks[1].readyState === 'ended')
    await open()
    await shutter.click()
    await page.getByRole('heading', {name:'How did the shot turn out?'}).waitFor()
    const records = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), historyKey)
    assert.equal(records.length, 1, 'Interrupted capture should not produce history')
    assert.ok(records[0].probeCount >= 2)
    await page.waitForTimeout(700)
    await leave()
    await page.waitForFunction(() => window.testTracks.every(track => track.readyState === 'ended'))
    await open()
    await page.getByRole('radio', {name:'Video'}).click()
    await page.getByRole('button', {name:'Start video calibration'}).click()
    const stop = page.getByRole('button', {name:'Stop video and analyze'})
    await stop.waitFor()
    await leave()
    await page.getByText('Stop video capture before leaving Live.').waitFor()
    assert.ok(await page.getByRole('button', {name:/Select camera/}).isDisabled())
    await stop.click()
    await page.waitForFunction(key => JSON.parse(localStorage.getItem(key))?.[0].mode === 'video', historyKey)
    await page.waitForTimeout(700)
    await leave()
    await page.waitForFunction(() => window.testTracks.every(track => track.readyState === 'ended'))
    console.log('Camera permission races, interrupted capture, video guard, multi-shot analysis and track cleanup passed')
  } finally {
    await browser.close()
  }
}

try {
  await testCameraLifecycle()
  await testStudio(chromium)
  await testStudio(webkit)
  assert.deepEqual(errors, [])
} finally {
  await server.close()
}
