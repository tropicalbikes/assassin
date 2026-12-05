// Metro skal kende .tflite-filer, så modellerne kan pakkes med i appen.
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('tflite');

module.exports = config;
