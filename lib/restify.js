'use strict';

/**
 * Load restify so it works on Node 14 through Node 24.
 *
 * restify 11 requires spdy, which requires http-deceiver, which calls
 * process.binding('http_parser') when it loads. Node 22+ removed that
 * binding, so requiring restify throws "No such module: http_parser".
 * Ummon doesn't use HTTP/2 (the only thing that needs the real parser), so
 * hand http-deceiver Node's public parser instead.
 *
 * Remove this once Node 14 support is dropped: restify 12 doesn't use spdy,
 * but it requires Node 22+.
 */
var originalBinding = process.binding;

process.binding = function (name) {
  if (name === 'http_parser') {
    try {
      return originalBinding.apply(process, arguments);
    } catch (e) {
      return {
        HTTPParser: require('_http_common').HTTPParser,
        methods: require('http').METHODS
      };
    }
  }
  return originalBinding.apply(process, arguments);
};

module.exports = require('restify');
