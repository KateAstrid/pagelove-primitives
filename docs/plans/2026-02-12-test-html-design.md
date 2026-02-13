# Test HTML Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create a browser-based test suite for `index.mjs` that mocks fetch via Service Worker, with visual pass/fail results.

**Architecture:** A Service Worker (`test-sw.js`) intercepts same-origin fetch calls and returns canned responses. A test page (`test.html`) registers the SW, imports the library dynamically, and runs sequential assertion-based tests that also render results visually.

**Tech Stack:** Vanilla JS, Service Worker API, `http-server` for local serving.

---

### Task 1: Create test-sw.js

**Files:**
- Create: `test-sw.js`

**Step 1: Write the Service Worker**

```js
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
        { 'content-range': 'selector=#test-crud',   'allow': 'GET, PUT, POST, DELETE' },
        { 'content-range': 'selector=#test-delete',  'allow': 'DELETE' },
        { 'content-range': 'selector=#test-get',     'allow': 'GET' },
        { 'content-range': 'selector=#test-post',    'allow': 'POST' },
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
```

**Step 2: Commit**

```bash
git add test-sw.js
git commit -m "add service worker mock for test suite"
```

---

### Task 2: Create test.html

**Files:**
- Create: `test.html`

**Step 1: Write the complete test page**

The file has four sections: styles, DOM fixtures, test runner utilities, and test cases. All tests run sequentially in a single `<script type="module">`.

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>pagelove-primitives tests</title>
    <style>
        body { font-family: monospace; margin: 20px; background: #1a1a1a; color: #ccc; }
        h1 { font-size: 1.2em; }
        h2 { font-size: 1em; color: #888; margin-top: 1.5em; }
        .pass { color: #4caf50; }
        .fail { color: #f44336; font-weight: bold; }
        .summary { margin-top: 20px; font-size: 1.2em; border-top: 2px solid #444; padding-top: 10px; }
        #fixtures { border: 1px dashed #444; padding: 10px; margin: 20px 0; color: #666; }
        #fixtures::before { content: 'DOM Fixtures'; display: block; font-weight: bold; margin-bottom: 5px; }
    </style>
</head>
<body>
    <h1>pagelove-primitives test suite</h1>
    <div id="test-results"></div>

    <div id="fixtures">
        <div id="test-crud">CRUD Test Element</div>
        <div id="test-delete">Delete Me</div>
        <div id="test-get">Get Target</div>
        <div id="test-post"><span>Original Child</span></div>
        <div id="error-get-500">Error GET Element</div>
        <div id="error-delete-404">Error DELETE Element</div>
        <div id="selector-parent">
            <div>
                <span class="deep-nested">Deeply Nested</span>
            </div>
        </div>
    </div>

    <script type="module">
        // ── Test Runner ──────────────────────────────────────────

        const results = document.getElementById('test-results');
        let passed = 0, failed = 0;

        function assert(condition, name) {
            if (condition) { passed++; log(name, true); }
            else { failed++; log(name, false); }
        }

        async function assertThrows(fn, name, expectedType) {
            try {
                await fn();
                failed++; log(name, false, 'Expected error but none thrown');
            } catch (e) {
                if (expectedType && !(e instanceof expectedType)) {
                    failed++; log(name, false, `Expected ${expectedType.name} but got ${e.constructor.name}`);
                } else {
                    passed++; log(name, true);
                }
            }
        }

        function log(name, pass, detail) {
            const el = document.createElement('div');
            el.className = pass ? 'pass' : 'fail';
            el.textContent = `${pass ? 'PASS' : 'FAIL'}: ${name}${detail ? ` (${detail})` : ''}`;
            results.appendChild(el);
            console[pass ? 'log' : 'error'](`${pass ? '✓' : '✗'} ${name}${detail ? ' — ' + detail : ''}`);
        }

        function section(name) {
            const el = document.createElement('h2');
            el.textContent = name;
            results.appendChild(el);
            console.group(name);
        }

        function endSection() { console.groupEnd(); }

        function summary() {
            const el = document.createElement('div');
            el.className = 'summary ' + (failed === 0 ? 'pass' : 'fail');
            el.textContent = `${passed} passed, ${failed} failed, ${passed + failed} total`;
            results.appendChild(el);
            document.title = failed === 0
                ? `✓ All ${passed} tests passed`
                : `✗ ${failed} failed`;
        }

        function waitFor(condition, timeout = 3000) {
            return new Promise((resolve, reject) => {
                const start = Date.now();
                const check = () => {
                    if (condition()) resolve();
                    else if (Date.now() - start > timeout) reject(new Error('waitFor timeout'));
                    else setTimeout(check, 10);
                };
                check();
            });
        }

        // ── Service Worker Registration ──────────────────────────

        const reg = await navigator.serviceWorker.register('./test-sw.js');
        if (!navigator.serviceWorker.controller) {
            await new Promise(resolve =>
                navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true })
            );
        }

        // ── Import Library ───────────────────────────────────────

        const { PLDocument, PLElement } = await import('./index.mjs');

        // ── Tests ────────────────────────────────────────────────

        // -- PLDocument Construction --
        section('PLDocument Construction');

        const doc = new PLDocument();
        assert(doc.url === window.location.href, 'PLDocument() defaults to window.location.href');

        const docResult = await doc.document;
        assert(docResult === window.document, 'PLDocument.document resolves to window.document for current page');

        const doc2 = new PLDocument(window.location.href);
        assert(doc2.url === window.location.href, 'PLDocument(url) sets url');
        endSection();

        // -- Selector Generation --
        section('Selector Generation (via PLElement)');

        const idEl = document.getElementById('test-crud');
        const idPL = new PLElement(doc.url, idEl);
        assert(idPL.selector === '#test-crud', 'Element with ID returns #id selector');

        const nestedEl = document.querySelector('#selector-parent > div > span');
        const nestedPL = new PLElement(doc.url, nestedEl);
        assert(
            nestedPL.selector === '#selector-parent > div:nth-child(1) > span:nth-child(1)',
            'Nested element with ID ancestor returns correct path'
        );
        endSection();

        // -- OPTIONS Integration --
        section('PLDocument.OPTIONS()');

        await doc.OPTIONS();

        const crudEl = document.getElementById('test-crud');
        await waitFor(() => crudEl.GET);
        assert(typeof crudEl.GET === 'function', 'OPTIONS wires GET on #test-crud');
        assert(typeof crudEl.PUT === 'function', 'OPTIONS wires PUT on #test-crud');
        assert(typeof crudEl.POST === 'function', 'OPTIONS wires POST on #test-crud');
        assert(typeof crudEl.DELETE === 'function', 'OPTIONS wires DELETE on #test-crud');

        const getEl = document.getElementById('test-get');
        await waitFor(() => getEl.GET);
        assert(typeof getEl.GET === 'function', 'OPTIONS wires GET on #test-get');

        const postEl = document.getElementById('test-post');
        await waitFor(() => postEl.POST);
        assert(typeof postEl.POST === 'function', 'OPTIONS wires POST on #test-post');

        const deleteEl = document.getElementById('test-delete');
        await waitFor(() => deleteEl.DELETE);
        assert(typeof deleteEl.DELETE === 'function', 'OPTIONS wires DELETE on #test-delete');
        endSection();

        // -- PLElement.GET --
        section('PLElement.GET()');

        const getNode = await getEl.GET();
        assert(getNode instanceof Node, 'GET() returns a DOM Node');
        assert(getNode.dataset.mock === 'true', 'GET() response contains mock data');
        endSection();

        // -- PLElement.PUT --
        section('PLElement.PUT()');

        const putResponse = await crudEl.PUT('<div id="test-crud">Updated</div>');
        assert(putResponse.ok, 'PUT(body) returns ok response');
        assert(putResponse.status === 200, 'PUT(body) returns status 200');

        let putEventFired = false;
        crudEl.addEventListener('PLMethodCompleted', () => { putEventFired = true; }, { once: true });
        const putResponse2 = await crudEl.PUT();
        assert(putResponse2.ok, 'PUT() without body defaults to element outerHTML');
        assert(putEventFired, 'PUT() dispatches PLMethodCompleted event');
        endSection();

        // -- PLElement.POST --
        section('PLElement.POST()');

        const childCountBefore = postEl.children.length;
        await postEl.POST('<li>New Item</li>');
        assert(postEl.children.length === childCountBefore + 1, 'POST() appends child to element');
        assert(postEl.lastElementChild.tagName === 'LI', 'POST() appends correct element type');
        assert(postEl.lastElementChild.textContent === 'New Item', 'POST() appends correct content');
        endSection();

        // -- PLElement.DELETE --
        section('PLElement.DELETE()');

        assert(document.getElementById('test-delete') !== null, 'Delete target exists before DELETE');
        await deleteEl.DELETE();
        assert(document.getElementById('test-delete') === null, 'DELETE() removes element from DOM');
        endSection();

        // -- Edge Cases --
        section('Edge Cases');

        // POST without body
        await assertThrows(
            () => crudEl.POST(),
            'POST() without body throws error'
        );

        // GET with 500
        const errorGetEl = document.getElementById('error-get-500');
        const errorGetPL = new PLElement(doc.url, errorGetEl);
        try {
            await errorGetPL.GET();
            assert(false, 'GET() with 500 should throw');
        } catch(e) {
            // Note: throws ReferenceError due to responseText scoping bug in GET()
            assert(e instanceof ReferenceError, 'GET() with 500 throws ReferenceError (responseText not in scope)');
        }

        // DELETE with 404 should NOT remove element
        const errorDeleteEl = document.getElementById('error-delete-404');
        const errorDeletePL = new PLElement(doc.url, errorDeleteEl);
        await errorDeletePL.DELETE();
        assert(
            document.getElementById('error-delete-404') !== null,
            'DELETE() with 404 does NOT remove element from DOM'
        );
        endSection();

        // ── Summary ──────────────────────────────────────────────
        summary();
    </script>
</body>
</html>
```

**Step 2: Commit**

```bash
git add test.html
git commit -m "add browser test suite with SW-based fetch mocking"
```

---

### Task 3: Verify tests pass

**Step 1: Start local server**

```bash
npx http-server . -p 8080
```

**Step 2: Open test page**

Open `http://localhost:8080/test.html` in browser.

**Expected:** All tests show green PASS. Title reads "✓ All N tests passed". Console shows grouped test output with checkmarks.

**Step 3: Check edge cases render correctly**

- POST without body → PASS
- GET with 500 → PASS (ReferenceError)
- DELETE with 404 → PASS (element not removed)

---

### Notes

- The GET() error test documents a bug: `responseText` is referenced outside its `const` scope in the `else` branch, causing `ReferenceError` instead of the intended `Response` throw.
- The `#processRequest` method hardcodes `method: 'PUT'` in the PLMethodCompleted event detail regardless of actual HTTP method used.
- DOMSubscriber is loaded from CDN (requires internet). The SW passes through cross-origin requests.
