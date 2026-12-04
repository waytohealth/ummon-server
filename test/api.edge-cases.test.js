'use strict';

var { afterAll, expect, jest, test } = require('@jest/globals');
var fs = require('fs');
var os = require('os');
var path = require('path');
var rimraf = require('rimraf');
var errors = require('restify-errors');
var callApi = require('./helpers').callApi;

var tasksPath = fs.mkdtempSync(path.join(os.tmpdir(), 'ummon-api-test-'));

var ummon = require('../lib/ummon')({pause:true, autoSave:false, tasksPath: tasksPath});
var api = require('../api')(ummon);

afterAll(function () {
  rimraf.sync(tasksPath);
});

/**
 * Call a middleware style handler and return what it passed to next()
 */
function callMiddleware(handler, req) {
  var next = jest.fn();
  handler(req, {}, next);
  expect(next).toHaveBeenCalledTimes(1);
  return next.mock.calls[0][0];
}


test('Setup some tasks', async function () {
  await callApi(api.setTasks, {
    params: {collection: 'science'},
    body: {
      collection: 'science',
      defaults: {cwd: '/tmp'},
      tasks: {
        nye: {command: 'echo nye', cwd: '/home/bill'},
        tyson: {command: 'echo tyson', trigger: '* * * * *'}
      }
    }
  });

  expect(Object.keys(ummon.tasks)).toEqual(['science.nye', 'science.tyson']);
});


test('doesCollectionExist only passes through for existing collections', function () {
  expect(callMiddleware(api.doesCollectionExist, {params: {collection: 'science'}})).toBeUndefined();
  expect(callMiddleware(api.doesCollectionExist, {params: {collection: 'nope'}})).toBeInstanceOf(errors.ResourceNotFoundError);
  expect(callMiddleware(api.doesCollectionExist, {params: {}})).toBeInstanceOf(errors.ResourceNotFoundError);
});


test('doesTaskExist only passes through for existing tasks', function () {
  expect(callMiddleware(api.doesTaskExist, {params: {taskid: 'science.nye'}})).toBeUndefined();
  expect(callMiddleware(api.doesTaskExist, {params: {taskid: 'science.nope'}})).toBeInstanceOf(errors.ResourceNotFoundError);
});


test('Status with no workers running', async function () {
  var res = await callApi(api.getStatus);

  expect(res.json.workers).toEqual([]);
  expect(res.json.totalTasks).toBe(2);
});


test('setConfig converts strings to booleans and numbers', async function () {
  var res = await callApi(api.setConfig, {query: {maxQueueSize: '10', pause: 'false', name: 'ummon.test'}});

  expect(res.json.maxQueueSize).toBe(10);
  expect(res.json.pause).toBe(false);
  expect(res.json.name).toBe('ummon.test');

  ummon.config.pause = true;
});


test('Clear a single task or the whole queue', async function () {
  ummon.queue.push({id: 'science.nye', command: 'echo nye'});
  ummon.queue.push({id: 'science.tyson', command: 'echo tyson'});

  var res = await callApi(api.clearQueue, {params: {task: 'science.nye'}});
  expect(res.status).toBe(200);
  expect(ummon.queue.getPresentTaskIds()).toEqual(['science.tyson']);

  await callApi(api.clearQueue, {params: {}});
  expect(ummon.queue.getPresentTaskIds()).toEqual([]);
});


test('Get tasks for a collection', async function () {
  var res = await callApi(api.getTasks, {params: {collection: 'science'}});

  expect(res.json.collections).toHaveLength(1);
  expect(Object.keys(res.json.collections[0].tasks)).toEqual(['nye', 'tyson']);
});


test('Getting tasks that do not exist is a 404', async function () {
  await expect(callApi(api.getTasks, {params: {taskid: 'nope.nope'}})).rejects.toBeInstanceOf(errors.ResourceNotFoundError);
});


test('Other errors getting tasks are passed along', async function () {
  var boom = new Error('boom');
  jest.spyOn(ummon, 'getTasks').mockImplementationOnce(function (filter, callback) {
    callback(boom);
  });

  await expect(callApi(api.getTasks, {params: {}})).rejects.toBe(boom);
});


test('Get a simplified collection config', async function () {
  var res = await callApi(api.getCollection, {params: {collection: 'science'}});

  expect(res.status).toBe(200);
  expect(res.json).toEqual({
    enabled: true,
    defaults: {cwd: '/tmp'},
    tasks: {
      nye: {enabled: true, command: 'echo nye', trigger: undefined, cwd: '/home/bill'},
      tyson: {enabled: true, command: 'echo tyson', trigger: {time: '* * * * *'}}
    }
  });
});


