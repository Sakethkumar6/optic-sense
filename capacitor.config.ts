import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.sakethkumar.opticsense',
  appName: 'OpticSense',
  webDir: 'dist',
  backgroundColor: '#FAF9F5',
  ios: {
    contentInset: 'never',
    scrollEnabled: false,
    backgroundColor: '#FAF9F5',
    preferredContentMode: 'mobile',
  },
};

export default config;
