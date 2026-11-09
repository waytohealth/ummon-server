'use strict';

var { expect, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({pause:true, autoSave:false});

var createTask = helpers.promisify(ummon, 'createTask');

test('Create a tasks with simplified trigger', async function() {
  var everyminute = await createTask({
    "name":"everyminute",
    "command": "echo Hello;",
    "trigger": "* 5 * * *"
  });

  expect(everyminute).toBeTruthy();
  expect(ummon.tasks['ummon.everyminute']).toBeTruthy();
  expect(ummon.tasks['ummon.everyminute'].trigger.time).toBeTruthy();
  expect(ummon.timers['ummon.everyminute']).toBeTruthy();

  var aftereveryminute = await createTask({
    "name":"aftereveryminute",
    "command": "echo Hello;",
    "trigger": "everyminute"
  });

  expect(aftereveryminute).toBeTruthy();
  expect(ummon.tasks['ummon.aftereveryminute']).toBeTruthy();
  expect(ummon.tasks['ummon.aftereveryminute'].trigger.after).toBeTruthy();
  expect(ummon.getTaskReferences('ummon.everyminute')[0]).toBe('ummon.aftereveryminute');
});
