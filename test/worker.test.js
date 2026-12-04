'use strict';

var { expect, jest, test } = require('@jest/globals');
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


test('stderr is logged as an error', async function(){
  var errorSpy = jest.fn();
  var childSpy = jest.spyOn(ummon.log, 'child').mockReturnValue({info: function(){}, debug: function(){}, error: errorSpy});

  var completed = new Promise(function (resolve) {
    ummon.once('worker.complete', resolve);
  });

  worker(run({command: 'echo oops 1>&2; exit 3'}), ummon);

  var completedRun = await completed;
  expect(completedRun.exitCode).toBe(3);
  expect(errorSpy).toHaveBeenCalledWith({workerIO: 'stderr'}, 'oops');
  childSpy.mockRestore();
});

test('A cwd that is not a directory is logged instead of throwing', function(){
  var task = run({command: 'echo hi', cwd: __filename});

  expect(function () {
    worker(task, ummon);
  }).not.toThrow();
});

test.failing('A cwd that does not exist is logged instead of throwing', function(){
  var task = run({command: 'echo hi', cwd: '/this/does/not/exist'});

  expect(function () {
    worker(task, ummon);
  }).not.toThrow();
});
