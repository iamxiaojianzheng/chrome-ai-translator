# Chrome AI Bridge

利用 Chrome 浏览器的内置 AI 模型（Gemini Nano）通过 HTTP API 进行翻译。
支持**长文本智能拆分与格式还原**，自动处理 API 长度限制并保留原始换行符。

## 特性
- **内置 AI**: 使用浏览器原生能力，无需外网访问 LLM 服务（一旦模型下载完成）。
- **智能拆分**: 完美支持超长文本翻译，自动切割并还原原始排版（如段落、换行）。
- **格式保留**: 改进的合并逻辑，彻底解决翻译后文本变“一坨”的问题。
- **自定义配置**: 支持自定义服务器端口和心跳频率。

1. **Chrome 浏览器** (建议 Canary 或 Dev 128+ 版本).
2. **启用 AI 标志**:
   - 打开 `chrome://flags/#translation-api` 并设置为 **Enabled**.
   - 打开 `chrome://flags/#language-detection-api` 并设置为 **Enabled**.
   - 打开 `chrome://flags/#optimization-guide-on-device-model` 并设置为 **Enabled BypassPerfRequirement**.
   - 打开 `chrome://flags/#prompt-api-for-gemini-nano` 并设置为 **Enabled**.
   - 重启 Chrome.
3. **确认组件下载**:
   - 访问 `chrome://components` 找到 **Optimization Guide On Device Model**，确保版本不是 `0.0.0.0` 且已下载完成。
4. **下载语言包**:
   - 在 Chrome 控制台测试 `await translation.createTranslator({sourceLanguage: 'en', targetLanguage: 'zh'})`，浏览器会自动触发下载模型。

## 安装与运行

### 1. 启动中转服务器

```bash
cd server
npm install
# 默认 3000 端口启动
npm start 
# 或指定端口启动
node server.js --port 4000
```
服务器将在指定端口（默认 `3000`）同时处理 HTTP 和 WebSocket 请求。

### 2. 加载 Chrome 扩展

1. 打开 Chrome 扩展管理页 `chrome://extensions/`.
2. 开启右上角的 **开发者模式 (Developer mode)**.
3. 点击 **加载已解压的扩展程序 (Load unpacked)**.
4. 选择本项目中的 `extension` 目录.
5. 扩展加载后会自动通过 WebSocket 连接到 `ws://localhost:3000`，查看 Server 终端应显示 `Chrome Extension connected`.

## 使用 API

发送 POST 请求到 `http://localhost:3000/translate`:

```bash
curl -X POST http://localhost:3000/translate \
-H "Content-Type: application/json" \
-d '{
    "text": "Hello world",
    "source": "en",
    "target": "zh"
}'
```

响应:
```json
{
    "translated": "你好世界"
}
```

## 支持的语言

根据 Chrome AI 官方文档和社区测试，目前支持的常见语言代码 (BCP 47) 包括：

- **英语**: `en`
- **中文 (简体)**: `zh`
- **中文 (繁体)**: `zh-Hant`
- **日语**: `ja`
- **韩语**: `ko`
- **法语**: `fr`
- **德语**: `de`
- **西班牙语**: `es`
- **意大利语**: `it`
- **葡萄牙语**: `pt`
- **俄语**: `ru`
- **印地语**: `hi`
- **越南语**: `vi`
- **土耳其语**: `tr`
- **泰语**: `th`

### 如何检查语言对是否支持？

您可以在 Chrome 控制台运行以下代码来检查特定的翻译对：

```javascript
// 检查从英语翻译到中文是否支持
await Translator.availability({
  sourceLanguage: 'en',
  targetLanguage: 'zh',
}); 
// 返回值可能为: 'available', 'after-download', 或 'no'
```

## 注意事项

- **Service Worker 休眠**: Chrome 会杀掉不活跃的 Service Worker。虽然代码中有简单的重连机制，但长时间不使用可能需要手动刷新扩展或触发相关事件。
- **并发**: 当前实现是简单的请求队列，适合个人使用。
