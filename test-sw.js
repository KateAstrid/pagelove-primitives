// test-sw.js — Mock fetch layer for pagelove-primitives tests

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);
    const method = event.request.method;
    const range = event.request.headers.get('Range') || '';

    // Pass through cross-origin (CDN imports, etc.)
    if (url.origin !== self.location.origin) return;

    // Mock OPTIONS requests (PLDocument.OPTIONS)
    if (method === 'OPTIONS') {
        event.respondWith(mockOptionsResponse());
        return;
    }

    // Mock element requests with Range: selector=...
    if (range.startsWith('selector=')) {
        const selector = range.replace('selector=', '');
        event.respondWith(mockElementResponse(method, selector, event.request));
        return;
    }

    // Everything else (navigation, module imports) passes through
});

function mockOptionsResponse() {
    const boundary = 'test-boundary-123';
    const parts = [
        // The live server emits Content-Range in the HTTP `<unit> <value>` form (space separator),
        // so exercise that here; keep one legacy `selector=` entry to prove both forms parse.
        { 'content-range': 'selector #test-crud',    'allow': 'GET, PUT, POST, DELETE' },
        { 'content-range': 'selector #test-delete',  'allow': 'DELETE' },
        { 'content-range': 'selector=#test-get',     'allow': 'GET' },
        { 'content-range': 'selector #test-post',    'allow': 'POST' },
    ];

    let body = '';
    for (const headers of parts) {
        body += `--${boundary}\r\n`;
        for (const [key, value] of Object.entries(headers)) {
            body += `${key}: ${value}\r\n`;
        }
        body += '\r\n';
    }
    body += `--${boundary}--`;

    return new Response(body, {
        status: 200,
        headers: { 'Content-Type': `multipart/mixed; boundary=${boundary}` }
    });
}

async function mockElementResponse(method, selector, request) {
    // Error routes
    if (selector === '#error-get-500' && method === 'GET') {
        return new Response('Internal Server Error', { status: 500 });
    }
    if (selector === '#error-delete-404' && method === 'DELETE') {
        return new Response('Not Found', { status: 404 });
    }

    switch (method) {
        case 'GET':
            return new Response(
                `<div data-mock="true">Mock GET response for ${selector}</div>`,
                { status: 200, headers: { 'Content-Type': 'text/html' } }
            );
        case 'PUT':
            return new Response('OK', { status: 200 });
        case 'POST': {
            const body = await request.text();
            return new Response(body, {
                status: 200,
                headers: { 'Content-Type': 'text/html' }
            });
        }
        case 'DELETE':
            return new Response('OK', { status: 200 });
        default:
            return new Response('Method Not Allowed', { status: 405 });
    }
}
