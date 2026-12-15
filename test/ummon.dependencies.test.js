'use strict';

var { expect, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({pause:true, autoSave:false});

var createTask = helpers.promisify(ummon, 'createTask');

test('Test creating dependent tasks', async function(){
  await createTask({"name":"hello","command": "echo hello" });
  await createTask({"name": "goodbye", "command": "echo goodbye && exit 1", "trigger": { "after": 'hello' }});
  await createTask({"name":"one","command": "echo one" });
  await createTask({"name":"two","command": "echo two", "trigger": {"after": "ummon.one"}});
  await createTask({"name":"twotwo","command": "echo twotwo", "trigger": {"after": "ummon.one"}});
  await createTask({"name":"three","command": "echo three", "trigger": {"after": "ummon.two"}});
  await createTask({"name":"four","command": "echo four", "trigger": {"after": "ummon.three"}});
  await createTask({"name":"five","command": "echo five", "trigger": {"after": "ummon.four"}});
  await createTask({"name":"six","command": "echo six", "trigger": {"after": "ummon.five"}});

  expect(ummon.getTaskReferences('ummon.hello')[0]).toBe('ummon.goodbye'); // ummon.hello is a dependent task for goodbye
  expect(ummon.getTaskReferences('ummon.one')[1]).toBe('ummon.twotwo'); // task one is referenced by two tasks
  expect(ummon.getTaskDependencies('ummon.five')[0]).toBe('ummon.four'); // task five is dependent on task four
});

test('Create tasks with wildcard triggers', async function() {
  ummon.tasks = [];
  // Create a bunch of dummy tasks
  await createTask({"collection":"important","name":"one","command": "echo one" });
  await createTask({"collection":"important","name":"two","command": "echo two"});
  await createTask({"collection":"notimportant","name":"one","command": "echo two"});
  // Now the wildcard tasks
  await createTask({"collection":"cleanup","name":"important","command": "echo two", "trigger":"important.*" });
  await createTask({"collection":"cleanup","name":"all","command": "echo two", "trigger":"*" });

  expect(ummon.getTaskReferences('important.one')).toEqual(['cleanup.important','cleanup.all']);
  // cleanup.all depends on all tasks except itself
  expect(ummon.getTaskDependencies('cleanup.all')).toEqual(['important.one','important.two','notimportant.one', 'cleanup.important']);
  expect(ummon.getTaskReferences('cleanup.all')).toEqual([]);
});
