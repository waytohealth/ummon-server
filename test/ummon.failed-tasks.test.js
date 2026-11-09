'use strict';

var { expect, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({autoSave:false});

var createTask = helpers.promisify(ummon, 'createTask');

test('Trigger proper tasks on failure', async function(){
  var queued = [];
  var completed = [];

  // goodbye fails, which queues runMeOnErrors. Wait for both to finish
  var bothComplete = new Promise(function (resolve) {
    ummon.on('worker.complete', function(run){
      completed.push(run);
      if (completed.length === 2) {
        resolve();
      }
    });
  });

  ummon.on('queue.new', function(run){
    queued.push(run);
  });

  await createTask({"name": "goodbye", "command": "echo goodbye && exit 1"});
  await createTask({ "name": "runMeOnErrors", "command": "echo <%= run.triggeredBy.id %> failed","trigger": { "afterFailed": '*' }});
  await createTask({ "name": "adios", "command": "echo adios && exit 1"});

  expect(ummon.tasks['ummon.goodbye']).toBeTruthy();
  expect(ummon.tasks['ummon.runMeOnErrors']).toBeTruthy();
  // runMeOnErrors will be triggered by a failing goodbye
  expect(ummon.getTaskReferences('ummon.goodbye', 'error')[0]).toBe('ummon.runMeOnErrors');
  // ...and by a failing adios, even though it was created after runMeOnErrors
  expect(ummon.getTaskReferences('ummon.adios', 'error')[0]).toBe('ummon.runMeOnErrors');
  expect(ummon.getTaskReferences('ummon.runMeOnErrors', 'error')).toEqual([]);

  ummon.runTask('goodbye', function(q){});

  await bothComplete;

  expect(queued.map(function (run) { return run.task.name; })).toEqual(['goodbye', 'runMeOnErrors']);
  // The tasks command is dynamically updated
  expect(queued[1].task.command).toBe('echo '+queued[0].id+' failed');
  expect(completed.map(function (run) { return run.task.name; }).sort()).toEqual(['goodbye', 'runMeOnErrors']);
});
