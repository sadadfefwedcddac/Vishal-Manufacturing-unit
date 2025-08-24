const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');

function ensureDir(dirPath) {
	if (!fs.existsSync(dirPath)) {
		fs.mkdirSync(dirPath, { recursive: true });
	}
}

function getContentType(filePath) {
	const ext = path.extname(filePath).toLowerCase();
	switch (ext) {
		case '.html': return 'text/html; charset=utf-8';
		case '.css': return 'text/css; charset=utf-8';
		case '.js': return 'application/javascript; charset=utf-8';
		case '.svg': return 'image/svg+xml';
		case '.json': return 'application/json; charset=utf-8';
		case '.png': return 'image/png';
		case '.jpg':
		case '.jpeg': return 'image/jpeg';
		case '.ico': return 'image/x-icon';
		default: return 'application/octet-stream';
	}
}

function serveStatic(req, res) {
	const urlObj = new URL(req.url, `http://${req.headers.host}`);
	let pathname = decodeURIComponent(urlObj.pathname);
	if (pathname === '/') pathname = '/index.html';
	const safePath = path.normalize(path.join(PUBLIC_DIR, pathname));
	if (!safePath.startsWith(PUBLIC_DIR)) {
		res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
		return res.end('Forbidden');
	}
	fs.stat(safePath, (err, stats) => {
		if (err || !stats.isFile()) {
			res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
			return res.end('Not Found');
		}
		const stream = fs.createReadStream(safePath);
		res.writeHead(200, { 'Content-Type': getContentType(safePath) });
		stream.pipe(res);
	});
}

function parseBody(req) {
	return new Promise((resolve, reject) => {
		let body = '';
		req.on('data', chunk => {
			body += chunk.toString('utf8');
			if (body.length > 1e6) {
				req.connection.destroy();
				reject(new Error('Payload too large'));
			}
		});
		req.on('end', () => {
			const contentType = (req.headers['content-type'] || '').split(';')[0].trim();
			try {
				if (contentType === 'application/json') {
					resolve(JSON.parse(body || '{}'));
				} else if (contentType === 'application/x-www-form-urlencoded') {
					const params = new URLSearchParams(body);
					const obj = {};
					for (const [k, v] of params.entries()) obj[k] = v;
					resolve(obj);
				} else {
					resolve({});
				}
			} catch (e) {
				reject(e);
			}
		});
	});
}

function isValidEmail(email) {
	return (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/).test(String(email || '').toLowerCase());
}

function validateContact(payload) {
	const errors = [];
	const name = String(payload.name || '').trim();
	const email = String(payload.email || '').trim();
	const phone = String(payload.phone || '').trim();
	const company = String(payload.company || '').trim();
	const message = String(payload.message || '').trim();
	if (name.length < 2) errors.push('Name must be at least 2 characters');
	if (!isValidEmail(email)) errors.push('A valid email is required');
	if (message.length < 5) errors.push('Message must be at least 5 characters');
	if (phone && !(/^[0-9+\-()\s]{7,20}$/).test(phone)) errors.push('Phone format is invalid');
	return { errors, value: { name, email, phone, company, message } };
}

function handleContact(req, res) {
	parseBody(req).then((body) => {
		const { errors, value } = validateContact(body);
		if (errors.length) {
			res.writeHead(400, {
				'Content-Type': 'application/json; charset=utf-8',
				'Access-Control-Allow-Origin': '*'
			});
			return res.end(JSON.stringify({ success: false, error: errors[0] }));
		}
		ensureDir(DATA_DIR);
		let existing = [];
		try {
			if (fs.existsSync(SUBMISSIONS_FILE)) {
				existing = JSON.parse(fs.readFileSync(SUBMISSIONS_FILE, 'utf8'));
				if (!Array.isArray(existing)) existing = [];
			}
		} catch { existing = []; }
		const record = {
			...value,
			ip: req.headers['x-forwarded-for'] || req.socket.remoteAddress,
			userAgent: req.headers['user-agent'],
			timestamp: new Date().toISOString()
		};
		existing.push(record);
		try {
			fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify(existing, null, 2));
			res.writeHead(200, {
				'Content-Type': 'application/json; charset=utf-8',
				'Access-Control-Allow-Origin': '*'
			});
			res.end(JSON.stringify({ success: true, message: 'Thanks! We will get back to you shortly.' }));
		} catch (e) {
			res.writeHead(500, {
				'Content-Type': 'application/json; charset=utf-8',
				'Access-Control-Allow-Origin': '*'
			});
			res.end(JSON.stringify({ success: false, error: 'Failed to save submission' }));
		}
	}).catch(() => {
		res.writeHead(400, {
			'Content-Type': 'application/json; charset=utf-8',
			'Access-Control-Allow-Origin': '*'
		});
		res.end(JSON.stringify({ success: false, error: 'Invalid request body' }));
	});
}

const server = http.createServer((req, res) => {
	const urlObj = new URL(req.url, `http://${req.headers.host}`);
	if (req.method === 'OPTIONS') {
		res.writeHead(204, {
			'Access-Control-Allow-Origin': '*',
			'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
			'Access-Control-Allow-Headers': 'Content-Type'
		});
		return res.end();
	}
	if (req.method === 'POST' && urlObj.pathname === '/api/contact') {
		return handleContact(req, res);
	}
	if (req.method === 'GET') {
		return serveStatic(req, res);
	}
	res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
	res.end('Method Not Allowed');
});

server.listen(PORT, () => {
	console.log(`Vishal Manufacturing Unit server running on http://localhost:${PORT}`);
});