const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// @azure/msal-browser imports '@azure/msal-common/browser'. The package's legacy
// browser/package.json points at a file that does not exist, and Metro falls back to it, so map
// the specifier to the real browser build listed in the package "exports" map.
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@azure/msal-common/browser') {
    return {
      type: 'sourceFile',
      filePath: path.join(__dirname, 'node_modules/@azure/msal-common/dist-browser/index-browser.mjs'),
    };
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

module.exports = config;
