'use strict';

var util = require('util');

/**
 * Promisify a node-style method on an object, keeping `this` bound
 */
exports.promisify = function (obj, method) {
  return util.promisify(obj[method].bind(obj));
};

/**
 * Resolve with the first argument of the next `event` the emitter fires
 */
exports.once = function (emitter, event) {
  return new Promise(function (resolve) {
    emitter.once(event, resolve);
  });
};

exports.delay = function (ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
};

/**
 * Call a restify-style api handler and resolve with what it passes to res.json
 *
 * @param  {Function} handler  e.g. api.getTask
 * @param  {Object}   req
 * @return {Promise}           Resolves {status, json}, rejects if next(err) is called
 */
exports.callApi = function (handler, req) {
  return new Promise(function (resolve, reject) {
    var res = {
      json: function (status, json) {
        resolve({status: status, json: json});
      }
    };

    handler(req || {}, res, function (err) {
      if (err) {
        reject(err);
      }
    });
  });
};
