'use strict';

var { afterAll, expect, jest, test } = require('@jest/globals');
var fs = require('fs');
var os = require('os');
var path = require('path');
var rimraf = require('rimraf');
var helpers = require('./helpers');

var ummon = require('../lib/ummon')({pause:true, autoSave:false, tasksPath:false});
var db = require('../db')(ummon);

var loadCollectionFromFile = helpers.promisify(db, 'loadCollectionFromFile');
var loadTasks = helpers.promisify(db, 'loadTasks');
var saveTasks = helpers.promisify(db, 'saveTasks');
var getTask = helpers.promisify(ummon, 'getTask');

var tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ummon-db-test-'));

afterAll(function (done) {
  rimraf.sync(tmpDir);
  rimraf(__dirname+'/fixtures/saveTasks', done);
});

//                    Construct!
// - - - - - - - - - - - - - - - - - - - - - - - - -

test('Load collection information from a file', async function(){
  await loadCollectionFromFile(__dirname+'/fixtures/florida.tasks.json');

  expect(ummon.defaults['florida'].cwd).toBe('/var/www/website/');
  expect(ummon.tasks['florida.task1'].command).toBe('./update-apis');
  expect(ummon.tasks['florida.task1'].trigger.time).toBe('*/10 * * * *');
  expect(ummon.tasks['florida.task2'].command).toBe('./process-data');
  expect(ummon.tasks['florida.task2'].trigger.after).toBe('florida.task1');
  expect(ummon.tasks['florida.task3'].command).toBe('./process-data');
  expect(ummon.tasks['florida.task3'].trigger.after).toBe('florida.task2');
  expect(ummon.tasks['florida.task4'].command).toBe('./process-data');
  expect(ummon.tasks['florida.task4'].trigger.after).toBe('florida.task3');
  expect(ummon.tasks['florida.task4'].cwd).toBeFalsy(); // Task4 should not have a cwd listed
});

test('Attempt to load collection with configuration error', async function(){
  await expect(loadCollectionFromFile(__dirname+'/fixtures/error.tasks.json')).rejects.toBeTruthy();
});

test('Load tasks from tasks dir', async function(){
  ummon.config.tasksPath = __dirname+'/fixtures/tasks/';

  await loadTasks();

  expect(ummon.defaults.autosample.cwd).toBe('/var/www/website/');

  var task = await getTask('autosample.task2');
  expect(task).toBeTruthy();
  expect(task.cwd).toBe('/var/www/website/'); // The collection defaults were properly loaded
  expect(task.command).toBe('./process-data');

  expect(ummon.tasks['palace.pizza']).toBeTruthy(); // Second config file loaded

  var references = ummon.getTaskReferences('autosample.task1');
  expect(references).toContain('autosample.task2');
  expect(references).toContain('autosample.task3'); // Defined with collection.*
  expect(references).toContain('autosample.task4'); // Defined with *
  expect(references).not.toContain('autosample.task5'); // Non-existent trigger isn't erroneously linked
});


test('Save all tasks to files', async function(){
  // Change tasks dir so it doesn't overwrite stuff
  ummon.config.tasksPath = __dirname+'/fixtures/saveTasks';

  await saveTasks();

  expect(fs.existsSync(__dirname+'/fixtures/saveTasks/autosample.tasks.json')).toBe(true);
  expect(fs.existsSync(__dirname+'/fixtures/saveTasks/florida.tasks.json')).toBe(true);
  expect(fs.existsSync(__dirname+'/fixtures/saveTasks/palace.tasks.json')).toBe(true);

  var florida = require(__dirname+'/fixtures/saveTasks/florida.tasks.json');

  expect(florida.collection).toBe('florida');
  expect(florida.tasks.task1).toBeTruthy();
  expect(florida.tasks.task3.trigger.after).toBe('florida.task2');
});


test('A tasks file that is not valid JSON is an error', async function(){
  var file = path.join(tmpDir, 'invalid.tasks.json');
  fs.writeFileSync(file, '{ not json');

  await expect(loadCollectionFromFile(file)).rejects.toBeInstanceOf(SyntaxError);
});


test('A tasks file without a collection or tasks is malformed', async function(){
  var file = path.join(tmpDir, 'malformed.tasks.json');
  fs.writeFileSync(file, JSON.stringify({tasks: {}}));

  await expect(loadCollectionFromFile(file)).rejects.toThrow('Malformed tasks config file');
});


test('Saving a collection that does not exist is an error', async function(){
  await expect(helpers.promisify(db, 'saveCollection')('nope')).rejects.toThrow('There is no tasks or collections that match the provided filter');
});


test('Errors finding task files are passed along', async function(){
  var boom = new Error('boom');
  var isolatedDb;

  jest.isolateModules(function () {
    jest.doMock('glob', function () {
      return function (pattern, callback) {
        callback(boom);
      };
    });
    isolatedDb = require('../db')(ummon);
  });

  await expect(helpers.promisify(isolatedDb, 'loadTasks')()).rejects.toBe(boom);
});
