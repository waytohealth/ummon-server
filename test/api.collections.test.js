'use strict';

var { expect, test } = require('@jest/globals');
var callApi = require('./helpers').callApi;

var ummon = require('../lib/ummon')({pause:true, autoSave:false});
var api = require('../api')(ummon);


var collection = {
  "collection": "barankay",
  "defaults": {
    "cwd": "/Users/matt/tmp/"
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


test('Create new collection', async function(){
  var res = await callApi(api.setTasks, { params: { collection: collection.collection}, body: collection });

  expect(res.status).toBe(200);
  expect(res.json.collections).toHaveLength(1);
  expect(res.json.collections[0].collection).toBe("barankay");
  expect(res.json.collections[0].tasks).toBeTruthy();
});


test('Set a collections default settings', async function(){
  var res = await callApi(api.setCollectionDefaults, { params: { "collection":"ummon" }, body: {"cwd":"/home/matt"} });

  expect(res.status).toBe(200);
  expect(res.json.collection).toBe('ummon');
  expect(res.json.defaults.cwd).toBe('/home/matt');
});


test('Show a collections default settings', async function(){
  var res = await callApi(api.getCollectionDefaults, { params: { "collection":"ummon" } });

  expect(res.status).toBe(200);
  expect(res.json.collection).toBe('ummon');
  expect(res.json.defaults.cwd).toBe('/home/matt');
});


test('Disable a collection', async function(){
  var res = await callApi(api.disableCollection, { params: { "collection":"barankay" } });

  expect(res.status).toBe(200);
  expect(res.json.tasksDisabled).toEqual(['barankay.send-text-messages']);
});


test('Enable a collection', async function(){
  var res = await callApi(api.enableCollection, { params: { "collection":"barankay" } });

  expect(res.status).toBe(200);
  expect(res.json.tasksEnabled).toEqual(['barankay.send-text-messages']);
});
