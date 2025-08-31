// GSTR-2B automation helper functions
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

// Configure AntiCaptcha if available
let ac: any
try { 
  ac = require('@antiadmin/anticaptchaofficial')
} catch { 
  console.log('AntiCaptcha module not installed; continuing without it.')
  ac = { 
    setAPIKey: () => {}, 
    setSoftId: () => {}, 
    solveImage: async () => '' 
  }
}

// Configure AntiCaptcha if key present
const ANTI_CAPTCHA_KEY = process.env.ANTICAPTCHA_API_KEY || ''
if (ANTI_CAPTCHA_KEY) {
  ac.setAPIKey(ANTI_CAPTCHA_KEY)
  ac.setSoftId(0)
}

interface GSTR2BOptions {
  username: string
  password: string
  quarter: string
  month: string
  finYear: string
  storagePath?: string
  client_folder?: string
  headless?: boolean
  returnFile?: boolean
  cleanupDownloads?: boolean
}

interface GSTR2BResult {
  success: boolean
  error?: string
  errorCode?: string
  errorDetail?: string
  filePath?: string
  fileBase64?: string
  durationMs: number
  cleaned?: boolean
  folderStructure?: {
    storagePath: string
    clientFolder: string
    yearFolder: string
    quarterFolder: string
    monthFolder: string
    finalFolder: string
    fileName: string
    fullPath: string
  }
}

// === Captcha solving utilities ===
function get_captcha(image_data: string, callback: Function) {
  try {
    if (!process.env.TRUECAPTCHA_USERID || !process.env.TRUECAPTCHA_APIKEY) {
      callback({ error: 'TrueCaptcha credentials not configured' })
      return
    }
    image_data = image_data.replace(/^data:image\/(png|jpg|jpeg|gif);base64,/, "")
    const params = {
      userid: process.env.TRUECAPTCHA_USERID,
      apikey: process.env.TRUECAPTCHA_APIKEY,
      data: image_data
    }
    fetch('https://api.apitruecaptcha.org/one/gettext', {
      method: 'post',
      body: JSON.stringify(params),
      headers: { 'Content-Type': 'application/json' }
    }).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return r.json()
    }).then(d => callback(d)).catch(err => callback({ error: err.message }))
  } catch (error: any) {
    callback({ error: error.message })
  }
}

function solveWithTrueCaptcha(buffer: Buffer): Promise<{ code: string; limited: boolean }> {
  return new Promise(resolve => {
    try {
      if (!buffer || buffer.length === 0) {
        resolve({ code: '', limited: false })
        return
      }
      const b64 = buffer.toString('base64')
      get_captcha(b64, (data: any) => {
        if (data && data.result) {
          const cleaned = String(data.result).trim().replace(/[^A-Za-z0-9]/g, '').toUpperCase()
          console.log('TrueCaptcha raw:', data.result, 'cleaned:', cleaned)
          resolve({ code: cleaned, limited: false })
        } else {
          const msg = data && (data.error_message || data.error || JSON.stringify(data))
          const limited = /free usage limit|quota exceeded|insufficient|expired/i.test(msg || '')
          if (limited) console.log('TrueCaptcha limit reached, will fallback OCR.', msg)
          else console.log('TrueCaptcha response missing result:', msg)
          resolve({ code: '', limited })
        }
      })
    } catch (error: any) {
      console.log('TrueCaptcha solve error:', error.message)
      resolve({ code: '', limited: false })
    }
  })
}

async function solveWithOcrSpace(buffer: Buffer): Promise<string> {
  try {
    if (!buffer || buffer.length === 0) {
      console.log('OCR.Space: no buffer provided')
      return ''
    }
    const apiKey = process.env.OCRSPACE_API_KEY || 'helloworld'
    const FormData = require('form-data')
    const form = new FormData()
    form.append('language', 'eng')
    form.append('isOverlayRequired', 'false')
    form.append('OCREngine', '2')
    form.append('base64Image', 'data:image/png;base64,' + buffer.toString('base64'))
    
    const resp = await fetch('https://api.ocr.space/parse/image', {
      method: 'POST',
      headers: { 'apikey': apiKey },
      body: form
    })
    
    if (!resp.ok) {
      console.log('OCR.Space HTTP error:', resp.status)
      return ''
    }
    const json = await resp.json().catch(() => ({}))
    if (json.IsErroredOnProcessing) {
      console.log('OCR.Space processing error:', json.ErrorMessage)
      return ''
    }
    const parsed = json && json.ParsedResults && json.ParsedResults[0] && json.ParsedResults[0].ParsedText || ''
    const cleaned = parsed.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
    if (cleaned) console.log('OCR.Space raw:', parsed.trim(), 'cleaned:', cleaned)
    return cleaned
  } catch (e: any) {
    console.log('OCR.Space error', e.message)
    return ''
  }
}

function ensureDir(p: string) {
  try {
    if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true })
  } catch (e: any) {
    console.log('Failed to create directory:', p, e.message)
  }
}

function ensureDirWithLogging(dirPath: string, description: string) {
  try {
    if (fs.existsSync(dirPath)) {
      console.log(`  ✓ ${description}: Already exists - ${dirPath}`)
      return true
    } else {
      fs.mkdirSync(dirPath, { recursive: true })
      console.log(`  + ${description}: Created - ${dirPath}`)
      return true
    }
  } catch (error: any) {
    console.log(`  ✗ ${description}: Failed to create - ${dirPath}`, error.message)
    return false
  }
}

// === Browser automation helpers ===
function findCaptchaFrame(page: any) {
  try {
    const frames = page.frames()
    for (const f of frames) {
      if (/login|captcha/i.test(f.url())) return f
    }
    return page.mainFrame()
  } catch (e: any) {
    console.log('Error finding captcha frame:', e.message)
    return page.mainFrame()
  }
}

