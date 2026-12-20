/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface CapacitorProjectConfig {
  appId: string;
  appName: string;
  webDir: string;
  bundledWebRuntime: boolean;
  server: {
    androidScheme: 'https';
    iosScheme: 'https';
    cleartext: boolean;
  };
  plugins: {
    SplashScreen: {
      launchAutoHide: boolean;
      backgroundColor: string;
      showSpinner: boolean;
    };
    StatusBar: {
      style: 'DARK';
      backgroundColor: string;
    };
    PushNotifications: {
      presentationOptions: string[];
    };
  };
}

const config: CapacitorProjectConfig = {
  appId: 'app.multiscroll.mobile',
  appName: 'MultiScroll',
  webDir: 'dist',
  bundledWebRuntime: false,
  server: {
    androidScheme: 'https',
    iosScheme: 'https',
    cleartext: false,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: '#050506',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#050506',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
