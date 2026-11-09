'use strict';

var { expect, test } = require('@jest/globals');
var helpers = require('./helpers');

var ummon = require('..')({pause:true, autoSave:false});

var createTask = helpers.promisify(ummon, 'createTask');
var getTask = helpers.promisify(ummon, 'getTask');

test('Create collections default values and retrieve a task that inherits them', async function(){
  ummon.defaults.science = { 'cwd': '/user/bill' };

  var nye = await createTask({"collection":"science", "name":"nye","command": "echo \"The science guy!\"" });
  var tyson = await createTask({"collection":"science", "cwd":"/user/neil","name":"tyson","command": "echo \"The space guy!\"" });

  expect(nye.cwd).toBeFalsy(); // It's in the collection defaults
  expect(tyson.cwd).toBe('/user/neil'); // Overrides the collection defaults
});


test('Test getting a task that inherits global task settings', async function(){
  ummon.config.globalTaskDefaults = { env: {"NODE_ENV":"TEST" }};

  var task = await getTask('science.nye');

  expect(task).toBeTruthy();
  expect(task.cwd).toBe('/user/bill');
  // The stored task is truly inheriting from globals
  expect(ummon.tasks['science.nye'].env).toBeFalsy();
  expect(ummon.tasks['science.nye'].cwd).toBeFalsy();
  expect(task.env.NODE_ENV).toBe('TEST');
});
