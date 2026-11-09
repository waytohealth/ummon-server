'use strict';

var { expect, test } = require('@jest/globals');
var ummon = require('..')({pause:true, autoSave:false});

// Stub in some tasks
ummon.tasks = {
  'ummon.one': {"collection":"ummon"},
  'ummon.two': {"collection":"ummon"},
  'ummon.three': {"collection":"ummon"},
  'canada.four': {"collection":"canada"}
};

test('Return the proper task id', function(){
  expect(ummon.getTaskId('ummon.one')).toBe('ummon.one');
  expect(ummon.getTaskId('one')).toBe('ummon.one');
});

test('Return an array of task ids', function() {
  expect(ummon.getTaskIds()).toEqual(['ummon.one','ummon.two','ummon.three','canada.four']);
  expect(ummon.getTaskIds('*')).toEqual(['ummon.one','ummon.two','ummon.three','canada.four']);
  expect(ummon.getTaskIds('ummon')).toEqual(['ummon.one','ummon.two','ummon.three']);
  expect(ummon.getTaskIds('ummon.*')).toEqual(['ummon.one','ummon.two','ummon.three']);
  expect(ummon.getTaskIds('ummon.one')).toEqual(['ummon.one']);
});

test('Return an array of collection names', function(){
  expect(ummon.getCollections()).toEqual(['ummon','canada']);
});