async function locateCaptchaElement(container: any) {
  try {
    const sels = ['#captchaImg', 'img#captchaImg', 'img[alt*="captcha" i]', 'img[src*="captcha" i]']
    for (const sel of sels) {
      const loc = container.locator(sel)
      if (await loc.count()) return loc.first()
    }
    const canvas = container.locator('canvas')
    if (await canvas.count()) return canvas.first()
    return null
  } catch (e: any) {
    console.log('Error locating captcha element:', e.message)
    return null
  }
}

async function refreshCaptcha(container: any) {
  try {
    const sels = ['#captchaReload', '[title*="Refresh" i]', '[aria-label*="Refresh" i]', 'text=Refresh']
    for (const sel of sels) {
      try {
        const loc = container.locator(sel)
        if (await loc.count()) {
          await loc.first().click({ timeout: 1000 }).catch(() => {})
          return true
        }
      } catch {}
    }
    return false
  } catch (e: any) {
    console.log('Error refreshing captcha:', e.message)
    return false
  }
}

async function solveCaptchaFromPage(page: any): Promise<{ code: string; trueCaptchaLimited: boolean }> {
  try {
    ensureDir('samples')
    const frame = findCaptchaFrame(page)
    if (!frame) {
      console.log('No captcha frame found')
      return { code: '', trueCaptchaLimited: false }
    }
    
    let trueCaptchaLimited = false
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const el = await locateCaptchaElement(frame)
        if (!el) {
          console.log(`Captcha element not found on attempt ${attempt}`)
          continue
        }
        await el.waitFor({ timeout: 6000 }).catch(() => {})
        const raw = await el.screenshot().catch((e: any) => {
          console.log(`Screenshot failed on attempt ${attempt}:`, e.message)
          return null
        })
        if (!raw) continue
        
        const rawPath = `samples/captcha-${attempt}.png`
        try {
          fs.writeFileSync(rawPath, raw)
        } catch (e: any) {
          console.log('Failed to save captcha screenshot:', e.message)
        }
        
        let solved = ''
        if (!trueCaptchaLimited) {
          const { code, limited } = await solveWithTrueCaptcha(raw)
          trueCaptchaLimited = limited
          solved = code
          if (trueCaptchaLimited) {
            console.log('TrueCaptcha limited, returning early')
            return { code: '', trueCaptchaLimited: true }
          }
        }
        if (!solved && ANTI_CAPTCHA_KEY) {
          try {
            const b64 = raw.toString('base64')
            solved = await ac.solveImage(b64, true).catch((e: any) => {
              console.log('AntiCaptcha error', e)
              return ''
            })
            if (solved) console.log('AntiCaptcha solved:', solved)
          } catch (e: any) {
            console.log('AntiCaptcha fallback exception:', e.message)
          }
        }
        if (!solved) {
          const ocrSpace = await solveWithOcrSpace(raw)
          if (ocrSpace) solved = ocrSpace
        }
        const cleaned = (solved || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
        if (/^[A-Z0-9]{4,10}$/.test(cleaned)) {
          console.log(`Accepted captcha attempt ${attempt}: ${cleaned}`)
          return { code: cleaned, trueCaptchaLimited: false }
        }
        console.log(`Attempt ${attempt} got '${cleaned}' (invalid)`)
      } catch (e: any) {
        console.log(`Captcha attempt ${attempt} error: ${e.message}`)
      }
      await refreshCaptcha(frame).catch(() => {})
      await page.waitForTimeout(1000)
    }
    console.log('All automated captcha attempts failed (internal).')
    return { code: '', trueCaptchaLimited: false }
  } catch (error: any) {
    console.log('Captcha solving failed completely:', error.message)
    return { code: '', trueCaptchaLimited: false }
  }
}

// === Login helpers ===
async function clickLogin(page: any) {
  const selectors = [
    'button[type=submit].btn-primary:has-text("Login")',
    'button.btn-primary:has-text("Login")',
    'button:has-text("Login")',
    'text=Login',
    'form button[type=submit]'
  ]
  const frames = [page.mainFrame(), ...page.frames()]
  for (const sel of selectors) {
    for (const f of frames) {
      try {
        const loc = f.locator(sel)
        if (await loc.count()) {
          await loc.first().waitFor({ state: 'visible', timeout: 5000 }).catch(() => {})
          if (!(await loc.first().isEnabled().catch(() => false))) continue
          await loc.first().scrollIntoViewIfNeeded().catch(() => {})
          const clicked = await loc.first().click({ timeout: 3000 }).then(() => true).catch(() => false)
          if (clicked) {
            console.log(`Clicked selector: ${sel}`)
            return
          }
        }
      } catch {}
    }
  }
  console.log('Login button not clicked with CSS; using JS fallback')
  await page.evaluate(() => {
    const cand = [...document.querySelectorAll('button[type=submit],button,input[type=submit]')].find(el => {
      const element = el as HTMLButtonElement | HTMLInputElement
      return /login/i.test(element.textContent || element.value || '')
    })
    if (cand) (cand as HTMLElement).click()
  })
}

async function isOnLogin(page: any) {
  const loginButtonVisible = await page.locator('button:has-text("Login")').first().isVisible().catch(() => false)
  const userField = await page.locator('#username').first().isVisible().catch(() => false)
  const returnsDashboard = await page.locator('text=/RETURN\\s+DASHBOARD/i').first().isVisible().catch(() => false)
  return (loginButtonVisible || userField) && !returnsDashboard
}

