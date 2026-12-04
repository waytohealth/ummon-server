'use strict';

var { afterAll } = require('@jest/globals');

// ummon never stops its timers: every instance starts a worker poll
// setInterval (lib/ummon.js), and every time-triggered task schedules a cron
// setTimeout. Record each timer a test file starts and clear them all when the
// file finishes, so jest workers can exit cleanly
var timers = [];

function track(name, clear) {
  var real = global[name];
  global[name] = function () {
    var timer = real.apply(this, arguments);
    timers.push({timer: timer, clear: clear});
    return timer;
  };
}

track('setInterval', clearInterval);
track('setTimeout', clearTimeout);

afterAll(function () {
  timers.forEach(function (t) {
    t.clear(t.timer);
  });
});
