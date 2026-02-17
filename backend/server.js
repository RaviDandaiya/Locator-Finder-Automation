const express = require('express');
const cors = require('cors');
const { scanUrl, runExtraction } = require('./scanner');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cors());
app.use(express.json());

// Global state for active session (simplified for scratch project)
let activeSession = {
    page: null,
    browser: null,
    context: null
};

app.post('/api/scan', async (req, res) => {
    const { url, headed, selectionMode } = req.body;
    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    try {
        console.log(`Scanning URL: ${url} (Headed: ${headed}, Selection: ${selectionMode})`);

        if (selectionMode) {
            // Close existing session if any
            if (activeSession.browser) {
                await activeSession.browser.close().catch(() => { });
            }

            // Set headers for streaming NDJSON
            res.setHeader('Content-Type', 'application/x-ndjson');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');
            res.flushHeaders();

            const onElement = (el) => {
                res.write(JSON.stringify(el) + '\n');
            };

            const session = await scanUrl(url, { headed: true, selectionMode: true }, onElement);

            if (session && session.page) {
                activeSession = session;

                // Keep the response open until the browser is closed
                await new Promise((resolve) => {
                    session.browser.on('disconnected', () => {
                        console.log('Browser session ended.');
                        activeSession = { page: null, browser: null, context: null };
                        if (!res.writableEnded) res.end();
                        resolve();
                    });

                    // Also handle explicit close if needed
                    session.page.on('close', () => {
                        // Browser might still be open if it's just the page, 
                        // but for us, page close = session end mostly.
                    });
                });
            }
        } else {
            const { elements, browser, page, context } = await scanUrl(url, { headed });

            if (headed) {
                // Browser is closed after scanUrl returns in headed mode per user request
                res.setHeader('Content-Type', 'application/x-ndjson');
                elements.forEach(el => res.write(JSON.stringify(el) + '\n'));
                res.end();
            } else {
                res.json({ elements });
            }
        }
    } catch (error) {
        console.error('Scan failed:', error);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Failed to scan the website. ' + error.message });
        } else {
            res.end();
        }
    }
});

// New Sync endpoint
app.post('/api/sync', async (req, res) => {
    try {
        if (!activeSession.page || activeSession.page.isClosed()) {
            return res.status(400).json({ error: 'No active browser session found. Please start an Interactive Picker session first.' });
        }

        console.log('Running Sync extraction on active session...');
        const elements = await runExtraction(activeSession.page);
        res.json({ elements });
    } catch (error) {
        console.error('Sync failed:', error);
        res.status(500).json({ error: 'Failed to sync with active browser. ' + error.message });
    }
});
app.get('/health', (req, res) => {
    res.json({ status: 'ok' });
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
