import { createAgoraRtcEngine } from 'react-native-agora'

export const createEngine = () => {
  const engine = createAgoraRtcEngine()
  engine.initialize({ appId: process.env.AGORA_APP_ID! })
  return engine
}
