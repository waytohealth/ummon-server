'use strict';

var { afterAll, beforeAll, expect, jest, test } = require('@jest/globals');
var fs = require('fs');
var os = require('os');
var path = require('path');
var http = require('http');
var net = require('net');
var rimraf = require('rimraf');
var helpers = require('./helpers');

// server.js registers its shutdown handler through `death`. Capture it rather
// than letting it listen for real signals inside the jest worker
var onDeath;
jest.mock('death', function () {
  return function () {
    return function (callback) {
      onDeath = callback;
    };
  };
});

jest.mock('daemon', function () {
  return jest.fn();
});

// Keep a handle on the ummon instance server.js creates
var mockUmmon;
jest.mock('../lib/ummon', function () {
  var actual = jest.requireActual('../lib/ummon');
  return function (options) {
    mockUmmon = actual(options);
    return mockUmmon;
  };
});

// Keep a handle on the restify server so it can be closed afterwards
var restify = require('../lib/restify');
var createServer = restify.createServer;
var restifyServer;
jest.spyOn(restify, 'createServer').mockImplementation(function () {
  restifyServer = createServer.apply(this, arguments);
  return restifyServer;
});

var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ummon-server-test-'));
var credentials = Buffer.from('ummon:secret').toString('base64');
var port;
var originalArgv = process.argv;

function getFreePort() {
  return new Promise(function (resolve, reject) {
    var srv = net.createServer();
    srv.on('error', reject);
    srv.listen(0, function () {
      var p = srv.address().port;
      srv.close(function () {
        resolve(p);
      });
    });
  });
}

function request(method, urlPath, options) {
  options = options || {};
  return new Promise(function (resolve, reject) {
    var headers = {};
    if (options.auth !== false) {
      headers.Authorization = 'Basic ' + credentials;
    }
    var req = http.request({host: '127.0.0.1', port: port, method: method, path: urlPath, headers: headers}, function (res) {
      var body = '';
      res.setEncoding('utf8');
      res.on('data', function (chunk) {
        body += chunk;
      });
      res.on('end', function () {
        var json;
        try {
          json = JSON.parse(body);
        } catch (e) {
          json = undefined;
        }
        resolve({status: res.statusCode, body: body, json: json});
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function loadServer(configPath, pidfile, extraArgs) {
  process.argv = ['node', 'server.js', '--config', configPath, '--pidfile', pidfile].concat(extraArgs || []);
  require('../server');
}

var exitSpy;
var configPath;

beforeAll(async function () {
  exitSpy = jest.spyOn(process, 'exit').mockImplementation(function () {});
  jest.spyOn(console, 'log').mockImplementation(function () {});

  port = await getFreePort();

  configPath = path.join(tmpDir, 'config.json');
  fs.writeFileSync(configPath, JSON.stringify({
    port: port,
    pause: true,
    autoSave: false,
    tasksPath: false,
    credentials: [credentials],
    log: {path: path.join(tmpDir, 'server.log'), level: 'debug', period: '1w', count: 4}
  }));

  loadServer(configPath, path.join(tmpDir, 'ummon.pid'), ['--daemon']);

  // Wait for the server to start listening
  for (var i = 0; i < 50; i++) {
    try {
      await request('GET', '/');
      return;
    } catch (e) {
      await helpers.delay(50);
    }
  }
  throw new Error('server.js never started listening on port ' + port);
});

afterAll(function (done) {
  process.argv = originalArgv;
  rimraf.sync(tmpDir);
  restifyServer.close(done);
});


test('Daemonizes when --daemon is passed', function () {
  expect(require('daemon')).toHaveBeenCalled();
});

test('Rejects requests without credentials', async function () {
  var res = await request('GET', '/', {auth: false});

  expect(res.status).toBe(401);
});

test('Serves the api on its routes', async function () {
  var res = await request('GET', '/');

  expect(res.status).toBe(200);
  expect(res.json.ok).toBe(true);
  expect(res.json.port).toBe(port);

  // Handlers that call next() are logged with the route that matched
  res = await request('GET', '/status');

  expect(res.status).toBe(200);
  expect(res.json.isPaused).toBe(true);
});

// BUG: server.js calls ummon.getTasks() without a callback when a socket
// connects. getTasks throws, the server's domain catches it and calls
// process.exit(1). Remove .failing once that's fixed
test.failing('Pushes tasks and runs to socket.io clients', async function () {
  var socket = require('socket.io-client')('http://127.0.0.1:' + port, {transports: ['websocket'], forceNew: true});

  try {
    var tasks = await new Promise(function (resolve, reject) {
      socket.on('send:tasks', resolve);
      setTimeout(function () {
        reject(new Error('Never received send:tasks'));
      }, 1000);
    });
    expect(tasks).toBeTruthy();

    var runs = new Promise(function (resolve) {
      socket.on('send:runs', resolve);
    });
    mockUmmon.emit('queue.new', {});
    expect(await runs).toEqual([]);
  } finally {
    socket.close();
  }
});

test('Logs requests that do not match a route', async function () {
  var res = await request('GET', '/not-a-route');

  expect(res.status).toBe(404);
});

test('Exits quietly when stdout is closed while piping', function () {
  exitSpy.mockClear();

  process.stdout.emit('error', {code: 'EPIPE'});
  expect(exitSpy).toHaveBeenCalledWith(0);

  exitSpy.mockClear();
  process.stdout.emit('error', {code: 'EOTHER'});
  expect(exitSpy).not.toHaveBeenCalled();
});


test('Waits for workers to finish before exiting on a kill signal', function () {
  var waitForWorkers;
  var intervalSpy = jest.spyOn(global, 'setInterval').mockImplementation(function (fn) {
    waitForWorkers = fn;
  });
  var kill = jest.fn();

  try {
    mockUmmon.pause = false;
    mockUmmon.workers = {123: {worker: {kill: kill}}};

    onDeath('SIGTERM', new Error('Something blew up'));

    expect(mockUmmon.pause).toBe(true);
    expect(kill).toHaveBeenCalledWith('SIGTERM');

    // Still a worker running, don't exit
    exitSpy.mockClear();
    waitForWorkers();
    expect(exitSpy).not.toHaveBeenCalled();

    // Workers done, exit
    mockUmmon.workers = {};
    waitForWorkers();
    expect(exitSpy).toHaveBeenCalledWith(0);

    // A second signal while already shutting down is ignored
    kill.mockClear();
    intervalSpy.mockClear();
    onDeath('SIGINT');
    expect(intervalSpy).not.toHaveBeenCalled();
  } finally {
    intervalSpy.mockRestore();
  }
});

test('Exits with an error when the port is already in use', async function () {
  exitSpy.mockClear();

  // Run last: this replaces onDeath with the second server's handler
  // Load a second copy of server.js (and a fresh lib/ummon) on the same port
  jest.isolateModules(function () {
    jest.unmock('../lib/ummon');
    loadServer(configPath, path.join(tmpDir, 'second.pid'));
  });

  for (var i = 0; i < 50 && !exitSpy.mock.calls.length; i++) {
    await helpers.delay(20);
  }
  expect(exitSpy).toHaveBeenCalledWith(1);
});