// === Helpers added: openGstr2bDownload, generateAndDownloadExcel, chooseOptionByPatterns ===
async function openGstr2bDownload(page: any) {
  try {
    console.log('Waiting for download buttons to be available...');
    await page.waitForTimeout(1500);
    await page.waitForSelector('button:has-text("DOWNLOAD"), button:has-text("Download")', { timeout: 15000 }).catch(() => {
      console.log('Download buttons not found within timeout');
    });

    const downloadButtons = page.locator('button:has-text("DOWNLOAD"), button:has-text("Download")');
    const total = await downloadButtons.count().catch(() => 0);

    if (!total) {
      console.log('No DOWNLOAD buttons found.');
      return false;
    }

    console.log(`Found ${total} download button(s), analyzing for GSTR-2B...`);

    async function scoreButton(btn: any) {
      return await btn.evaluate((node: any) => {
        function anc(el: any, depth = 0, max = 6, acc: any[] = []) {
          if (!el || depth > max) return acc;
          acc.push(el);
          return anc(el.parentElement, depth + 1, max, acc);
        }
        const chain = anc(node);
        const TEXT = chain.map((e: any) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
        let block = '';
        for (const t of TEXT) {
          if (/GSTR\s*-?2B/i.test(t)) {
            block = t;
            break;
          }
        }
        block = block || TEXT[0] || '';
        const codes = (block.match(/GSTR\s*-?\d+[A-Z]?/gi) || []).map((s: string) => s.replace(/\s+/g, '').toUpperCase());
        const has2B = codes.includes('GSTR2B');
        const unwanted = codes.filter((c: string) => c && c !== 'GSTR2B');
        return { block, codes, has2B, unwanted: unwanted.length > 0, length: block.length };
      });
    }

    let candidates: any[] = [];
    for (let i = 0; i < total; i++) {
      const btn = downloadButtons.nth(i);
      const sc = await scoreButton(btn);
      console.log(`Button ${i + 1} analysis:`, sc);
      if (sc.has2B && !sc.unwanted) candidates.push({ idx: i, sc });
    }

    if (!candidates.length) {
      console.log('No strict GSTR2B buttons found, relaxing criteria...');
      for (let i = 0; i < total; i++) {
        const btn = downloadButtons.nth(i);
        const sc = await scoreButton(btn);
        if (sc.has2B) candidates.push({ idx: i, sc });
      }
    }

    if (!candidates.length) {
      console.log('No GSTR2B related DOWNLOAD buttons found.');
      return false;
    }

    candidates.sort((a, b) => {
      if (!!a.sc.unwanted === !!b.sc.unwanted) return a.sc.length - b.sc.length;
      return a.sc.unwanted ? 1 : -1;
    });

    const chosen = candidates[0];
    const btn = downloadButtons.nth(chosen.idx);
    console.log('Selected GSTR2B DOWNLOAD candidate:', chosen.sc);

    try {
      await btn.waitFor({ state: 'visible', timeout: 5000 });
      await btn.scrollIntoViewIfNeeded();
      await page.waitForTimeout(1000);
      console.log('Clicking GSTR-2B download button...');
      await btn.click({ timeout: 6000 });
      console.log('GSTR-2B download button clicked successfully');
      await page.waitForTimeout(3000);
      return true;
    } catch (e: any) {
      console.log('Primary click failed, trying JavaScript click:', e.message);
      try {
        await btn.evaluate((el: any) => { el.click(); });
        console.log('JavaScript click successful');
        await page.waitForTimeout(3000);
        return true;
      } catch (jsError: any) {
        console.log('JavaScript click also failed:', jsError.message);
        return false;
      }
    }
  } catch (e: any) {
    console.log('openGstr2bDownload error:', e.message);
    return false;
  }
}

async function generateAndDownloadExcel(page: any, { quarter, month, finYear, storagePath = 'downloads', client_folder = '' }: any) {
  const yearFolder = path.join(storagePath, finYear.replace(/\s+/g, ''));
  const quarterFolder = path.join(yearFolder, quarter.replace(/\s+/g, ''));
  const monthFolder = path.join(quarterFolder, month.replace(/\s+/g, ''));
  const clientFolder = client_folder ? path.join(monthFolder, client_folder) : monthFolder;

  ensureDirWithLogging(storagePath, 'Base storage');
  ensureDirWithLogging(yearFolder, `Year folder (${finYear.replace(/\s+/g, '')})`);
  ensureDirWithLogging(quarterFolder, `Quarter folder (${quarter.replace(/\s+/g, '')})`);
  ensureDirWithLogging(monthFolder, `Month folder (${month.replace(/\s+/g, '')})`);
  if (client_folder) ensureDirWithLogging(clientFolder, `Client folder (${client_folder})`);

  const targetBase = `GSTR-2B-${finYear.replace(/\s+/g,'')}-${quarter.replace(/\s+/g,'')}-${month.replace(/\s+/g,'')}`;
  const finalPath = path.join(clientFolder, `${targetBase}.xlsx`);
  console.log('- Final file path:', finalPath);

  // Wait for generate button
  try {
    await page.waitForSelector('text=/GSTR-2B/i', { timeout: 20000 });
    await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(2000);
  } catch (e: any) {
    console.log('Page readiness check failed:', e?.message || String(e));
  }

  console.log('Locating GENERATE EXCEL button...');
  
  // More specific selectors for Excel button
  const excelSelectors = [
    'button:has-text("GENERATE EXCEL FILE TO DOWNLOAD")',
    'button:has-text("GENERATE EXCEL FILE")',
    'button:has-text("EXCEL"):has-text("GENERATE")',
    'text=/GENERATE\s+EXCEL\s+FILE\s+TO\s+DOWNLOAD/i',
    'text=/GENERATE\s+EXCEL\s+FILE/i'
  ];

  async function findExcelButton() {
    console.log('Searching for Excel button with multiple strategies...');
    
    // Strategy 1: Target Angular-specific button with exact text
    const angularSelectors = [
      'button[_ngcontent-mvm-c5]:has-text("GENERATE EXCEL FILE TO DOWNLOAD")',
      'button.btn.btn-primary:has-text("GENERATE EXCEL FILE TO DOWNLOAD")',
      'div[class*="col-md-12"] button:has-text("GENERATE EXCEL FILE TO DOWNLOAD")'
    ];
    
    for (const selector of angularSelectors) {
      try {
        const button = page.locator(selector);
        if (await button.count() > 0) {
          console.log(`✅ Strategy 1: Found Angular button with selector: "${selector}"`);
          return button.first();
        }
      } catch (e) { /* ignore and try next */ }
    }

    // Strategy 2: Use JavaScript to find button by exact text content
    console.log('Strategy 1 failed. Using JavaScript to find exact text match...');
    try {
      const jsButton = await page.evaluateHandle(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        return buttons.find(btn => {
          const text = btn.textContent?.trim() || '';
          return text === 'GENERATE EXCEL FILE TO DOWNLOAD';
        });
      });
      
      if (jsButton && await jsButton.asElement()) {
        console.log('✅ Strategy 2: Found button using JavaScript text matching');
        return page.locator('button').filter({ hasText: 'GENERATE EXCEL FILE TO DOWNLOAD' }).first();
      }
    } catch (e) { /* ignore and try next */ }

    // Strategy 3: Find all buttons containing "GENERATE" and filter for "EXCEL"
    console.log('Strategy 2 failed. Analyzing all GENERATE buttons...');
    const generateButtons = await page.locator('button:has-text("GENERATE")').all();
    console.log(`Found ${generateButtons.length} 'GENERATE' buttons.`);

    for (let i = 0; i < generateButtons.length; i++) {
      const button = generateButtons[i];
      const text = await button.textContent();
      console.log(`Button ${i + 1} text: "${text}"`);
      
      if (text && text.toUpperCase().includes('EXCEL') && !text.toUpperCase().includes('JSON')) {
        console.log(`✅ Strategy 3: Found Excel button at index ${i + 1}`);
        return button;
      }
    }

    // Strategy 4: Positional logic - if there are exactly two "Generate" buttons, the second is likely Excel
    if (generateButtons.length === 2) {
      const secondButtonText = await generateButtons[1].textContent();
      console.log(`⚠️ Strategy 4: Using positional logic. Second button text: "${secondButtonText}"`);
      return generateButtons[1];
    }
    
    console.log('❌ All strategies failed. Could not find a reliable Excel button.');
    return null;
  }

  let clicked = false;
  let generateButtonFound = false;
  let clickAttempt = 1;

  // Try to click the button using different methods
  while (clickAttempt <= 3 && !clicked) {
    console.log(`\n--- Button Click Attempt ${clickAttempt}/3 ---`);
    const excelButton = await findExcelButton();

    if (!excelButton) {
      console.log('Excel button not found in this attempt. Waiting and retrying...');
      await page.waitForTimeout(2000);
      clickAttempt++;
      continue;
    }

    generateButtonFound = true;
    const buttonText = await excelButton.textContent().catch(() => 'Unknown Text');
    console.log(`Found button with text: "${buttonText}". Attempting to click.`);

    try {
      // Ensure button is visible and ready
      await excelButton.waitFor({ state: 'visible', timeout: 5000 });
      await excelButton.scrollIntoViewIfNeeded();
      await page.waitForTimeout(500); // Brief pause for Angular to stabilize

      // Method 1: Angular-specific JavaScript click (most reliable for Angular apps)
      console.log('Trying Angular-optimized JavaScript click...');
      await excelButton.evaluate((el: HTMLElement) => {
        // Trigger both click and Angular events
        el.click();
        // Also dispatch a proper click event for Angular
        const clickEvent = new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          view: window
        });
        el.dispatchEvent(clickEvent);
      });
      clicked = true;
      console.log('✅ Angular JavaScript click successful.');

    } catch (jsError: any) {
      console.log(`Angular JS click failed: ${jsError.message}. Trying standard Playwright click...`);
      try {
        // Method 2: Standard Playwright click with options
        await excelButton.click({ 
          timeout: 5000,
          clickCount: 1,
          delay: 100  // Small delay between mousedown and mouseup
        });
        clicked = true;
        console.log('✅ Standard click successful.');

      } catch (clickError: any) {
        console.log(`Standard click failed: ${clickError.message}. Trying force click...`);
        try {
          // Method 3: Force click as a last resort
          await excelButton.click({ 
            force: true, 
            timeout: 5000,
            clickCount: 1
          });
          clicked = true;
          console.log('✅ Force click successful.');
        } catch (forceClickError: any) {
          console.log(`Force click also failed: ${forceClickError.message}`);
        }
      }
    }

    if (clicked) {
      console.log('Button click successful. Taking screenshot for verification...');
      const debugScreenshot = path.join(clientFolder, `debug-after-excel-click-${clickAttempt}.png`);
      try {
        await page.screenshot({ path: debugScreenshot, fullPage: true });
        console.log('Screenshot saved to:', debugScreenshot);
      } catch (e) { /* ignore */ }
    } else {
      console.log(`All click methods failed for attempt ${clickAttempt}.`);
      clickAttempt++;
      await page.waitForTimeout(1000);
    }
  }

  if (!generateButtonFound) {
    return { success: false, error: 'Generate Excel button not found after multiple attempts', errorCode: 'BUTTON_NOT_FOUND' };
  }
  
  if (!clicked) {
    return { success: false, error: 'Could not click GENERATE EXCEL button after multiple attempts', errorCode: 'BUTTON_CLICK_FAILED' };
  }

  // Since the download is immediate, we just wait for the download event.
  // The old logic for a secondary button is removed.
  console.log('Waiting for download to start...');
  
  try {
    const download = await page.waitForEvent('download', { timeout: 60000 });
    console.log('Download event captured. Saving file...');

    let suggestedFilename = download.suggestedFilename();
    console.log(`Suggested filename: "${suggestedFilename}"`);

    // IMPORTANT: Verify file content before saving
    const tempPath = path.join(storagePath, `temp_${Date.now()}`);
    await download.saveAs(tempPath);

    const fileBuffer = fs.readFileSync(tempPath);
    // Check for magic bytes of a ZIP file (which is what .xlsx is)
    if (fileBuffer.length > 4 && fileBuffer.toString('hex', 0, 4) === '504b0304') {
      console.log('✅ File content verified. It is a valid zip archive (Excel file).');
      
      // If the name is wrong, fix it
      if (!suggestedFilename.toLowerCase().endsWith('.xlsx')) {
        console.log(`⚠️ Filename "${suggestedFilename}" is incorrect. Renaming to "${targetBase}.xlsx"`);
        suggestedFilename = `${targetBase}.xlsx`;
      }
      
      const finalSavePath = path.join(clientFolder, suggestedFilename);
      fs.renameSync(tempPath, finalSavePath);
      console.log('File saved successfully to:', finalSavePath);
      return { success: true, filePath: finalSavePath };

    } else {
      console.log('❌ ERROR: Downloaded file is NOT an Excel file. It is likely JSON.');
      fs.unlinkSync(tempPath); // Clean up the invalid temp file
      return { 
        success: false, 
        error: 'Downloaded a JSON file instead of Excel. The wrong button was likely clicked.',
        errorCode: 'WRONG_FILE_TYPE'
      };
    }
  } catch (e: any) {
    console.log('Error during download process:', e.message);
    const screenshotPath = path.join(clientFolder, `${targetBase}-download-error.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true }).catch(() => {});
    return { 
      success: false, 
      error: 'Failed to capture download event within 60 seconds.', 
      errorCode: 'DOWNLOAD_TIMEOUT',
      errorDetail: e.message,
      debugScreenshot: screenshotPath
    };
  }
}

async function chooseOptionByPatterns(selectLocator: any, patterns: string[]) {
  try {
    const selectCount = await selectLocator.count();
    if (!selectCount) return false;
    await selectLocator.waitFor({ state: 'visible', timeout: 5000 });
    const optionLocs = selectLocator.locator('option');
    const texts: string[] = await optionLocs.allTextContents().catch(() => []);
    if (texts.length === 0) return false;
    for (const pat of patterns.filter(Boolean)) {
      const idx = texts.findIndex((t: string) => t.toLowerCase().includes(pat.toLowerCase()));
      if (idx >= 0) {
        const value = await optionLocs.nth(idx).getAttribute('value').catch(() => null);
        try {
          if (value) await selectLocator.selectOption(value); else await selectLocator.selectOption({ label: texts[idx] });
          return true;
        } catch (e: any) { console.log('Error selecting option:', e.message); }
      }
    }
    return false;
  } catch (e: any) { console.log('Error in chooseOptionByPatterns:', e.message); return false; }
}

export async function runGstr2bAutomation(opts: GSTR2BOptions): Promise<GSTR2BResult> {
  const startTs = Date.now()
  
  // Validate input parameters
  const { username, password, quarter, month, finYear } = opts
  
  if (!username || !password || !quarter || !month || !finYear) {
    return {
      success: false,
      error: 'Missing required parameters',
      errorCode: 'MISSING_PARAMS',
      durationMs: Date.now() - startTs
    }
  }
  
  const headless = opts.headless !== undefined ? opts.headless : true
  const returnFile = opts.returnFile !== false
  const cleanupDownloads = opts.cleanupDownloads || process.env.CLEANUP_DOWNLOADS === '1'
  const storagePath = opts.storagePath || 'downloads'
  const clientFolder = opts.client_folder || ''
  
  const result: GSTR2BResult = {
    success: false,
    durationMs: 0,
    cleaned: false
  }
  
  let browser: any
  
  try {
    // Browser launch with error handling
    try {
      browser = await chromium.launch({
        headless,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      })
    } catch (e: any) {
      result.error = 'Browser launch failed: ' + e.message
      result.errorCode = 'BROWSER_LAUNCH_ERROR'
      return result
    }
    
    const context = await browser.newContext({ acceptDownloads: true })
    const page = await context.newPage()
    
    // Navigation with timeout and error handling
    console.log('Opening GST login page...')
    try {
      await page.goto('https://services.gst.gov.in/services/login', {
        waitUntil: 'domcontentloaded',
        timeout: 30000
      })
      await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {
        console.log('Page load state timeout, continuing...')
      })
    } catch (e: any) {
      result.error = 'Failed to load login page: ' + e.message
      result.errorCode = 'PAGE_LOAD_ERROR'
      return result
    }
    
    // Fill initial credentials
    try {
      await page.fill('#username', username).catch(() => {
        console.log('Username field not found or fillable')
      })
      await page.fill('#user_pass', password).catch(() => {
        console.log('Password field not found or fillable')
      })
    } catch (e: any) {
      console.log('Error filling initial credentials:', e.message)
    }
    
    await page.waitForTimeout(1200)
    
    // Login loop with enhanced error handling
    let loggedIn = false
    let invalidCreds = false
    let captchaLimit = false
    let mismatchCount = 0
    let earlyErrorText = ''
    const MAX_CAPTCHA_MISMATCH_ATTEMPTS = 2
    
    login_loop: for (;;) {
      try {
        // Re-fill credentials if visible
        if (await page.locator('#username').first().isVisible().catch(() => false)) {
          await page.fill('#username', username).catch((e: any) => {
            console.log('Error refilling username:', e.message)
          })
        }
        if (await page.locator('#user_pass').first().isVisible().catch(() => false)) {
          await page.fill('#user_pass', password).catch((e: any) => {
            console.log('Error refilling password:', e.message)
          })
        }
        
        // Solve captcha
        const cap = await solveCaptchaFromPage(page)
        if (cap.trueCaptchaLimited) {
          console.log('Captcha limit reached, breaking login loop')
          captchaLimit = true
          break
        }
        
        if (!cap.code) {
          console.log('No captcha code obtained, treating as limit')
          captchaLimit = true
          break
        }
        
        // Fill captcha
        await page.fill('#captcha', cap.code).catch((e: any) => {
          console.log('Error filling captcha:', e.message)
        })
        
        // Click login button
        await clickLogin(page)
        
        // Wait for login response
        console.log('Waiting for login response...')
        await Promise.race([
          page.waitForNavigation({ timeout: 20000 }).catch(() => {}),
          page.waitForSelector('text=Returns Dashboard', { timeout: 20000 }).catch(() => {}),
          page.waitForSelector('text=/Invalid\\s+Username\\s+or\\s+Password/i', { timeout: 10000 }).catch(() => {}),
          page.waitForSelector('text=/Enter\\s+valid\\s+letters?\\s+shown/i', { timeout: 10000 }).catch(() => {}),
          page.waitForTimeout(15000)
        ])
        
        await page.waitForTimeout(2000)
        
        // Check if successfully logged in
        console.log('Checking login status...')
        if (!(await isOnLogin(page))) {
          loggedIn = true
          console.log('✓ Successfully logged in')
          break
        } else {
          console.log('Still on login page, checking for errors...')
        }
        
        // Collect and analyze error texts
        let errorTexts: string[] = []
        try {
          const errLoc = page.locator(':is(.alert-danger,.error,.text-danger,div,span,p)')
          const count = await errLoc.count().catch(() => 0)
          for (let i = 0; i < count; i++) {
            let t = await errLoc.nth(i).innerText().catch(() => '')
            t = (t || '').replace(/\s+/g, ' ').trim()
            if (t && /invalid|enter valid|error|failed|incorrect|password/i.test(t)) errorTexts.push(t)
          }
        } catch (e: any) {
          console.log('Error collecting error texts:', e.message)
        }
        
        const combined = [...new Set(errorTexts)].join(' | ')
        if (combined) {
          console.log('Detected error text(s):', combined)
          earlyErrorText = combined
        }

        // Handle specific error types
        if (/Enter\s+valid\s+letters?\s+shown/i.test(combined)) {
          mismatchCount++
          console.log('Captcha mismatch detected. Retry', mismatchCount, 'of', MAX_CAPTCHA_MISMATCH_ATTEMPTS)
          if (mismatchCount >= MAX_CAPTCHA_MISMATCH_ATTEMPTS) {
            console.log('Max captcha mismatch attempts reached')
            captchaLimit = true
            break
          }
          try {
            const frame = findCaptchaFrame(page)
            await refreshCaptcha(frame)
          } catch (e: any) {
            console.log('Error refreshing captcha:', e.message)
          }
          await page.waitForTimeout(900)
          continue login_loop
        }
        
        if (/Invalid\s+Username\s+or\s+Password/i.test(combined)) {
          console.log('Invalid credentials detected')
          invalidCreds = true
          break
        }
        
        // If we have an error text (not captcha mismatch) assume credential issue
        if (combined) {
          console.log('Other error detected, treating as credential issue')
          invalidCreds = true
          break
        }
        
        // Fallback: no explicit error text but still on login
        console.log('No explicit error but still on login page, treating as credential issue')
        invalidCreds = true
        break
        
      } catch (e: any) {
        console.log('Error in login loop iteration:', e.message)
        invalidCreds = true
        break
      }
    }
    
    // Handle login results
    if (captchaLimit) {
      result.error = 'captcha recharge is over'
      result.errorCode = 'CAPTCHA_LIMIT'
      result.errorDetail = earlyErrorText || undefined
      return result
    }
    if (invalidCreds) {
      if (/Invalid\s+Username\s+or\s+Password/i.test(earlyErrorText)) {
        result.error = 'username or password is incorrect'
        result.errorCode = 'INVALID_CREDENTIALS'
      } else if (/Enter\s+valid\s+letters?\s+shown/i.test(earlyErrorText)) {
        result.error = 'captcha recharge is over'
        result.errorCode = 'CAPTCHA_LIMIT'
      } else {
        result.error = 'username or password is incorrect'
        result.errorCode = 'INVALID_CREDENTIALS'
      }
      result.errorDetail = earlyErrorText || undefined
      return result
    }
    if (!loggedIn) {
      result.error = 'Login failed'
      result.errorCode = 'LOGIN_FAILED'
      result.errorDetail = earlyErrorText || undefined
      return result
    }
    

    // For now, return success with placeholder result

   console.log('Navigating to Returns Dashboard...');
    try {
      // Wait for dashboard button to be visible and clickable
      await page.waitForSelector('text=/RETURN\\s+DASHBOARD/i', { timeout:20000 });
      
      // Ensure button is ready for interaction
      const dashboardBtn = page.locator('text=/RETURN\\s+DASHBOARD/i').first();
      await dashboardBtn.waitFor({ state: 'visible', timeout: 10000 });
      
      // Click with fallback methods
      let dashboardClicked = false;
      try {
        await dashboardBtn.click({ timeout: 5000 });
        dashboardClicked = true;
        console.log('Dashboard button clicked successfully');
      } catch(e) {
        console.log('Primary dashboard click failed, trying fallback:', (e as any).message);
        try {
          await page.getByText('RETURN DASHBOARD', { exact: false }).first().click({ timeout: 5000 });
          dashboardClicked = true;
          console.log('Dashboard button clicked via fallback');
        } catch(e2) {
          console.log('Fallback dashboard click also failed:', (e2 as any).message);
        }
      }
      
      if (dashboardClicked) {
        // Wait for navigation to complete
        console.log('Waiting for dashboard page to load...');
        await Promise.race([
          page.waitForNavigation({ timeout: 15000 }).catch(() => {}),
          page.waitForSelector('select', { timeout: 15000 }).catch(() => {}),
          page.waitForTimeout(8000) // Fallback timeout
        ]);
        console.log('Dashboard navigation completed');
      }
    } catch(e) {
      console.log('Error navigating to dashboard:', (e as Error)?.message || String(e));
      // Continue anyway, might already be on the right page
    }
    
    // Wait for selects with enhanced verification
    console.log('Waiting for dropdown elements...');
    try {
      // Wait for select elements to be present and ready
      await page.waitForSelector('select', { timeout: 20000 });
      
      // Verify we have the expected number of selects
      const selectCount = await page.locator('select').count();
      console.log(`Found ${selectCount} dropdown elements`);
      
      if (selectCount >= 3) {
        console.log('All required dropdown elements are available');
      } else {
        console.log(`Warning: Expected 3 dropdowns but found ${selectCount}, continuing...`);
      }
      
      // Additional wait to ensure dropdowns are fully populated
      await page.waitForTimeout(2000);
    } catch(e) {
      console.log('Error waiting for select elements:', (e as any).message);
      // Try to continue, dropdowns might still work
    }

    // Enhanced dropdown selection with error handling and verification
    interface SelectLocator {
      count(): Promise<number>;
      waitFor(options: { state: string; timeout: number }): Promise<void>;
      locator(selector: string): SelectLocator;
      nth(index: number): SelectLocator;
      allTextContents(): Promise<string[]>;
      getAttribute(name: string): Promise<string | null>;
      selectOption(value: string | { label: string }): Promise<void>;
      inputValue(): Promise<string>;
    }

    interface PageLike {
      waitForTimeout(ms: number): Promise<void>;
    }

    async function chooseOptionByPatterns(
      selectLocator: SelectLocator,
      patterns: string[],
      page?: PageLike // Optional, for waitForTimeout
    ): Promise<boolean> {
      try {
        const selectCount = await selectLocator.count();
        if (!selectCount) {
          console.log('Select element not found');
          return false;
        }
        
        // Wait for select to be ready
        await selectLocator.waitFor({ state: 'visible', timeout: 5000 });
        
        const optionLocs = selectLocator.locator('option');
        const texts = await optionLocs.allTextContents().catch(() => []);
        
        if (texts.length === 0) {
          console.log('No options found in select element');
          return false;
        }
        
        console.log(`Select has ${texts.length} options:`, texts.slice(0, 5).join(', ') + (texts.length > 5 ? '...' : ''));
        
        for (const pat of patterns.filter(Boolean)) {
          const idx = texts.findIndex(t => t.toLowerCase().includes(pat.toLowerCase()));
          if (idx >= 0) { 
            const value = await optionLocs.nth(idx).getAttribute('value').catch(() => null);
            try { 
              if (value) {
                await selectLocator.selectOption(value); 
              } else {
                await selectLocator.selectOption({ label: texts[idx] }); 
              }
              console.log(`✓ Selected '${texts[idx]}' (pattern: ${pat})`); 
              
              // Verify selection was successful
              if (page && typeof page.waitForTimeout === 'function') {
                await page.waitForTimeout(500);
              }
              const selectedValue = await selectLocator.inputValue().catch(() => '');
              if (selectedValue === value || selectedValue === texts[idx]) {
                console.log('Selection verified successfully');
                return true;
              } else {
                console.log('Selection verification failed, but continuing...');
                return true; // Still consider it successful
              }
            } catch(e: any) {
              console.log('Error selecting option:', e.message);
            }
          }
        }
        console.log('No match for patterns:', patterns);
        return false;
      } catch(e: any) {
        console.log('Error in chooseOptionByPatterns:', e.message);
        return false;
      }
    }
    
    // Enhanced dropdown selection with better verification
    console.log('Configuring dropdown selections...');
    try {
      const selects = page.locator('select');
      const selectCount = await selects.count();
      
      if (selectCount < 3) {
        console.log(`Warning: Expected 3 dropdowns but found ${selectCount}`);
      }
      
      const fySelect = selects.nth(0); 
      const qSelect = selects.nth(1); 
      const mSelect = selects.nth(2);
      
      const quarterNum = (quarter.match(/\d/) || [null])[0];
      const quarterPatterns = quarterNum ? [`quarter ${quarterNum}`,`q${quarterNum}`,quarter.replace(/\s+/g,' ')] : [quarter];
      const monthPatterns = [month, month.slice(0,3)];
      const fyPatterns = [finYear, finYear.replace(/20(\d{2})-20(\d{2})/,'$1-$2')];
      
      // Select with verification
      console.log('Selecting Financial Year...');
      const fyResult = await chooseOptionByPatterns(fySelect, fyPatterns);
      if (fyResult) {
        console.log('Financial Year selected successfully');
        await page.waitForTimeout(1000); // Allow time for dependent dropdowns to update
      } else {
        console.log('Warning: Financial Year selection may have failed');
      }
      
      console.log('Selecting Quarter...');
      const qResult = await chooseOptionByPatterns(qSelect, quarterPatterns);
      if (qResult) {
        console.log('Quarter selected successfully');
        await page.waitForTimeout(1000); // Allow time for dependent dropdowns to update
      } else {
        console.log('Warning: Quarter selection may have failed');
      }
      
      console.log('Selecting Month...');
      const mResult = await chooseOptionByPatterns(mSelect, monthPatterns);
      if (mResult) {
        console.log('Month selected successfully');
        await page.waitForTimeout(1000); // Allow time for UI to update
      } else {
        console.log('Warning: Month selection may have failed');
      }
      
      console.log('All dropdown selections attempted');
    } catch(e) {
      console.log('Error in dropdown selections:', (e as any).message);
      // Continue anyway, selections might still work
    }
    
    // Search button with enhanced verification
    console.log('Looking for Search button...');
    try {
      const searchVariants = [ 
        () => page.locator('button:has-text("Search")').first(), 
        () => page.getByText(/SEARCH/i).first(), 
        () => page.locator('input[type=button][value*="Search" i]').first() 
      ];
      
      let searchClicked = false;
      for (let i = 0; i < searchVariants.length; i++) {
        const getLoc = searchVariants[i]; 
        const loc = getLoc(); 
        
        if (await loc.count()) {
          console.log(`Found search button with variant ${i + 1}`);
          
          // Ensure button is visible and ready
          try {
            await loc.waitFor({ state: 'visible', timeout: 5000 });
            await loc.scrollIntoViewIfNeeded();
            await page.waitForTimeout(500); // Brief pause before clicking
            
            await loc.click({ timeout: 5000 }); 
            searchClicked = true;
            console.log('Search button clicked successfully');
            
            // Wait for search results to load
            console.log('Waiting for search results...');
            await Promise.race([
              page.waitForSelector('text=/GSTR-2B/i', { timeout: 15000 }).catch(() => {}),
              page.waitForSelector('button:has-text("DOWNLOAD")', { timeout: 15000 }).catch(() => {}),
              page.waitForTimeout(10000) // Fallback timeout
            ]);
            console.log('Search results loaded');
            break;
          } catch(e) {
            console.log(`Search click variant ${i + 1} failed:`, (e as any).message);
          }
        } 
      }
      
      if (!searchClicked) {
        console.log('Warning: No search button found or clicked successfully');
      }
    } catch(e) {
      console.log('Error handling search button:', (e as any).message);
    }
    
    // Open GSTR2B download with enhanced verification
    console.log('Opening GSTR-2B download section...');
    try {
      const gstr2bOpened = await openGstr2bDownload(page);
      if (gstr2bOpened) {
        console.log('GSTR-2B download section opened successfully');
        
        // Wait for the download page to fully load
        console.log('Waiting for GSTR-2B download page to load...');
        await Promise.race([
          page.waitForSelector('text=/GENERATE\s+EXCEL/i', { timeout: 15000 }).catch(() => {}),
          page.waitForSelector('button:has-text("GENERATE")', { timeout: 15000 }).catch(() => {}),
          page.waitForTimeout(8000) // Fallback timeout
        ]);
        console.log('GSTR-2B download page loaded');
      } else {
        console.log('Warning: Could not open GSTR-2B download section');
      }
    } catch(e) {
      console.log('Error opening GSTR2B download:', (e as any).message);
      // Continue anyway, might still be able to generate Excel
    }
    
    // Generate and download Excel with enhanced error handling
    const genRes = await generateAndDownloadExcel(page,{quarter,month,finYear,storagePath,client_folder:clientFolder});
    if(!genRes.success){ 
      result.error = genRes.error || 'Download failed'; 
      result.errorCode = genRes.errorCode || 'DOWNLOAD_FAILED';
      result.errorDetail = genRes.errorDetail || undefined;
    }
    else {
      result.success=true; 
      result.filePath = genRes.filePath;
      
      // Always convert file to base64 and include folder structure
      try { 
        console.log('Reading file for base64 conversion:', genRes.filePath)
        
        // Verify file exists and is readable
        if (!fs.existsSync(genRes.filePath)) {
          throw new Error('Generated file does not exist')
        }
        
        const stats = fs.statSync(genRes.filePath)
        console.log(`File stats: size=${stats.size} bytes, isFile=${stats.isFile()}`)
        
        if (stats.size === 0) {
          throw new Error('Generated file is empty')
        }
        
        // Read file and verify it's an Excel file by checking header
        const buf = fs.readFileSync(genRes.filePath)
        console.log(`File read successfully: ${buf.length} bytes`)
        
        // Check file header - Excel files should start with PK (ZIP signature)
        const header = buf.slice(0, 4)
        const headerHex = header.toString('hex')
        console.log(`File header: ${headerHex}`)
        
        if (headerHex.startsWith('504b')) {
          console.log('✓ Valid Excel file signature detected')
        } else {
          console.log('⚠️ Warning: File does not have expected Excel signature')
        }
        
        // Convert to base64
        result.fileBase64 = buf.toString('base64')
        if (result.fileBase64) {
          console.log(`Base64 conversion completed: ${result.fileBase64.length} characters`)
        } else {
          console.log('Base64 conversion failed: fileBase64 is undefined')
        }
        
        // Test the base64 by decoding a sample
        try {
          const testDecode = Buffer.from((result.fileBase64 ?? '').substring(0, 100), 'base64')
          console.log('✓ Base64 test decode successful')
        } catch (testError) {
          console.log('⚠️ Base64 test decode failed:', testError)
        } 
        
        // Add folder structure information in the format expected by file-storage.ts
        const folderStructure = {
          year: finYear.replace(/\s+/g, ''),
          quarter: quarter.replace(/\s+/g, ''),
          month: month.replace(/\s+/g, ''),
          client_folder: clientFolder || '',
          fullPath: genRes.filePath
        };
        (result as any).folderStructure = folderStructure;
        
        console.log('File converted to base64 and folder structure added:', folderStructure);
        
        // DEBUGGING: Disable cleanup to inspect downloaded files
        console.log('DEBUGGING MODE: Cleanup disabled - file will be kept at:', genRes.filePath);
        console.log('File size:', fs.statSync(genRes.filePath).size, 'bytes');
        
        // Always clean up the file after converting to base64 (DISABLED FOR DEBUGGING)
        /*
        try { 
          fs.unlinkSync(genRes.filePath); 
          result.cleaned = true; 
          console.log('File cleaned up successfully after base64 conversion');
        } catch(cleanupError){ 
          console.log('Cleanup failed after base64 conversion:', (cleanupError as any).message); 
        }
        */
        result.cleaned = false; // Mark as not cleaned for debugging
        
      } catch(e){ 
        console.log('Read file for base64 failed', (e as any).message); 
        result.error = 'File read error: ' + (e as any).message;
        result.errorCode = 'FILE_READ_ERROR';
      }
    }



    // Clean browser closure
    try {
      await browser.close()
    } catch (e: any) {
      console.log('Browser close error:', e.message)
    }
    
  } catch (e: any) {
    result.error = e.message
    if (!result.errorCode && /INVALID_CREDENTIALS/.test(e.message)) {
      result.errorCode = 'INVALID_CREDENTIALS'
    } else if (!result.errorCode) {
      result.errorCode = 'UNHANDLED_ERROR'
    }
    
    if (browser) {
      try {
        await browser.close()
      } catch (closeError: any) {
        console.log('Error closing browser in catch:', closeError.message)
      }
    }
  } finally {
    result.durationMs = Date.now() - startTs
  }
  
  return result
}
