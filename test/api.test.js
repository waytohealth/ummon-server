'use strict';

var { expect, test } = require('@jest/globals');
var stream = require('stream');
var callApi = require('./helpers').callApi;

var ummon = require('../lib/ummon')({pause:true, autoSave:false});
var api = require('../api')(ummon);

//                    Construct!
// - - - - - - - - - - - - - - - - - - - - - - - - -
test('Test successfully create the api object', function(){
  expect(api).toBeTruthy();
  expect(api.ps).toBeTruthy();
  expect(api.createTask).toBeTruthy();
});

test('Show processes', async function(){
  var res = await callApi(api.ps);

  expect(typeof res.json.count).toBe('number');
  expect(typeof res.json.runs).toBe('object');
});

test('Get server info', async function(){
  var res = await callApi(api.getInfo);

  expect(res.json.ok).toBeTruthy(); // For connection checking
  expect(res.json.version).toBe(require('../package.json').version);
  expect(res.json.name).toBe(ummon.config.name);
  expect(res.json.port).toBe(ummon.config.port);
});

test('get server status', async function(){
  ummon.workers = {123:{run:{task: {id: 123}}}};
  ummon.queue.items = [{task: {id: 321}}];

  var res = await callApi(api.getStatus);

  expect(res.json.workers).toEqual([123]);
  expect(res.json.queue).toEqual([321]);
  expect(typeof res.json.activeTimers).toBe('object');
  expect(typeof res.json.isPaused).toBe('boolean');
  expect(typeof res.json.maxWorkers).toBe('number');
  expect(typeof res.json.collections.length).toBe('number'); // collections should be an array
  expect(typeof res.json.totalTasks).toBe('number');
});

test('Get the ummon queue', async function(){
  ummon.queue.items = [{task: {id: 321}}];

  var res = await callApi(api.getQueue);

  expect(res.json.queue).toEqual([321]);
});

test('get server config', async function(){
  var res = await callApi(api.getConfig);

  expect(typeof res.json.name).toBe('string');
  expect(typeof res.json.createWorkerPollInterval).toBe('number');
  expect(typeof res.json.log.path).toBe('string');
});


test('set server config', async function(){
  var res = await callApi(api.setConfig, {query: {name:"science", workerToCpuRatio: "1.50", pause:"true"}});

  expect(res.json.name).toBe('science');
  expect(res.json.workerToCpuRatio).toBe(1.50);
  expect(res.json.pause).toBe(true);
});


test('Create a task', async function(){
  var res = await callApi(api.createTask, { body: {"name":"test", "command":"echo hello", "trigger": {"time":"* * * * *"}}});

  expect(res.status).toBe(200);
  expect(res.json.message).toBe('Task ummon.test successfully created');
});


test('Show a single task', async function(){
  var res = await callApi(api.getTask, { params: { "taskid":"ummon.test" } });

  expect(res.status).toBe(200);
  expect(res.json.task.name).toBe('test');
  expect(res.json.task.command).toBe('echo hello');
});


test('Show multiple tasks', async function(){
  var res = await callApi(api.getTasks, { params: {} });

  expect(res.status).toBe(200);
  expect(res.json.collections).toHaveLength(1);
  expect(res.json.collections[0]).toBeTruthy(); // There is an ummon collection
  expect(res.json.collections[0].tasks).toBeTruthy();
});


test('Update a task', async function(){
  var res = await callApi(api.updateTask, { params: { "taskid":"ummon.test"}, body: {"name":"test", "collection":"ummon", "command":"echo goodbye", "trigger": {"time":"* * * * *"}} });

  expect(res.status).toBe(200);
  expect(res.json.task.name).toBe('test');
  expect(res.json.task.command).toBe('echo goodbye');
});


test('Disable a task', async function(){
  var res = await callApi(api.disableTask, { params: { "taskid":"ummon.test"} });

  expect(res.status).toBe(200);
  expect(res.json.message).toBe("Task ummon.test disabled");
  expect(ummon.tasks["ummon.test"].enabled).toBe(false);
  expect(ummon.timers["ummon.test"]).toBeFalsy(); // The timer should be deleted
});


test('Enable a task', async function(){
  var res = await callApi(api.enableTask, { params: { "taskid":"ummon.test"} });

  expect(res.status).toBe(200);
  expect(res.json.message).toBe("Task ummon.test enabled");
  expect(ummon.tasks["ummon.test"].enabled).toBe(true);
  expect(ummon.timers["ummon.test"]).toBeTruthy(); // The timer should be created
});


test('Run a task manually', async function(){
  var res = await callApi(api.run, {body: {task: "ummon.test"}});

  expect(res.status).toBe(200);
  expect(res.json.message).toBe('Added "ummon.test" to the queue');
});

test('Run a non-existent task manually', async function(){
  var res = await callApi(api.run, {body: {task: "ummon.fake"}});

  expect(res.status).toBe(200);
  expect(res.json.message).toBe('Added "ummon.fake" to the queue');
});


test('Delete a collection task', async function(){
  var res = await callApi(api.deleteCollection, { params: { "collection":"ummon"} });

  expect(res.status).toBe(200);
  expect(ummon.defaults["ummon"]).toBeFalsy(); // There is no defaults
  expect(ummon.config.collections["ummon"]).toBeFalsy(); // There is no settings
  expect(ummon.timers["ummon.test"]).toBeFalsy(); // The timer should be deleted
  expect(ummon.tasks["ummon.test"]).toBeFalsy(); // The task should be deleted
});


test('Update a collection', async function() {
  // First create foo.delete-me
  await callApi(api.createTask, { body: {"name":"foo.delete-me", "command":"echo hello", "trigger": {"time":"* * * * *"}}});

  // Now create foo.change-me
  await callApi(api.createTask, { body: {"name":"foo.change-me", "command":"echo old-version"}});

  // Now replace the foo collection with [foo.create-me, a new version of foo.change-me]
  var res = await callApi(api.setCollection, {
    params: {collection: 'foo'},
    body: {
      "enabled":true,
      "tasks":{
        "create-me":{"enabled":true,"command":"echo created"},
        'change-me':{'enabled': true, 'command':'echo new-version'}
      }
    }
  });

  expect(res.status).toBe(200);
  expect(ummon.tasks["foo.create-me"]).toBeTruthy();
  expect(ummon.tasks["foo.change-me"]['command']).toBe('echo new-version');
  expect(ummon.tasks["foo.delete-me"]).toBeFalsy();
});


test('Run a one-off command', async function(){
  var res = await callApi(api.run, {body: {task: "echo hello"}});

  expect(res.status).toBe(200);
  expect(res.json.message).toBe('Added "echo hello" to the queue');
});


test('Return a log', async function(){
  var req = { params: { collection: 'default' }, query: { lines: 5} };
  var res = stream.PassThrough();

  var ended = new Promise(function (resolve) {
    res.on('end', resolve);
  });
  res.resume(); // Consume the data (there isn't any with empty logs ie: CI) so 'end' fires

  api.showLog(req, res, function(){});

  await ended;
});
