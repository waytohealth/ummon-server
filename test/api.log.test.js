'use strict';

var { afterAll, expect, jest, test } = require('@jest/globals');
var fs = require('fs');
var os = require('os');
var path = require('path');
var stream = require('stream');
var rimraf = require('rimraf');
var helpers = require('./helpers');

var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ummon-log-test-'));

var ummon = require('../lib/ummon')({pause:true, autoSave:false, tasksPath:false});
var api = require('../api')(ummon);

var RUN_ID = '0b8c5f0e-1d2a-4c3b-9e8f-7a6b5c4d3e2f';
var lines = [
  {msg: 'server started', time: '2026-01-01T00:00:00.000Z'},
  {msg: 'queue.new', collection: 'science', taskid: 'science.nye', runid: RUN_ID, time: '2026-01-02T00:00:00.000Z'},
  {msg: 'done', collection: 'science', taskid: 'science.nye', runid: RUN_ID, run: {id: RUN_ID}, time: '2026-01-03T00:00:00.000Z'},
  {msg: 'other', collection: 'math', taskid: 'math.euler', time: '2026-01-04T00:00:00.000Z'}
];

ummon.config.log.path = path.join(tmpDir, 'server.log');
fs.writeFileSync(ummon.config.log.path, lines.map(JSON.stringify).join('\n'));

afterAll(function () {
  rimraf.sync(tmpDir);
});

/**
 * Run api.showLog and resolve with the msg of every log line it returned
 */
function showLog(query) {
  return new Promise(function (resolve) {
    var res = stream.PassThrough();
    var output = '';

    res.setEncoding('utf8');
    res.on('data', function (chunk) {
      output += chunk;
    });
    res.on('end', function () {
      resolve(output.split('\n').filter(Boolean).map(function (line) {
        return JSON.parse(line).msg;
      }));
    });

    api.showLog({params: {lines: 5}, query: query || {}}, res, function () {});
  });
}


test('Return the whole log', async function () {
  expect(await showLog({follow: 'true'})).toEqual(['server started', 'queue.new', 'done', 'other']);
});

test('Filter the log by run id', async function () {
  expect(await showLog({filter: RUN_ID})).toEqual(['queue.new', 'done']);
});

test('Filter the log by task id', async function () {
  expect(await showLog({filter: 'math.euler'})).toEqual(['other']);
});

test('Filter the log by collection', async function () {
  expect(await showLog({filter: 'science'})).toEqual(['queue.new', 'done']);
});

test('Filter the log by date', async function () {
  expect(await showLog({from: '2026-01-02', to: '2026-01-03T12:00:00.000Z'})).toEqual(['queue.new', 'done']);
});

test('Only return runs', async function () {
  expect(await showLog({runsOnly: 'true'})).toEqual(['done']);
});

test('A missing log file is logged instead of crashing', async function () {
  var consoleSpy = jest.spyOn(console, 'log').mockImplementation(function () {});
  ummon.config.log.path = path.join(tmpDir, 'missing.log');

  api.showLog({params: {}, query: {}}, stream.PassThrough(), function () {});

  for (var i = 0; i < 50 && !consoleSpy.mock.calls.length; i++) {
    await helpers.delay(10);
  }
  expect(consoleSpy.mock.calls[0][0]).toMatch(/ENOENT/);
  consoleSpy.mockRestore();
});
