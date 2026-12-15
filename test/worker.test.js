'use strict';

var { expect, test } = require('@jest/globals');
var ummon = require('..')({pause:true, autoSave:false, tasksPath:null});
var worker = require('../lib/worker.js');
var run = require('../lib/run.js');


//                Add a task to the list!
// - - - - - - - - - - - - - - - - - - - - - - - - -
//
var sampleTask = run({
  "command": "echo $TERM Finished",
  "env": {"TERM":"dumb"}
});

test('Test successfully running code with a worker', async function(){
  var completed = new Promise(function (resolve) {
    ummon.once('worker.complete', resolve);
  });

  var sleep = worker(sampleTask, ummon);

  expect(typeof sleep.pid).toBe('number');

  var completedRun = await completed;
  expect(completedRun.exitCode).toBe(0);
});
