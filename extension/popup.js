const portInput = document.getElementById('portInput');
const heartbeatInput = document.getElementById('heartbeatInput');
const saveBtn = document.getElementById('saveBtn');

function loadSettings() {
    chrome.storage.local.get(['serverPort', 'heartbeatSec'], (result) => {
        if (result.serverPort) portInput.value = result.serverPort;
        if (result.heartbeatSec) heartbeatInput.value = result.heartbeatSec;
    });
}

function updateStatus() {
    chrome.runtime.sendMessage({ type: 'GET_STATUS' }, (response) => {
        const statusBox = document.getElementById('statusBox');
        const statusText = document.getElementById('statusText');
        
        if (response && response.connected) {
            statusBox.className = 'status-box connected';
            statusText.textContent = `已连接 (端口: ${response.port || 3000})`;
        } else {
            statusBox.className = 'status-box disconnected';
            statusText.textContent = '未连接 (重试中)';
        }
    });
}

saveBtn.addEventListener('click', () => {
    const port = parseInt(portInput.value) || 3000;
    const heartbeat = parseInt(heartbeatInput.value) || 20;

    chrome.storage.local.set({ 
        serverPort: port, 
        heartbeatSec: heartbeat 
    }, () => {
        saveBtn.textContent = '已保存！正在重启...';
        saveBtn.disabled = true;
        
        // Notify background to re-initialize with new settings
        chrome.runtime.sendMessage({ 
            type: 'RESTART_CONNECTION',
            settings: { port, heartbeat }
        });

        setTimeout(() => {
            saveBtn.textContent = '保存并重启连接';
            saveBtn.disabled = false;
        }, 1500);
    });
});

// Initial
loadSettings();
updateStatus();
setInterval(updateStatus, 1000);
