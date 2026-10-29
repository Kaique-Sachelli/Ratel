'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { LlamaEngine } = require('../llama-engine');

test('LlamaEngine discovers embedded llama-server.exe and local qwen3.5:4b GGUF model', () => {
  const engine = new LlamaEngine();
  const bin = engine.findBinary();
  assert.equal(bin.found, true, 'Deve encontrar o llama-server.exe em engine/llama');
  assert.equal(engine.isAvailable(), true, 'Motor nativo deve estar disponível');

  const models = engine.discoverModels();
  assert.ok(models.length >= 1, 'Deve encontrar pelo menos um modelo GGUF');
  const qwen = engine.resolveModel('qwen3.5:4b');
  assert.ok(qwen, 'Deve resolver o modelo qwen3.5:4b');
  assert.equal(qwen.name, 'qwen3.5:4b');
  assert.ok(qwen.size > 2_000_000_000, 'Tamanho do GGUF deve ser > 2 GB');
  assert.equal(engine.canServeModel('qwen3.5:4b'), true);
  assert.equal(engine.canServeModel('gemma4:31b-cloud'), false);
});

test('LlamaEngine converts Ollama messages (including images and tool_calls) to OpenAI format', () => {
  const engine = new LlamaEngine();
  const converted = engine.convertMessagesToOpenAI([
    { role: 'system', content: 'Você é o Ratel.' },
    { role: 'user', content: 'O que há nesta imagem?', images: ['aGVsbG8='] },
    {
      role: 'assistant',
      content: '',
      tool_calls: [{ function: { name: 'list_directory', arguments: { path: '.' } } }]
    },
    { role: 'tool', tool_name: 'list_directory', content: '{"entries":["a.txt"]}' }
  ]);

  assert.equal(converted.length, 4);
  assert.equal(converted[0].role, 'system');
  assert.ok(Array.isArray(converted[1].content));
  assert.equal(converted[1].content[0].type, 'image_url');
  assert.equal(converted[1].content[0].image_url.url, 'data:image/png;base64,aGVsbG8=');
  assert.equal(converted[2].role, 'assistant');
  assert.equal(converted[2].tool_calls[0].function.name, 'list_directory');
  assert.equal(converted[2].tool_calls[0].function.arguments, '{"path":"."}');
  assert.equal(converted[3].role, 'tool');
  assert.equal(converted[3].tool_call_id, converted[2].tool_calls[0].id);
});
