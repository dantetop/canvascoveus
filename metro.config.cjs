const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const config = getDefaultConfig(projectRoot);

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === "web" && moduleName === "react-native-image-viewing") {
    return {
      type: "sourceFile",
      filePath: path.resolve(projectRoot, "shims/react-native-image-viewing.web.tsx"),
    };
  }

  if (platform === "web" && moduleName === "react-native-agora") {
    return {
      type: "sourceFile",
      filePath: path.resolve(projectRoot, "shims/react-native-agora.web.ts"),
    };
  }

  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;