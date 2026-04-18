const { test, describe } = require('node:test');
const assert = require('node:assert');

describe('bridge.js exports tests', () => {
  test('module loads without errors', () => {
    const bridge = require('../bridge.js');
    assert.ok(bridge);
  });

  test('checkHealth is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.checkHealth, 'function');
  });

  test('askLlama is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.askLlama, 'function');
  });

  test('getTelegramUpdates is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.getTelegramUpdates, 'function');
  });

  test('sendTelegramMessage is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.sendTelegramMessage, 'function');
  });

  test('buildMessages is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.buildMessages, 'function');
  });

  test('processUpdate is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.processUpdate, 'function');
  });

  test('SESSIONS_FILE is a string', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.SESSIONS_FILE, 'string');
    assert.ok(bridge.SESSIONS_FILE.endsWith('sessions.jsonl'));
  });

  test('MAX_HISTORY is a number', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.MAX_HISTORY, 'number');
    assert.ok(bridge.MAX_HISTORY > 0);
  });

  test('LLAMA_BASE_URL is a string', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.LLAMA_BASE_URL, 'string');
    assert.ok(bridge.LLAMA_BASE_URL.startsWith('http'));
  });

  test('LLAMA_MODEL is a string', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.LLAMA_MODEL, 'string');
  });

  test('TELEGRAM_BOT_TOKEN is a string', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.TELEGRAM_BOT_TOKEN, 'string');
  });

  test('sessions is a Map', () => {
    const bridge = require('../bridge.js');
    assert.ok(bridge.sessions instanceof Map);
  });

  test('appendSession is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.appendSession, 'function');
  });

  test('loadSessions is a function', () => {
    const bridge = require('../bridge.js');
    assert.strictEqual(typeof bridge.loadSessions, 'function');
  });
});

describe('buildMessages logic', () => {
  test('adds system prompt', () => {
    const bridge = require('../bridge.js');
    const messages = bridge.buildMessages('123', 'hello');
    assert.strictEqual(messages[0].role, 'system');
    assert.ok(messages[0].content.length > 0);
  });

  test('adds user message at end', () => {
    const bridge = require('../bridge.js');
    const messages = bridge.buildMessages('123', 'hello');
    const lastMsg = messages[messages.length - 1];
    assert.strictEqual(lastMsg.role, 'user');
    assert.strictEqual(lastMsg.content, 'hello');
  });
});