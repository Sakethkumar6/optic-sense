import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sakethkumar.opticsense',
  appName: 'OpticSense',
  webDir: 'dist',
  backgroundColor: '#101114',
  ios: {
    contentInset: 'never',
    scrollEnabled: true,
    backgroundColor: '#101114',
    preferredContentMode: 'mobile',
  },
};

export default config;
