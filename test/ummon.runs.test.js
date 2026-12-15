'use strict';

var { expect, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({pause:true, autoSave:false});

var createTask = helpers.promisify(ummon, 'createTask');
var runTask = helpers.promisify(ummon, 'runTask');

var queued = [];

ummon.on('queue.new', function(run){
  queued.push(run);
});

test('Add an existing task to the queue', async function(){
  ummon.config.pause = true;

  await createTask({"collection":"science", "name":"nye","command": "echo \"The science guy!\"" });
  var run = await runTask('science.nye');

  expect(run.task.id).toBe('science.nye');
  expect(run.triggeredBy).toBe('manual');
  expect(queued).toHaveLength(1);
});


test('Run a command', async function(){
  // Run a one-off command
  var run = await runTask('echo hello');

  expect(run).toBeTruthy();
  expect(queued).toHaveLength(2);
});
