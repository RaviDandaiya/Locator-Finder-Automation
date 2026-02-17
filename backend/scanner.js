const { chromium } = require('playwright');

async function runExtraction(page) {
    const elements = await page.evaluate(() => {
        const interactiveSelectors = [
            'button', 'input', 'select', 'textarea', 'a[href]',
            '[role="button"]', '[role="link"]', '[role="checkbox"]',
            '[role="radio"]', '[role="switch"]', '[role="tab"]',
            '[role="menuitem"]', '[role="option"]', '[role="treeitem"]',
            '[onclick]', '[onmousedown]', '[tabindex]',
            '[aria-label]', '[title]',
            'mat-card', 'ion-item', '.btn', '.button', '.clickable'
        ];

        const foundElements = [];
        const allElements = Array.from(document.querySelectorAll(interactiveSelectors.join(','))).slice(0, 150);

        function isUnique(selector) {
            if (!selector) return false;
            try { return document.querySelectorAll(selector).length === 1; } catch (e) { return false; }
        }

        allElements.forEach((el) => {
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0 || window.getComputedStyle(el).display === 'none') return;

            const info = {
                tagName: el.tagName.toLowerCase(),
                type: el.type || '',
                text: el.innerText.trim() || el.getAttribute('aria-label') || el.getAttribute('title') || '',
                classes: el.className && typeof el.className === 'string' ? el.className.split(/\s+/).filter(c => c && !/^(Mui|css-|sc-)/.test(c)) : [],
                locators: [],
                bestLocator: '',
                stabilityScore: 0,
                ngAttributes: Array.from(el.attributes).filter(attr => attr.name.startsWith('ng-')).map(attr => ({ name: attr.name, value: attr.value }))
            };

            const addLocator = (value, type, description, score) => {
                info.locators.push({ value, type, description, unique: isUnique(value), score });
            };

            if (el.id) addLocator(`#${el.id}`, 'id', 'Element ID', 95);
            const testId = el.getAttribute('data-testid') || el.getAttribute('data-test');
            if (testId) addLocator(`[data-testid="${testId}"]`, 'data-testid', 'Test ID', 100);

            const role = el.getAttribute('role') || (info.tagName === 'button' ? 'button' : '');
            const accName = el.innerText || el.getAttribute('aria-label');
            if (role && accName && accName.length < 50) {
                addLocator(`role=${role}[name="${accName.trim()}"]`, 'role', 'ARIA Role', 90);
            }

            if (info.classes.length > 0) info.classes.slice(0, 2).forEach(c => addLocator(`.${c}`, 'css', `Class: ${c}`, 50));

            const uniqueLocators = info.locators.filter(l => l.unique).sort((a, b) => b.score - a.score);
            if (uniqueLocators.length > 0) {
                info.bestLocator = uniqueLocators[0].value;
                info.stabilityScore = uniqueLocators[0].score;
            } else if (info.locators.length > 0) {
                const sortedLocators = info.locators.sort((a, b) => b.score - a.score);
                info.bestLocator = sortedLocators[0].value;
                info.stabilityScore = Math.max(10, sortedLocators[0].score / 2);
            } else {
                info.bestLocator = info.tagName;
                info.stabilityScore = 5;
            }

            foundElements.push(info);
        });

        return foundElements;
    });

    const topElements = elements
        .filter(e => e.bestLocator)
        .sort((a, b) => b.stabilityScore - a.stabilityScore)
        .slice(0, 12);

    // Parallel screenshots for speed
    await Promise.all(topElements.map(async (elInfo) => {
        try {
            const h = await page.locator(elInfo.bestLocator).first();
            elInfo.screenshot = await h.screenshot({
                type: 'jpeg',
                quality: 40,
                timeout: 2000
            }).then(b => b.toString('base64'));
        } catch (e) {
            // Silent fail
        }
    }));

    return elements;
}

