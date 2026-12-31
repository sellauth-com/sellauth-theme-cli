import dns from 'node:dns';
import fs from 'node:fs';

// Preloaded into every CLI process the tests spawn: only loopback is reachable, so a test
// can never send a request to the real API. Refused hostnames are logged for assertions.
const lookup = dns.lookup;

dns.lookup = function (hostname, options, callback) {
  if (hostname === 'localhost') {
    return lookup.call(this, hostname, options, callback);
  }

  if (process.env.BLOCKED_HOSTS_LOG) {
    fs.appendFileSync(process.env.BLOCKED_HOSTS_LOG, `${hostname}\n`);
  }

  const done = typeof options === 'function' ? options : callback;
  const error = Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), {
    code: 'ENOTFOUND',
    hostname,
  });

  process.nextTick(done, error);
};
