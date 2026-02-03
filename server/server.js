const express = require('express');
const http = require('http');
const { WebSocketServer } = require('ws');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

// Parse command line arguments
const args = process.argv.slice(2);
let customPort = 3000;
const portIdx = args.indexOf('--port');
if (portIdx !== -1 && args[portIdx + 1]) {
    customPort = parseInt(args[portIdx + 1], 10);
} else if (process.env.PORT) {
    customPort = parseInt(process.env.PORT, 10);
}

const PORT = customPort || 3000;
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

let chromeBus = null;
const pendingRequests = new Map();

wss.on('connection', (ws) => {
    console.log('Chrome Extension connected');
    chromeBus = ws;

    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);
            if (message.type === 'pong' || message.type === 'heartbeat') return;

            const { id, result, error } = message;
            if (pendingRequests.has(id)) {
                const { resolve, reject, timeoutId } = pendingRequests.get(id);
                clearTimeout(timeoutId);
                
                if (error) {
                    reject(new Error(error));
                } else {
                    resolve(result);
                }
                pendingRequests.delete(id);
            }
        } catch (err) {
            console.error('Error handling message from Chrome:', err);
        }
    });

    ws.on('close', () => {
        console.log('Chrome Extension disconnected');
        if (chromeBus === ws) {
            chromeBus = null;
        }
    });
});

/**
 * Smart Text Splitting
 * Attempts to split text at paragraphs or sentence boundaries to maintain translation quality.
 * Returns an array of objects: { text: string, tail: string }
 * where 'tail' is the delimiter that followed this chunk.
 */
function smartSplit(text, maxSize) {
    const results = [];
    
    // 1. Split into paragraphs, keeping the delimiter
    // Use a capturing group in split() to keep the \n
    const paraParts = text.split(/(\n+)/);
    
    let currentChunk = "";
    let currentTail = "";

    for (let i = 0; i < paraParts.length; i++) {
        const part = paraParts[i];
        if (!part) continue;

        // If it's a delimiter (\n+)
        if (part.startsWith('\n')) {
            if (currentChunk) {
                currentTail += part;
            } else if (results.length > 0) {
                // Attach to previous chunk's tail
                results[results.length - 1].tail += part;
            }
            continue;
        }

        // It's a text part
        if ((currentChunk.length + currentTail.length + part.length) <= maxSize) {
            currentChunk += currentTail + part;
            currentTail = "";
        } else {
            if (currentChunk) {
                results.push({ text: currentChunk, tail: currentTail });
                currentChunk = "";
                currentTail = "";
            }

            // If a single paragraph is larger than maxSize, split by sentences
            if (part.length > maxSize) {
                // Regex to split by . ! ? and Chinese counterparts 。 ！ ？
                // Using capturing group to keep separators
                const sentParts = part.split(/([。！？\.!\?]+\s*)/);
                
                for (let j = 0; j < sentParts.length; j++) {
                    const sPart = sentParts[j];
                    if (!sPart) continue;

                    if ((currentChunk.length + currentTail.length + sPart.length) <= maxSize) {
                        currentChunk += currentTail + sPart;
                        currentTail = "";
                    } else {
                        if (currentChunk) {
                            results.push({ text: currentChunk, tail: currentTail });
                            currentChunk = "";
                            currentTail = "";
                        }

                        // If a single sentence/part is still too large, hard split it
                        if (sPart.length > maxSize) {
                            let temp = sPart;
                            while (temp.length > maxSize) {
                                results.push({ text: temp.substring(0, maxSize), tail: "" });
                                temp = temp.substring(maxSize);
                            }
                            currentChunk = temp;
                        } else {
                            currentChunk = sPart;
                        }
                    }
                }
            } else {
                currentChunk = part;
            }
        }
    }

    if (currentChunk) {
        results.push({ text: currentChunk, tail: currentTail });
    }

    return results;
}

app.post('/translate', async (req, res) => {
    if (!chromeBus || chromeBus.readyState !== 1) {
        return res.status(503).json({ error: "Chrome extension not connected" });
    }

    const { text, source, target } = req.body;
    if (!text || !source || !target) {
        return res.status(400).json({ error: "Missing fields: text, source, target" });
    }

    // --- Intelligent Chunking ---
    const CHUNK_SIZE = 2000; // Safer threshold for most Chrome AI pairs
    const segments = smartSplit(text, CHUNK_SIZE);
    
    console.log(`Smart translating ${text.length} chars in ${segments.length} segments...`);

    try {
        let finalResult = "";
        for (let i = 0; i < segments.length; i++) {
            const { text: chunkText, tail } = segments[i];
            const id = uuidv4();
            
            console.log(`- Segment [${i + 1}/${segments.length}] size: ${chunkText.length}`);
            
            const translatedChunk = await new Promise((resolve, reject) => {
                const timeoutId = setTimeout(() => {
                    if (pendingRequests.has(id)) {
                        pendingRequests.delete(id);
                        reject(new Error(`Timeout on segment ${i+1} after 60s`));
                    }
                }, 60000);

                pendingRequests.set(id, { resolve, reject, timeoutId });
                chromeBus.send(JSON.stringify({ id, text: chunkText, source, target }));
            });
            
            finalResult += translatedChunk + tail;
        }

        res.json({ translated: finalResult });
    } catch (err) {
        console.error('Workflow interrupted:', err);
        res.status(500).json({ error: err.message });
    }
});

server.listen(PORT, () => {
    console.log(`Bridge Server running at http://localhost:${PORT} (HTTP & WS)`);
});
