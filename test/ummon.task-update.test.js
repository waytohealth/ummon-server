'use strict';

var { expect, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({pause:true, autoSave:false});

var createTask = helpers.promisify(ummon, 'createTask');
var updateTask = helpers.promisify(ummon, 'updateTask');

var timer;

test('Create a task', async function () {
  var task = await createTask({
    collection: 'science',
    name: 'nye',
    command: 'echo "The science guy!"',
    trigger: '* * * * *'
  });

  expect(task.trigger.time).toBe('* * * * *');

  // Grab the timer for checking later
  timer = ummon.timers['science.nye'];
  expect(timer.cronTime.source).toBe('* * * * *');
});

test('Update a task', async function () {
  var task = await updateTask('science.nye', {
    trigger: '5 * * * *'
  });

  expect(task.trigger.time).toBe('5 * * * *');
  expect(ummon.timers['science.nye'].cronTime.source).toBe('5 * * * *');

  // Check to make sure the timer we set earlier is no longer running
  expect(timer.running).toBeFalsy();
});
