'use strict';

// tap ran each test file from inside test/, so the relative default paths in
// config.defaults.json (./logs/, ./config/tasks/) resolved under test/. Keep
// that behavior so tests never read or delete the real config/tasks/ files.
process.chdir(__dirname);
