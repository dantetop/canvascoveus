// Minimal shim so web bundling doesn't crash.
// Anything that uses Agora on web should not run; these are placeholders.

export const RtcSurfaceView = () => null;

export class RtcEngine {
  static create() {
    return {
      initialize: async () => {},
      enableVideo: async () => {},
      enableAudio: async () => {},
      joinChannel: async () => {},
      leaveChannel: async () => {},
      startPreview: async () => {},
      stopPreview: async () => {},
      release: async () => {},
      addListener: () => {},
      removeAllListeners: () => {},
    };
  }
}

export default {
  RtcSurfaceView,
  RtcEngine,
};