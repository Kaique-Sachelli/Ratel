'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  MapsLeadProspector,
  classifyWebsiteUrl,
  verifyLeadWebsite,
  normalizePhone,
  exportLeadsToFile,
  parseGoogleMapsRpcPayload
} = require('../maps-prospector');

test('parseGoogleMapsRpcPayload extrai empresas, telefones, notas e sites do formato RPC tbm=map do Google Maps', () => {
  const entry = [];
  entry[2] = ['R. Comendador Roseira, 106 - Prado Velho', 'Curitiba - PR', '80215-210'];
  entry[4] = [null, null, null, null, null, null, null, 4.9, 397];
  entry[7] = ['https://www.instagram.com/oficinachile', 'instagram.com'];
  entry[9] = [null, null, -25.45, -49.26];
  entry[11] = 'Mecânica Chile - Oficina em Curitiba';
  entry[13] = ['Oficina mecânica', 'Mecânico'];
  entry[39] = 'R. Comendador Roseira, 106 - Prado Velho, Curitiba - PR, 80215-210';
  entry[78] = 'ChIJ1234567890';
  entry[178] = [[['(41) 99584-6476']]];

  const wrapper = [];
  wrapper[14] = entry;
  const payload = ")]}'\n" + JSON.stringify([['Oficinas Mecânicas em Curitiba, PR', [wrapper]]]);

  const parsed = parseGoogleMapsRpcPayload(payload, 'Oficinas Mecânicas', 'Curitiba, PR');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'Mecânica Chile - Oficina em Curitiba');
  assert.equal(parsed[0].category, 'Oficina mecânica');
  assert.equal(parsed[0].phone, '(41) 99584-6476');
  assert.equal(parsed[0].rating, '4,9');
  assert.equal(parsed[0].reviewsCount, '397');
  assert.equal(parsed[0].websiteUrl, 'https://www.instagram.com/oficinachile');
});

test('classifyWebsiteUrl separa corretamente Sem Site, Só Rede Social e Com Site Próprio', () => {
  const noSite1 = classifyWebsiteUrl('');
  assert.equal(noSite1.websiteStatus, 'no_website');

  const noSiteMaps = classifyWebsiteUrl('https://www.google.com/maps/place/Padaria+Central');
  assert.equal(noSiteMaps.websiteStatus, 'no_website');

  const insta = classifyWebsiteUrl('https://www.instagram.com/clinicaodonto_sp');
  assert.equal(insta.websiteStatus, 'social_only');
  assert.equal(insta.socialPlatform, 'Instagram');
  assert.equal(insta.websiteStatusLabel, 'Só Instagram');

  const wa = classifyWebsiteUrl('https://wa.me/5511999998888');
  assert.equal(wa.websiteStatus, 'social_only');
  assert.equal(wa.socialPlatform, 'WhatsApp');

  const realSite = classifyWebsiteUrl('https://www.odontopremiumsp.com.br');
  assert.equal(realSite.websiteStatus, 'has_website');
  assert.equal(realSite.domain, 'odontopremiumsp.com.br');
});

test('verifyLeadWebsite verifica se o domínio abre via HTTP/HTTPS e extrai título', async () => {
  const fakeFetch = async (url) => {
    if (url.includes('foradoar.com.br')) {
      return {
        status: 503,
        url,
        text: async () => 'Service Unavailable'
      };
    }
    return {
      status: 200,
      url: 'https://odontopremiumsp.com.br/',
      text: async () => '<html><head><title>Odonto Premium SP - Implantes</title></head><body></body></html>'
    };
  };

  const activeRes = await verifyLeadWebsite('https://odontopremiumsp.com.br', { fetchImpl: fakeFetch });
  assert.equal(activeRes.websiteStatus, 'has_website');
  assert.equal(activeRes.online, true);
  assert.equal(activeRes.hasSsl, true);
  assert.equal(activeRes.siteTitle, 'Odonto Premium SP - Implantes');

  const deadRes = await verifyLeadWebsite('https://foradoar.com.br', { fetchImpl: fakeFetch });
  assert.equal(deadRes.websiteStatus, 'no_website');
  assert.equal(deadRes.online, false);
});

test('normalizePhone formata telefone brasileiro e gera link direto do WhatsApp', () => {
  const p = normalizePhone('(11) 98765-4321');
  assert.equal(p.display, '(11) 98765-4321');
  assert.equal(p.whatsappUrl, 'https://wa.me/5511987654321');
});

