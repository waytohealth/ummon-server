'use strict';

var { expect, test } = require('@jest/globals');
var moment = require("moment");
var helpers = require('./helpers');

var ummon;
var createTask;
var updateTask;
var deleteTask;

test('construct an instance of ummon', function(){
  ummon = require('..')({pause: true, autoSave: false});
  expect(ummon).toBeTruthy();

  createTask = helpers.promisify(ummon, 'createTask');
  updateTask = helpers.promisify(ummon, 'updateTask');
  deleteTask = helpers.promisify(ummon, 'deleteTask');
});

var testRun;

test('Create a task with a timed trigger and wait for it to add to the queue', async function() {
  var queued = new Promise(function (resolve) {
    ummon.once('queue.new', resolve);
  });

  var task = await createTask({
    "name":"hello",
    "command": "echo Hello;",
    "env": {
      "TERM":"dummy"
    },
    "trigger": {
      "time": moment().add(100, 'ms').toDate()
    }
  });

  expect(task).toBeTruthy();
  expect(ummon.tasks['ummon.hello']).toBeTruthy();
  expect(ummon.timers['ummon.hello']).toBeTruthy();

  testRun = await queued;
  expect(testRun.task.id).toBe('ummon.hello');
  expect(ummon.queue.length()).toBe(1);
});


test('Test creating dependent tasks', async function(){
  await createTask({"name": "goodbye", "command": "echo goodbye && exit 1", "trigger": { "after": 'hello' }});
  await createTask({"name":"one","command": "echo one" });
  await createTask({"name":"two","command": "echo two", "trigger": {"after": "ummon.one"}});
  await createTask({"name":"twotwo","command": "echo twotwo", "trigger": {"after": "ummon.one"}});
  await createTask({"name":"three","command": "echo three", "trigger": {"after": "ummon.two"}});
  await createTask({"name":"four","command": "echo four", "trigger": {"after": "ummon.three"}});
  await createTask({"name":"five","command": "echo five", "trigger": {"after": "ummon.four"}});
  await createTask({"name":"six","command": "echo six", "trigger": {"after": "ummon.five"}});

  expect(ummon.tasks['ummon.goodbye']).toBeTruthy();
  expect(ummon.getTaskReferences('ummon.hello')[0]).toBe('ummon.goodbye'); // ummon.hello is a dependent task for goodbye
  expect(ummon.getTaskReferences('ummon.one')[1]).toBe('ummon.twotwo'); // task one is referenced by two tasks
  expect(ummon.getTaskDependencies('ummon.five')[0]).toBe('ummon.four'); // task five is dependent on task four
});


test('Run the previously created tasks', async function() {
  ummon.removeAllListeners(['queue.new','worker.complete']); //Delete old listeners to keep things simple

  var queued = [];
  ummon.on('queue.new', function(run){
    queued.push(run);
  });

  // Emitted twice: once for hello, once for goodbye
  var completed = 0;
  var bothComplete = new Promise(function (resolve) {
    ummon.on('worker.complete', function(run){
      completed++;
      if (completed === 2) {
        resolve();
      }
    });
  });

  ummon.config.pause = false;
  ummon.createWorkerIfReady();

  var pid = Object.keys(ummon.workers)[0];
  expect(ummon.workers[pid].run.id).toBe(testRun.id);

  await bothComplete;
  await helpers.delay(100);

  expect(Object.keys(ummon.workers)).toHaveLength(0);
  // goodbye was added to the queue after hello completed, triggered by hello's last run
  expect(queued).toHaveLength(1);
  expect(queued[0].task.id).toBe('ummon.goodbye');
  expect(queued[0].triggeredBy.id).toBe(testRun.id);
});


test('Test updating a task with a task trigger', async function(){
  var task = await updateTask('ummon.twotwo', {"trigger": 'ummon.two'});

  expect(task.command).toBe("echo twotwo");
  expect(ummon.getTaskReferences('ummon.one')[0]).toBe('ummon.two'); // The good reference remains
  expect(ummon.getTaskReferences('ummon.one')[1]).toBeFalsy(); // The old reference was removed
  expect(ummon.getTaskDependencies('ummon.twotwo')[0]).toBe('ummon.two'); // There is a new dependency
});


test('Test updating a task with a time trigger', async function(){
  var task = await updateTask('ummon.twotwo', {"trigger": '* 10 * * *'});

  expect(task.command).toBe("echo twotwo");
  expect(ummon.timers['ummon.twotwo'].cronTime.source).toBe('* 10 * * *');
});


test('Delete a task and its dependencies', async function(){
  await deleteTask('ummon.five');

  expect(ummon.getTaskReferences('ummon.four')[0]).toBeFalsy(); // Task four has no more references
  expect(ummon.getTaskDependencies('ummon.five')[0]).toBeFalsy(); // The task has no dependent tasks
});