async function scanUrl(url, options = { headed: false, selectionMode: false }, onElement = null) {
    const browser = await chromium.launch({
        headless: !options.headed,
        slowMo: options.headed ? 50 : 0,
        args: options.headed ? [
            '--window-size=1280,800',
            '--disable-notifications',
            '--disable-geolocation',
            '--no-sandbox',
            '--disable-setuid-sandbox'
        ] : []
    });
    const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        viewport: null, // Allow full window size
        permissions: ['notifications', 'geolocation']
    });
    const page = await context.newPage();

    try {
        // 1. Setup signaling FIRST
        const userSignals = { scanRequested: false, canceled: false };
        await page.exposeFunction('triggerUserAction', (action) => {
            console.log(`[BACKEND] User clicked browser button: ${action}`);
            if (action === 'scan') userSignals.scanRequested = true;
            if (action === 'cancel') userSignals.canceled = true;
        }).catch(() => { });

        // 2. Define the script to be injected
        const injectionScript = () => {
            const inject = () => {
                if (document.getElementById('finder-overlay-id')) return;

                const style = document.createElement('style');
                style.id = 'finder-style-id';
                style.innerHTML = `
                    .finder-overlay {
                        position: fixed;
                        bottom: 40px;
                        left: 50%;
                        transform: translateX(-50%);
                        background: rgba(15, 23, 42, 0.95);
                        color: #fff;
                        padding: 16px 32px;
                        border-radius: 30px;
                        font-family: 'Inter', system-ui, sans-serif;
                        z-index: 2147483647;
                        border: 1px solid rgba(0, 210, 255, 0.3);
                        display: flex;
                        align-items: center;
                        gap: 24px;
                        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.4), 0 0 30px rgba(0, 210, 255, 0.1);
                        backdrop-filter: blur(20px);
                    }
                    .finder-btn {
                        padding: 10px 20px;
                        border-radius: 12px;
                        border: none;
                        cursor: pointer;
                        font-weight: 800;
                        font-size: 13px;
                        text-transform: uppercase;
                        letter-spacing: 0.5px;
                        transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
                        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
                    }
                    .finder-btn-scan { background: #00d2ff; color: #000; }
                    .finder-btn-scan:hover { background: #fff; transform: translateY(-2px); box-shadow: 0 10px 20px rgba(0, 210, 255, 0.3); }
                    .finder-btn-cancel { background: rgba(255,255,255,0.05); color: #94a3b8; border: 1px solid rgba(255,255,255,0.1); }
                    .finder-btn-cancel:hover { background: rgba(239, 68, 68, 0.1); color: #ef4444; border-color: rgba(239, 68, 68, 0.2); }
                `;
                document.head.appendChild(style);

                const overlay = document.createElement('div');
                overlay.id = 'finder-overlay-id';
                overlay.className = 'finder-overlay';
                overlay.innerHTML = `
                    <div style="display: flex; flex-direction: column; gap: 4px">
                        <div style="display: flex; align-items: center; gap: 10px">
                            <span style="font-size: 20px">🔐</span>
                            <span style="letter-spacing: -0.01em">LIVE LOGIN MODE</span>
                        </div>
                        <div style="font-size: 10px; font-weight: 600; color: #00d2ff; text-transform: uppercase; opacity: 0.8; letter-spacing: 0.8px">
                            Login then click "Start Scan"
                        </div>
                    </div>
                    <div style="width: 1px; height: 35px; background: rgba(255,255,255,0.1)"></div>
                    <div style="display: flex; gap: 12px">
                        <button id="finder-cancel-btn" class="finder-btn finder-btn-cancel">Cancel</button>
                        <button id="finder-scan-btn" class="finder-btn finder-btn-scan">Start Scan Now</button>
                    </div>
                `;
                document.body.appendChild(overlay);

                document.getElementById('finder-scan-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    console.log('[BROWSER] "Start Scan Now" clicked');
                    window.triggerUserAction('scan');
                });
                document.getElementById('finder-cancel-btn').addEventListener('click', (e) => {
                    e.stopPropagation();
                    console.log('[BROWSER] "Cancel" clicked');
                    window.triggerUserAction('cancel');
                });
            };

            const cleanupModals = () => {
                const keywords = ['update version', 'new version available', 'update now', 'please update'];
                const allElements = document.querySelectorAll('div, section, dialog, [role="dialog"]');
                allElements.forEach(el => {
                    const text = el.innerText?.toLowerCase() || '';
                    if (keywords.some(kw => text.includes(kw)) && el.id !== 'finder-overlay-id') {
                        // Check if it's likely a modal (centered, fixed, or has large z-index)
                        const style = window.getComputedStyle(el);
                        if (style.position === 'fixed' || style.position === 'absolute' || parseInt(style.zIndex) > 1000) {
                            console.log('[FINDER] Hiding potential blocking modal:', text.substring(0, 30));
                            el.style.display = 'none';
                        }
                    }
                });
            };

            if (document.readyState === 'loading') {
                document.addEventListener('DOMContentLoaded', () => { inject(); cleanupModals(); });
            } else {
                inject();
                cleanupModals();
            }

            // Periodic check to ensure overlay wasn't removed AND hide new modals
            setInterval(() => {
                if (!document.getElementById('finder-overlay-id')) inject();
                cleanupModals();
            }, 2000);
        };

        // 3. Register init script BEFORE navigation
        if (options.headed) {
            await page.addInitScript(injectionScript);
        }

        // 4. Navigate
        console.log(`Navigating to: ${url}`);
        try {
            await page.goto(url, { waitUntil: 'load', timeout: 60000 });
        } catch (gotoError) {
            console.error(`Navigation failed for ${url}:`, gotoError.message);
            // If it's a local URL, provide a more helpful message
            if (url.includes('localhost') || url.includes('127.0.0.1')) {
                throw new Error(`Could not access local URL ${url}. Make sure your local server is running and accessible. Error: ${gotoError.message}`);
            }
            throw new Error(`Failed to navigate to ${url}. Error: ${gotoError.message}`);
        }

        // 5. Ensure evaluation if we already landed
        if (options.headed) {
            await page.evaluate(injectionScript).catch(() => { });
        }

        // --- MODE HANDLING ---
        if (options.headed) {
            console.log('Waiting for login/navigation (max 120s)...');
            await new Promise((resolve) => {
                const checkInterval = setInterval(() => {
                    if (userSignals.scanRequested || userSignals.canceled || page.isClosed()) {
                        clearInterval(checkInterval);
                        resolve();
                    }
                }, 500);
                setTimeout(() => {
                    clearInterval(checkInterval);
                    resolve();
                }, 120000);
            });

            if (userSignals.canceled || page.isClosed()) {
                console.log('Session canceled by user.');
                return [];
            }
        } else {
            await page.waitForTimeout(5000);
        }

        if (userSignals.scanRequested) {
            console.log('[BACKEND] Scan confirmed. Waiting 1s for stabilization...');
            await page.waitForTimeout(1000);
        }

        const elements = await runExtraction(page);
        return { elements, browser, page, context };
    } finally {
        // Auto-close browser after scan is finished, even in headed mode
        // unless we want to keep it open specifically for something else.
        // The user explicitly asked for it to close after scanning.
        await browser.close().catch(() => { });
    }
}

module.exports = { scanUrl, runExtraction };
