import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.healthcheq.demo',
  appName: 'Health Cheq',
  webDir: 'dist',
  loggingBehavior: 'none', // debug builds would log every plugin call, exported names included
}

export default config
