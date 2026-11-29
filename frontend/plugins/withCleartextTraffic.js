const { withAndroidManifest } = require('expo/config-plugins');

/**
 * Enable cleartext HTTP traffic on Android so local/LAN http:// API URLs work in preview/release APKs.
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (application) {
      application.$['android:usesCleartextTraffic'] = 'true';
    }
    return config;
  });
};
