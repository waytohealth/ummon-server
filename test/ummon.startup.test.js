'use strict';

var { afterAll, beforeAll, beforeEach, expect, jest, test } = require('@jest/globals');
var fs = require('fs');
var os = require('os');
var path = require('path');
var rimraf = require('rimraf');
var helpers = require('./helpers');

var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ummon-startup-test-'));

// lib/ummon keeps module level state (including the require()d
// config.defaults.json), so every test gets a fresh module registry
beforeEach(function () {
  jest.resetModules();
});

function freshModule() {
  return require('../lib/ummon');
}

function freshUmmon(options) {
  return freshModule()(options);
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, JSON.stringify(data));
  return file;
}

var exitSpy;

beforeAll(function () {
  exitSpy = jest.spyOn(process, 'exit').mockImplementation(function () {});
});

afterAll(function () {
  rimraf.sync(tmpDir);
});


test('Config is layered: defaults, then the config file, then options', function () {
  var configPath = writeJson(path.join(tmpDir, 'layered.json'), {name: 'from.file', port: 1234});

  var config = freshModule().loadConfig({configPath: configPath, port: 4321});

  expect(config.name).toBe('from.file');
  expect(config.port).toBe(4321);
  expect(config.maxQueueSize).toBe(500); // From config.defaults.json
});


test('A config file that does not exist is warned about', function () {
  var warnSpy = jest.spyOn(console, 'warn').mockImplementation(function () {});

  var config = freshModule().loadConfig({configPath: path.join(tmpDir, 'missing.json')});

  expect(config.name).toBe('ummon.server');
  expect(warnSpy.mock.calls.some(function (args) {
    return args.indexOf(path.join(tmpDir, 'missing.json')) !== -1;
  })).toBe(true);
  warnSpy.mockRestore();
});


test('./config/config.json is loaded when no config path is given', function () {
  var cwd = process.cwd();
  writeJson(path.join(tmpDir, 'config/config.json'), {name: 'from.default.path'});

  try {
    process.chdir(tmpDir);
    expect(freshModule().loadConfig().name).toBe('from.default.path');
  } finally {
    process.chdir(cwd);
  }
});


test('Construct ummon with no options', async function () {
  var ummon = freshUmmon();
  var loaded = helpers.once(ummon, 'tasks.loaded');

  expect(ummon.config.tasksPath).toBe('./config/tasks/');

  // autoSave is off while tasks load, then back on
  await loaded;
  expect(ummon.config.autoSave).toBe(true);
});


test('Errors loading tasks at startup are logged, then autoSave is restored', async function () {
  var tasksPath = path.join(tmpDir, 'badtasks') + '/';
  writeJson(tasksPath + 'bad.tasks.json', {collection: 'bad', tasks: {nocommand: {}}});

  var ummon = freshUmmon({autoSave: true, pause: true, tasksPath: tasksPath});
  var errorSpy = jest.spyOn(ummon.log, 'error');
  var loaded = helpers.once(ummon, 'tasks.loaded');

  // Loading is async; autoSave is off until it finishes
  expect(ummon.config.autoSave).toBe(false);
  expect(await loaded).toEqual(expect.objectContaining({message: 'No command provided! Please provide one'}));

  expect(ummon.config.autoSave).toBe(true);
  expect(errorSpy).toHaveBeenCalledWith(expect.objectContaining({message: 'No command provided! Please provide one'}));

  // With autoSave back on, changes are written to disk
  var saved = helpers.once(ummon, 'tasks.saved');
  await helpers.promisify(ummon, 'createTask')({collection: 'saved', name: 'task', command: 'echo saved'});
  expect(await saved).toBeFalsy();
  expect(JSON.parse(fs.readFileSync(tasksPath + 'saved.tasks.json')).tasks.task.command).toBe('echo saved');
});


test('Exits if something throws while starting up', async function () {
  var errorSpy = jest.spyOn(console, 'error').mockImplementation(function () {});
  var tasksPath = path.join(tmpDir, 'crashtasks') + '/';
  // A null task config throws inside createCollectionAndTasks
  writeJson(tasksPath + 'crash.tasks.json', {collection: 'crash', tasks: {broken: null}});

  exitSpy.mockClear();
  freshUmmon({autoSave: false, pause: true, tasksPath: tasksPath});

  for (var i = 0; i < 50 && !exitSpy.mock.calls.length; i++) {
    await helpers.delay(10);
  }
  expect(exitSpy).toHaveBeenCalledWith(1);
  expect(errorSpy.mock.calls[0][0]).toBe('Ummon Errored while starting up');
  errorSpy.mockRestore();
});


// BUG: loadConfig does _.extend(defaults, ...) on the require()d
// config.defaults.json, so every call leaks into the next. Remove .failing
// once that's fixed
test.failing('loadConfig does not leak options into later calls', function () {
  var ummon = freshModule();

  ummon.loadConfig({name: 'leaky'});

  expect(ummon.loadConfig().name).toBe('ummon.server');
});


// BUG: lib/ummon.js does `db = db(self)`, replacing the module's db factory
// with the first instance's db. Remove .failing once that's fixed
test.failing('Create two ummon instances in the same process', function () {
  var ummon = freshModule();
  ummon({pause: true, autoSave: false, tasksPath: false});

  expect(function () {
    ummon({pause: true, autoSave: false, tasksPath: false});
  }).not.toThrow();
});
