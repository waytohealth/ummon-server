'use strict';

var { expect, jest, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({pause:true, autoSave:false});

var createTask = helpers.promisify(ummon, 'createTask');
var updateTask = helpers.promisify(ummon, 'updateTask');
var getTask = helpers.promisify(ummon, 'getTask');
var getTasks = helpers.promisify(ummon, 'getTasks');
var updateCollectionAndTasks = helpers.promisify(ummon, 'updateCollectionAndTasks');


test('Tasks need a command and a unique name', async function () {
  await expect(createTask({name: 'nocommand'})).rejects.toThrow('No command provided! Please provide one');
  await expect(createTask({command: 'echo noname'})).rejects.toThrow('No task name provided for task: echo noname');

  await createTask({name: 'one', command: 'echo one'});
  await expect(createTask({name: 'one', command: 'echo one'})).rejects.toThrow('A task with name "ummon.one" already exists');
});


test('getTaskId ignores anything but strings', function () {
  expect(ummon.getTaskId(undefined)).toBe(false);
  expect(ummon.getTaskId(5)).toBe(false);
});


test('getTaskIds(false) matches nothing', function () {
  expect(ummon.getTaskIds(false)).toEqual([]);
});


test('An invalid cron time does not create a timer', async function () {
  var errorSpy = jest.spyOn(ummon.log, 'error');

  await createTask({name: 'badcron', command: 'echo bad', trigger: {time: 'not a cron time'}});

  expect(ummon.timers['ummon.badcron']).toBeUndefined();
  expect(errorSpy).toHaveBeenCalledWith('Trigger time (%s) provided for %s is not a valid cron time', 'not a cron time', 'ummon.badcron');
  errorSpy.mockRestore();
});


test('Get the failure dependencies of a task', async function () {
  await createTask({name: 'cleanup', command: 'echo cleanup', trigger: {afterFailed: 'one'}});

  expect(ummon.getTaskDependencies('ummon.cleanup', 'error')).toEqual(['ummon.one']);
  expect(ummon.getTaskDependencies('ummon.cleanup')).toEqual([]);
});


test('Getting a task that does not exist', async function () {
  expect(ummon.getTaskSync('ummon.nope')).toBe(false);
  await expect(getTask('ummon.nope')).rejects.toBe('Task does not exists');
});


test('Updating a task that does not exist', async function () {
  await expect(updateTask('ummon.nope', {command: 'echo'})).rejects.toThrow('Update what task? There is no existing task with that name');
});


test('Filter tasks by task id, collection wildcard or task name', async function () {
  await createTask({collection: 'science', name: 'nye', command: 'echo nye'});

  var byId = await getTasks('science.nye');
  expect(byId).toHaveLength(1);
  expect(Object.keys(byId[0].tasks)).toEqual(['nye']);

  var byWildcard = await getTasks('science.*');
  expect(byWildcard[0].collection).toBe('science');

  // A bare task name is looked up in the default collection
  var byName = await getTasks('one');
  expect(byName[0].collection).toBe('ummon');
  expect(Object.keys(byName[0].tasks)).toEqual(['one']);

  await expect(getTasks('nope')).rejects.toThrow('There is no tasks or collections that match the provided filter');
});


test('Inherit env from collection and global defaults', async function () {
  ummon.defaults.science = {env: {FROM_COLLECTION: '1'}};
  ummon.config.globalTaskDefaults = {env: {FROM_GLOBAL: '1'}};

  await createTask({collection: 'science', name: 'withenv', command: 'echo env', env: {OWN: '1'}});

  expect(ummon.getTaskSync('science.withenv').env).toEqual({OWN: '1', FROM_COLLECTION: '1', FROM_GLOBAL: '1'});

  ummon.defaults.science = {};
  ummon.config.globalTaskDefaults = {};
  expect(ummon.getTaskSync('science.withenv').env).toEqual({OWN: '1'});
});


test('Update a collection: create, update and delete tasks', async function () {
  // No config means enabled by default
  await updateCollectionAndTasks({collection: 'math', tasks: {euler: {command: 'echo euler'}, gauss: {command: 'echo gauss'}}});

  expect(ummon.config.collections.math).toEqual({enabled: true});
  expect(ummon.getTaskIds('math')).toEqual(['math.euler', 'math.gauss']);

  await updateCollectionAndTasks({collection: 'math', tasks: {euler: {command: 'echo euler v2'}, noether: {command: 'echo noether'}}});

  expect(ummon.tasks['math.euler'].command).toBe('echo euler v2');
  expect(ummon.tasks['math.noether']).toBeTruthy();
  expect(ummon.tasks['math.gauss']).toBeUndefined();

  await updateCollectionAndTasks({collection: 'math', config: {enabled: false}, tasks: {euler: {command: 'echo euler v3'}}});

  expect(ummon.config.collections.math).toEqual({enabled: false});
  expect(ummon.getTaskIds('math')).toEqual(['math.euler']);
});


test('Updating a collection reports errors once', function () {
  var callback = jest.fn();

  ummon.updateCollectionAndTasks({collection: 'math', tasks: {euler: {command: 'echo euler'}, broken: {}}}, callback);

  expect(callback).toHaveBeenCalledTimes(1);
  expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
});


test('Only the last 10 exit codes are kept', function () {
  var task = ummon.tasks['ummon.one'];
  task.recentExitCodes = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];

  ummon.emit('worker.complete', {pid: 1, exitCode: 1, task: {id: 'ummon.one'}});

  expect(task.recentExitCodes).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  expect(task.totalFailedRuns).toBe(1);
});


test('List the runs in the workers and the queue', function () {
  ummon.queue.clear();
  var running = {task: {id: 'ummon.one'}};
  ummon.workers = {
    1: {run: running},
    2: {run: running}
  };
  ummon.queue.push({id: 'ummon.cleanup', command: 'echo cleanup'});

  var runs = ummon.getRuns();
  expect(runs).toHaveLength(3);
  expect(runs[2].task.id).toBe('ummon.cleanup');

  // A task with two workers is only listed once
  expect(ummon.getRunningTaskIds()).toEqual(['ummon.one']);

  ummon.workers = {};
  ummon.queue.clear();
});
