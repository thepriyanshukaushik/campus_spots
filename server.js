const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const PUBLIC_ROOT = path.join(ROOT, 'public');
const DATA_FILE = path.join(ROOT, 'data', 'places.json');
const PORT = process.env.PORT || 3000;
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };

function readPlaces() { return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); }
function writePlaces(places) { fs.writeFileSync(DATA_FILE, JSON.stringify(places, null, 2)); }
function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function bodyJson(req) {
  return new Promise((resolve, reject) => {
    let raw = ''; req.on('data', chunk => { raw += chunk; if (raw.length > 20000) reject(new Error('Request too large')); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { reject(new Error('Invalid JSON')); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
  try {
    if (url.pathname === '/api/places' && req.method === 'GET') {
      const places = readPlaces().filter(p => url.searchParams.get('all') === 'true' || p.status === 'approved');
      return send(res, 200, places);
    }
    if (url.pathname === '/api/places' && req.method === 'POST') {
      const input = await bodyJson(req);
      const name = String(input.name || '').trim().slice(0, 80);
      const category = String(input.category || 'Other');
      const description = String(input.description || '').trim().slice(0, 240);
      if (!name || !description) return send(res, 400, { error: 'Place name and description are required.' });
      const allowed = ['Food', 'Study', 'Hangout', 'Services', 'Safety', 'Other'];
      if (!allowed.includes(category)) return send(res, 400, { error: 'Choose a valid category.' });
      const places = readPlaces();
      const item = { id: `p${Date.now()}`, name, category, description, lat: Number(input.lat) || 12.9716, lng: Number(input.lng) || 77.5946, status: 'pending', rating: null, reviews: [], createdAt: new Date().toISOString() };
      places.push(item); writePlaces(places);
      return send(res, 201, item);
    }
    const reviewMatch = url.pathname.match(/^\/api\/places\/([^/]+)\/reviews$/);
    if (reviewMatch && req.method === 'POST') {
      const input = await bodyJson(req); const rating = Number(input.rating); const text = String(input.text || '').trim().slice(0, 300);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !text) return send(res, 400, { error: 'Choose a 1–5 rating and add a short review.' });
      const places = readPlaces(); const place = places.find(p => p.id === reviewMatch[1] && p.status === 'approved');
      if (!place) return send(res, 404, { error: 'Approved place not found.' });
      place.reviews.push({ id: `r${Date.now()}`, rating, text, createdAt: new Date().toISOString() });
      place.rating = Math.round(place.reviews.reduce((sum, review) => sum + review.rating, 0) / place.reviews.length * 10) / 10;
      writePlaces(places); return send(res, 201, place);
    }
    const approveMatch = url.pathname.match(/^\/api\/places\/([^/]+)\/approve$/);
    if (approveMatch && req.method === 'POST') {
      const places = readPlaces(); const place = places.find(p => p.id === approveMatch[1]);
      if (!place) return send(res, 404, { error: 'Place not found.' });
      place.status = 'approved'; place.approvedAt = new Date().toISOString(); writePlaces(places); return send(res, 200, place);
    }
    if (url.pathname.startsWith('/api/')) return send(res, 404, { error: 'API route not found.' });
    const requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(PUBLIC_ROOT, `.${requested}`);
    if (!file.startsWith(PUBLIC_ROOT + path.sep)) return send(res, 403, 'Forbidden', 'text/plain');
    fs.readFile(file, (err, data) => err ? send(res, 404, 'Not found', 'text/plain') : send(res, 200, data, MIME[path.extname(file)] || 'application/octet-stream'));
  } catch (error) { send(res, 400, { error: error.message || 'Request failed.' }); }
});

server.listen(PORT, () => console.log(`Campus Compass demo running at http://localhost:${PORT}`));
