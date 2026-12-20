// observability.js
// Log JSON, request ID, dan access log untuk product-service (Express). Tanpa library tambahan.
const { AsyncLocalStorage } = require('node:async_hooks');
const { randomUUID } = require('node:crypto');

const storage = new AsyncLocalStorage();
const VALID_ID = /^[A-Za-z0-9._-]{8,64}$/;
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

function createLogger(service, level = process.env.LOG_LEVEL || 'info') {
  const threshold = LEVELS[level] ?? LEVELS.info;

  function emit(name, msg, fields = {}) {
    if (LEVELS[name] < threshold) return;
    const context = storage.getStore() ?? {};
    process.stdout.write(
      JSON.stringify({
        time: new Date().toISOString(),
        level: name,
        msg,
        service,
        ...context,
        ...fields,
      }) + '\n',
    );
  }

  return {
    debug: (msg, fields) => emit('debug', msg, fields),
    info: (msg, fields) => emit('info', msg, fields),
    warn: (msg, fields) => emit('warn', msg, fields),
    error: (msg, fields) => emit('error', msg, fields),
  };
}

function observability(service = 'product-service') {
  const log = createLogger(service);

  return function requestObservability(req, res, next) {
    const incoming = req.get('x-request-id');
    const requestId = VALID_ID.test(incoming ?? '') ? incoming : randomUUID();
    req.id = requestId;
    res.set('X-Request-Id', requestId);

    const started = performance.now();
    const path = req.originalUrl.split('?')[0];

    res.on('close', () => {
      const status = res.writableFinished ? res.statusCode : 499;
      const ms = Math.round(performance.now() - started);
      const level = path === '/health' ? 'debug' : status >= 500 ? 'error' : 'info';
      log[level]('request selesai', {
        requestId,
        method: req.method,
        path,
        status,
        ms,
      });
    });

    storage.run({ requestId }, next);
  };
}

module.exports = { observability, createLogger };
