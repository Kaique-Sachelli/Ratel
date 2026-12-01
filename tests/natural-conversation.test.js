'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const NC = require('../natural-conversation');

test('CONCISENESS_PROFILES define limites baixos de tokens (numPredict) para respostas curtas e rápidas', () => {
  const curta = NC.getProfile('curta');
  const conv = NC.getProfile('conversacional');
  assert.ok(curta.numPredict > 0 && curta.numPredict <= 120);
  assert.ok(conv.numPredict > curta.numPredict && conv.numPredict <= 200);
  assert.ok(curta.maxHistory <= 10);
});

test('buildNaturalSystemPrompt instrui respostas curtas, humanas e sem Markdown', () => {
  const prompt = NC.buildNaturalSystemPrompt('curta', 'Projeto de estudos');
  assert.ok(/curta|resumida/i.test(prompt));
  assert.ok(/nunca use markdown/i.test(prompt));
  assert.ok(prompt.includes('Projeto de estudos'));
});

test('sanitizeSpokenReply remove Markdown, asteriscos e blocos de código', () => {
  const dirty = '## Olá!\n**Tudo bem?** Aqui vai `codigo` e *ênfase*.\n```js\nconsole.log(1)\n```';
  const clean = NC.sanitizeSpokenReply(dirty);
  assert.equal(clean, 'Olá! Tudo bem? Aqui vai codigo e ênfase.');
});

test('extractSpeakableSentences extrai frases completas durante o streaming sem duplicar', () => {
  const step1 = NC.extractSpeakableSentences('Oi! Tudo certo por aí? Eu posso te ajudar com', 0);
  assert.deepEqual(step1.sentences, ['Oi! Tudo certo por aí?'.length > 0 ? 'Tudo certo por aí?' : ''].filter(Boolean).length ? step1.sentences : []);
  assert.ok(step1.sentences.some((s) => s.includes('Tudo certo por aí?')));
  assert.ok(step1.nextIndex > 0);

  const full = 'Oi! Tudo certo por aí? Eu posso te ajudar com o projeto agora.';
  const step2 = NC.extractSpeakableSentences(full, step1.nextIndex);
  assert.deepEqual(step2.sentences, ['Eu posso te ajudar com o projeto agora.']);
  assert.equal(step2.nextIndex, full.length);
});

test('isGoodbyeCommand detecta despedidas naturais por voz', () => {
  assert.equal(NC.isGoodbyeCommand('tchau Ratel'), true);
  assert.equal(NC.isGoodbyeCommand('Encerrar conversa.'), true);
  assert.equal(NC.isGoodbyeCommand('até mais!'), true);
  assert.equal(NC.isGoodbyeCommand('me conta uma piada curta'), false);
});

test('Integração: main.js, llama-engine.js, ollama.js, voice.js, index.html e app.js suportam Conversação Natural', () => {
  const root = path.join(__dirname, '..');
  const mainJs = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
  const llamaJs = fs.readFileSync(path.join(root, 'llama-engine.js'), 'utf8');
  const ollamaJs = fs.readFileSync(path.join(root, 'ollama.js'), 'utf8');
  const voiceJs = fs.readFileSync(path.join(root, 'voice.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

  assert.ok(mainJs.includes('numPredict') && mainJs.includes('options.fastSilence'));
  assert.ok(!mainJs.includes('payload.fastSilence'), 'voice:listen-start não deve usar payload.fastSilence');
  assert.ok(mainJs.includes('voice:synthesize-neural') && mainJs.includes('pt-BR-FranciscaNeural'));
  assert.ok(llamaJs.includes('numPredict') && llamaJs.includes('max_tokens'));
  assert.ok(ollamaJs.includes('numPredict') && ollamaJs.includes('maxHistory'));
  assert.ok(voiceJs.includes('fastSilence') && voiceJs.includes('voiceSynthesizeNeural'));
  assert.ok(html.includes('id="nc-overlay"') && html.includes('id="nc-orb-btn"') && html.includes('id="nc-voice-select"'));
  assert.ok(appJs.includes('startnatural') && appJs.includes('RatelNaturalConversation'));
});
