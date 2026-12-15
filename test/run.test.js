'use strict';

var { expect, test } = require('@jest/globals');
var run = require('../lib/run.js');

var testRun;
//                    Construct!
// - - - - - - - - - - - - - - - - - - - - - - - - -
test('Test successfully creating a run', function(){
  testRun = run({
    "id":"default.sleep5",
    "command": "sleep 5 && echo 'Run Finished'"
  });

  expect(testRun).toBeTruthy();
  expect(testRun.id).toBeTruthy();
  expect(typeof testRun.created).toBe('number');
  expect(testRun.completed).toBeNull();
});

test('Test successfully starting a run', function(){
  expect(testRun.started).toBeNull();
  expect(typeof testRun.duration()).toBe('number');
  testRun.start();
  expect(typeof testRun.started).toBe('number');
});

test('Test successfully completing a run', function(){
  expect(testRun.completed).toBeNull();
  testRun.complete(0);
  expect(typeof testRun.duration()).toBe('number');
  expect(typeof testRun.completed).toBe('number');
  expect(testRun.exitCode).toBe(0);
});