test('A collection without defaults is returned without them', async function () {
  await callApi(api.setTasks, {params: {collection: 'plain'}, body: {collection: 'plain', tasks: {one: {command: 'echo one'}}}});

  var res = await callApi(api.getCollection, {params: {collection: 'plain'}});

  expect(res.json.defaults).toBeUndefined();
  expect(Object.keys(res.json.tasks)).toEqual(['one']);
});


test('Errors getting a collection are passed along', async function () {
  await expect(callApi(api.getCollection, {params: {collection: 'nope'}})).rejects.toBeInstanceOf(Error);
});


test('setCollection creates, updates and deletes tasks to match the new config', async function () {
  var res = await callApi(api.setCollection, {
    params: {collection: 'science'},
    body: {
      enabled: true,
      tasks: {
        nye: {command: 'echo nye again'},
        sagan: {command: 'echo sagan'}
      }
    }
  });

  expect(res.status).toBe(200);
  expect(ummon.tasks['science.nye'].command).toBe('echo nye again');
  expect(ummon.tasks['science.sagan'].command).toBe('echo sagan');
  expect(ummon.tasks['science.tyson']).toBeUndefined();
  expect(ummon.config.collections.science).toEqual({enabled: true});
});


test('setCollection without tasks is invalid', async function () {
  await expect(callApi(api.setCollection, {params: {collection: 'science'}, body: {}})).rejects.toBeInstanceOf(errors.InvalidContentError);
});


test('setTasks without tasks is invalid', async function () {
  await expect(callApi(api.setTasks, {params: {}, body: {collection: 'empty', tasks: {}}})).rejects.toBeInstanceOf(errors.InvalidContentError);
});


test('Getting a task that does not exist passes the error along', async function () {
  await expect(callApi(api.getTask, {params: {taskid: 'science.nope'}})).rejects.toBe('Task does not exists');
});


test('Creating a duplicate task is a conflict', async function () {
  await expect(callApi(api.createTask, {body: {collection: 'science', name: 'nye', command: 'echo'}})).rejects.toBeInstanceOf(errors.ConflictError);
});


test('Delete a task', async function () {
  var res = await callApi(api.deleteTask, {params: {taskid: 'science.sagan'}});

  expect(res.status).toBe(200);
  expect(res.json.message).toBe('Task science.sagan successfully deleted');
  expect(ummon.tasks['science.sagan']).toBeUndefined();
});


test('Errors deleting a task are passed along', async function () {
  var boom = new Error('boom');
  jest.spyOn(ummon, 'deleteTask').mockImplementationOnce(function (taskid, callback) {
    callback(boom);
  });

  await expect(callApi(api.deleteTask, {params: {taskid: 'science.nye'}})).rejects.toBe(boom);
});


test('Enabling and disabling collections that already are is a 304', async function () {
  var res = await callApi(api.enableCollection, {params: {collection: 'science'}});
  expect(res.status).toBe(304);

  res = await callApi(api.disableCollection, {params: {collection: 'science'}});
  expect(res.status).toBe(200);

  res = await callApi(api.disableCollection, {params: {collection: 'science'}});
  expect(res.status).toBe(304);

  // Only tasks in the collection are touched
  res = await callApi(api.enableCollection, {params: {collection: 'science'}});
  expect(res.json.tasksEnabled).toEqual(['science.nye']);

  await callApi(api.disableCollection, {params: {collection: 'science'}});
});


test('A task in a disabled collection cannot be enabled', async function () {
  var res = await callApi(api.enableTask, {params: {taskid: 'science.nye'}});

  expect(res.status).toBe(424);
  expect(res.json.message).toBe('Cannot enabled task science.nye because it\'s collection is disabled. Please enable collection science');
});


test('Setting defaults reports whether the collection is new', async function () {
  var res = await callApi(api.setCollectionDefaults, {params: {collection: 'brandnew'}, body: {cwd: '/var'}});
  expect(res.json.message).toBe('Collection brandnew created and defaults set');

  res = await callApi(api.setCollectionDefaults, {params: {collection: 'brandnew'}, body: {cwd: '/usr'}});
  expect(res.json.message).toBe('Collection brandnew defaults successfully set');
  expect(res.json.defaults).toEqual({cwd: '/usr'});
});


test('Deleting a collection removes its saved tasks file', async function () {
  var file = tasksPath + '/plain.tasks.json';
  fs.writeFileSync(file, '{}');

  var res = await callApi(api.deleteCollection, {params: {collection: 'plain'}});

  expect(res.status).toBe(200);
  expect(fs.existsSync(file)).toBe(false);
  expect(ummon.tasks['plain.one']).toBeUndefined();
});