test('MapsLeadProspector executa busca no Google Maps, classifica sites, gera abordagem e exporta Excel/CSV/MD', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ratel-maps-test-'));
  const storageFile = path.join(tmpDir, 'prospector.json');

  const fakeScraper = async () => [
    {
      name: 'Clínica Sorriso Perfeito',
      category: 'Clínica Odontológica',
      phone: '(11) 99123-4567',
      address: 'Av. Paulista, 1000 - São Paulo, SP',
      rating: '4,9',
      reviewsCount: '128',
      websiteUrl: '',
      mapsUrl: 'https://www.google.com/maps/place/Sorriso+Perfeito'
    },
    {
      name: 'Studio Dental Bela Vista',
      category: 'Dentista',
      phone: '(11) 98888-7777',
      address: 'Rua Augusta, 500 - São Paulo, SP',
      rating: '4,7',
      reviewsCount: '64',
      websiteUrl: 'https://instagram.com/studiodentalbv',
      mapsUrl: 'https://www.google.com/maps/place/Studio+Dental'
    },
    {
      name: 'Implantes Paulista Prime',
      category: 'Clínica Odontológica',
      phone: '(11) 3222-1111',
      address: 'Alameda Santos, 800 - São Paulo, SP',
      rating: '4,8',
      reviewsCount: '210',
      websiteUrl: 'https://implantespaulistaprime.com.br',
      mapsUrl: 'https://www.google.com/maps/place/Implantes+Paulista'
    }
  ];

  const fakeFetch = async (url) => ({
    ok: true,
    status: 200,
    url,
    text: async () => '<html><head><title>Implantes Paulista Prime</title></head></html>',
    json: async () => ({
      message: {
        content: 'Olá! Vi a Clínica Sorriso Perfeito no Google Maps com nota 4,9 e notei que estão sem site próprio.'
      }
    })
  });

  const prospector = new MapsLeadProspector(storageFile, {
    scraper: fakeScraper,
    fetchImpl: fakeFetch
  });

  const snap = await prospector.startSearch({
    niche: 'Clínicas Odontológicas',
    region: 'São Paulo, SP',
    targetCount: 10,
    verifyHttp: true
  });

  assert.equal(snap.status, 'completed');
  assert.equal(snap.stats.total, 3);
  assert.equal(snap.stats.noWebsite, 1);
  assert.equal(snap.stats.socialOnly, 1);
  assert.equal(snap.stats.hasWebsite, 1);

  const noSiteLead = snap.leads.find((l) => l.name === 'Clínica Sorriso Perfeito');
  assert.ok(noSiteLead);
  assert.equal(noSiteLead.websiteStatus, 'no_website');
  assert.equal(noSiteLead.whatsappUrl, 'https://wa.me/5511991234567');

  // Atualiza etapa para "Para Contatar"
  const afterUpdate = prospector.updateLead(noSiteLead.id, { stage: 'to_contact' });
  assert.equal(afterUpdate.stats.selected, 1);

  // Gera abordagem personalizada com IA
  const pitchRes = await prospector.generateLeadPitch(noSiteLead.id);
  assert.equal(pitchRes.ok, true);
  assert.ok(pitchRes.pitch.includes('Sorriso Perfeito'));

  // Testa exportação para Excel (.xlsx), CSV (.csv) e Markdown (.md)
  const xlsxPath = path.join(tmpDir, 'clientes.xlsx');
  const csvPath = path.join(tmpDir, 'clientes.csv');
  const mdPath = path.join(tmpDir, 'clientes.md');

  const rXlsx = await exportLeadsToFile(prospector.snapshot().leads, xlsxPath);
  assert.equal(rXlsx.ok, true);
  assert.ok(fs.existsSync(xlsxPath) && fs.statSync(xlsxPath).size > 1000);

  const rCsv = await exportLeadsToFile(prospector.snapshot().leads, csvPath);
  assert.equal(rCsv.ok, true);
  const csvText = fs.readFileSync(csvPath, 'utf8');
  assert.ok(csvText.includes('Clínica Sorriso Perfeito'));
  assert.ok(csvText.includes('Sem site próprio'));

  const rMd = await exportLeadsToFile(prospector.snapshot().leads, mdPath);
  assert.equal(rMd.ok, true);
  const mdText = fs.readFileSync(mdPath, 'utf8');
  assert.ok(mdText.includes('Studio Dental Bela Vista'));
});

test('Interface da Central do Agente e Preload expõem a variação Prospector Google Maps', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.ok(html.includes('id="as-tab-maps"'));
  assert.ok(html.includes('id="as-view-maps"'));
  assert.ok(html.includes('id="mp-search-form"'));
  assert.ok(html.includes('id="mp-leads-list"'));

  const preload = fs.readFileSync(path.join(__dirname, '..', 'preload.js'), 'utf8');
  assert.ok(preload.includes('mapsProspectorStart'));
  assert.ok(preload.includes('mapsProspectorVerifySite'));
  assert.ok(preload.includes('mapsProspectorExport'));
});
