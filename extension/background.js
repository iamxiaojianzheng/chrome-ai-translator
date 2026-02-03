import { translationCore } from './translation-core.js';

// Default settings
let SERVER_PORT = 3000;
let HEARTBEAT_INTERVAL = 20000;

let ws = null;
let reconnectInterval = 2000;
const MAX_RECONNECT_INTERVAL = 30000;
let isConnected = false;
let heartbeatTimer = null;
let currentReconnectTimer = null;

function startHeartbeat() {
    stopHeartbeat();
    heartbeatTimer = setInterval(() => {
        if (ws && isConnected) {
            console.log('Sending heartbeat...');
            ws.send(JSON.stringify({ type: 'heartbeat' }));
        }
    }, HEARTBEAT_INTERVAL); 
}

function stopHeartbeat() {
    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }
}

function connect() {
    // Clear any existing reconnect timers
    if (currentReconnectTimer) {
        clearTimeout(currentReconnectTimer);
        currentReconnectTimer = null;
    }

    // Close existing connection if any
    if (ws) {
        ws.onclose = null; // Prevent recursion
        ws.close();
        ws = null;
    }

    const url = `ws://localhost:${SERVER_PORT}`;
    console.log(`Connecting to ${url}...`);
    
    try {
        ws = new WebSocket(url);
    } catch (e) {
        console.error('Failed to create WebSocket:', e);
        scheduleReconnect();
        return;
    }

    ws.onopen = () => {
        console.log(`Connected to local bridge server on port ${SERVER_PORT}`);
        isConnected = true;
        reconnectInterval = 2000; 
        updateIcon(true);
        startHeartbeat();
    };

    ws.onmessage = async (event) => {
        let msgId = null;
        try {
            const message = JSON.parse(event.data);
            msgId = message.id;

            if (message.type === 'ping') {
                ws.send(JSON.stringify({ type: 'pong' }));
                return;
            }

            if (message.id && message.text) {
                await handleTranslation(message);
            }
        } catch (err) {
            console.error('Error processing message:', err);
            if (msgId) {
                ws.send(JSON.stringify({ id: msgId, error: `Process error: ${err.message}` }));
            }
        }
    };

    ws.onclose = () => {
        console.log(`Disconnected from port ${SERVER_PORT}.`);
        stopHeartbeat();
        ws = null;
        isConnected = false;
        updateIcon(false);
        scheduleReconnect();
    };

    ws.onerror = (err) => {
        console.error('WebSocket error:', err);
        ws?.close();
    };
}

function scheduleReconnect() {
    if (currentReconnectTimer) clearTimeout(currentReconnectTimer);
    
    console.log(`Reconnecting in ${reconnectInterval}ms...`);
    currentReconnectTimer = setTimeout(() => {
        connect();
    }, reconnectInterval);
    
    reconnectInterval = Math.min(reconnectInterval * 2, MAX_RECONNECT_INTERVAL);
}

async function handleTranslation({ id, text, source, target }) {
    try {
        console.log(`收到翻译请求: ${source} -> ${target}, 长度: ${text?.length}`);
        
        // 使用单例翻译核心
        const result = await translationCore.smartTranslate(text, source, target);
        
        console.log(`翻译成功: ${result.sourceLanguage} -> ${result.targetLanguage}`);

        if (ws && isConnected) {
            ws.send(JSON.stringify({ 
                id, 
                result: result.result,
                sourceLanguage: result.sourceLanguage,
                targetLanguage: result.targetLanguage
            }));
        }
    } catch (err) {
        console.error('翻译过程失败:', err);
        if (ws && isConnected) {
            ws.send(JSON.stringify({ id, error: err.message }));
        }
    }
}

function updateIcon(connected) {
    const color = connected ? '#4caf50' : '#f44336';
    const text = connected ? 'ON' : 'OFF';
    chrome.action.setBadgeBackgroundColor({ color });
    chrome.action.setBadgeText({ text });
}

// Global Exception Handlers
self.addEventListener('error', (event) => {
    console.error('Global worker error:', event.error);
});

self.addEventListener('unhandledrejection', (event) => {
    console.error('Unhandled promise rejection:', event.reason);
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.type === 'GET_STATUS') {
        sendResponse({ connected: isConnected, port: SERVER_PORT });
    } else if (request.type === 'RESTART_CONNECTION') {
        if (request.settings) {
            SERVER_PORT = request.settings.port || 3000;
            HEARTBEAT_INTERVAL = (request.settings.heartbeat || 20) * 1000;
            console.log(`Updating settings and restarting: Port=${SERVER_PORT}, Heartbeat=${HEARTBEAT_INTERVAL}ms`);
            reconnectInterval = 2000; 
            connect(); // Trigger immediate reconnect
        }
    }
    return true;
});

// Load settings and init
chrome.storage.local.get(['serverPort', 'heartbeatSec'], (result) => {
    if (result.serverPort) SERVER_PORT = result.serverPort;
    if (result.heartbeatSec) HEARTBEAT_INTERVAL = result.heartbeatSec * 1000;
    connect();
});
