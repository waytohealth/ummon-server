'use strict';

var { expect, jest, test } = require('@jest/globals');
var queue = require('../lib/queue.js');

var ummon = { emit: function(name) {}, log: { error: function(err){}} }; // emulate event emitter

var testQueue = queue({maxSize: 4}, ummon);


//                    Construct!
// - - - - - - - - - - - - - - - - - - - - - - - - -
test('construct an instance of a queue', function(){
  expect(testQueue).toBeTruthy();
  expect(testQueue.items).toHaveLength(0);
});


test('Test adding some items to the queue', function(){
  testQueue.push({id: 'one', command:'one'});
  testQueue.push({id: 'two', command:'two'});
  testQueue.push({id: 'three', command:'three'});
  testQueue.push({id: 'four', command:'four'});

  expect(testQueue.items).toHaveLength(4);
});


test('Test adding an item to a full queue', function(){
  var callback = jest.fn();

  testQueue.push({id: 'five', command:'five'}, callback);

  expect(callback).toHaveBeenCalledTimes(1);
  expect(callback.mock.calls[0][0]).toBeInstanceOf(Error);
});


test('Test retreiving the next item from the queue', function(){
  var item = testQueue.getNext();

  expect(testQueue.items).toHaveLength(3);
  expect(item.task.command).toBe('one');
});


test('Test retreiving the next item from the queue that is not currently running', function(){
  var item = testQueue.getNext(['two']);

  expect(testQueue.items).toHaveLength(2);
  expect(item.task.command).toBe('three');
});


test('Make sure an empty queue doesn\'t return undefined', function(){
  var item = testQueue.getNext(['two']);

  expect(testQueue.items).toHaveLength(1);
  expect(item.task.command).toBe('four');

  var item2 = testQueue.getNext(['two']);

  expect(testQueue.items).toHaveLength(1);
  expect(item2).toBe(false);
});


test('Remove every task from the queue', function(){
  expect(testQueue.items).toHaveLength(1);
  testQueue.clear();
  expect(testQueue.items).toHaveLength(0);
});


test('Remove a certain task id from the queue', function(){
  testQueue.push({id: 'task.one', command:'one'});
  testQueue.push({id: 'task.one', command:'one'});
  testQueue.push({id: 'task.three', command:'three'});
  testQueue.push({id: 'task.four', command:'four'});

  testQueue.clear('task.one');
  expect(testQueue.items).toHaveLength(2);
  expect(testQueue.items[0].task.id).toBe('task.three');
});



test('A queue can be created from just an ummon instance', function(){
  var q = queue({config: {}, emit: function(){}});

  expect(q.maxSize).toBe(500);
  expect(q.ummon.config).toEqual({});
});


test('A task already in the queue is not added again by its timer', function(){
  var q = queue({maxSize: 4}, ummon);

  q.push({id: 'task.timed', command: 'timed'}, 'timer');
  q.push({id: 'task.timed', command: 'timed'}, 'timer');
  expect(q.items).toHaveLength(1);

  // ...but it can be when triggered by another task
  q.push({id: 'task.timed', command: 'timed'}, {after: 'task.other'});
  expect(q.items).toHaveLength(2);
});
