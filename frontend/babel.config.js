const path = require('path');

module.exports = function (api) {
  api.cache(true);
  const presetPath = require.resolve('babel-preset-expo', {
    paths: [__dirname, path.join(__dirname, 'node_modules', 'expo', 'node_modules')],
  });
  return {
    presets: [presetPath],
  };
};
