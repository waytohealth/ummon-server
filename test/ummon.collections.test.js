'use strict';

var { expect, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({pause:true, autoSave:false});

var createCollectionAndTasks = helpers.promisify(ummon, 'createCollectionAndTasks');
var getTasks = helpers.promisify(ummon, 'getTasks');

// Stub in some tasks
var collection = {
  "collection": "barankay",
  "defaults": {
    "cwd": "/Users/matt/tmp/"
  },
  "config": {
    "enabled": true
  },
  "tasks": {
    "send-text-messages": {
      "command": "sh test.sh",
      "cwd": "/Users/matt/tmp",
      "trigger": {
        "time": "* * * * *"
      }
    }
  }
};

test('Create a collection from an object', async function(){
  await createCollectionAndTasks(collection);

  expect(ummon.defaults.barankay.cwd).toBe('/Users/matt/tmp/');
  expect(ummon.tasks['barankay.send-text-messages'].command).toBe('sh test.sh');
  expect(ummon.timers['barankay.send-text-messages']).toBeTruthy();
  expect(ummon.config.collections.barankay.enabled).toBe(true);

  var tasks = await getTasks(collection.collection);
  expect(tasks[0].collection).toBe('barankay');
  expect(tasks[0].defaults.cwd).toBe('/Users/matt/tmp/');
  expect(tasks[0].config.enabled).toBe(true);
});

test('Try to load an empty collection', async function(){
  var emptyCollection = {
    "collection": "empty",
    "config": {
      "enabled": false
    },
    "tasks": {}
  };

  await expect(createCollectionAndTasks(emptyCollection)).rejects.toBeInstanceOf(Error);
});



var disabledCollection = {
  "collection": "disabledCollection",
  "defaults": {
    "cwd": "/Users/matt/tmp/"
  },
  "config": {
    "enabled": false
  },
  "tasks": {
    "send-text-messages": {
      "command": "sh test.sh",
      "cwd": "/Users/matt/tmp",
      "trigger": {
        "time": "* * * * *"
      }
    }
  }
};

test('Create a collection that is disabled', async function(){
  await createCollectionAndTasks(disabledCollection);

  expect(ummon.defaults.disabledCollection.cwd).toBe('/Users/matt/tmp/');
  expect(ummon.tasks['disabledCollection.send-text-messages'].command).toBe('sh test.sh');
  expect(ummon.timers['disabledCollection.send-text-messages']).toBeFalsy(); // Timers were not setup
  expect(ummon.config.collections.disabledCollection.enabled).toBe(false);

  var tasks = await getTasks(disabledCollection.collection);
  expect(tasks[0].collection).toBe('disabledCollection');
  expect(tasks[0].defaults.cwd).toBe('/Users/matt/tmp/');
  expect(tasks[0].config.enabled).toBe(false);
});
