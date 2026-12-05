import { defineConfig } from 'wxt'

export default defineConfig({
  manifest: {
    name: 'WebGuard MVP',
    description: 'Protección heurística contra phishing (MVP académico)',
    version: '0.2.0',
    minimum_chrome_version: '120',
    permissions: [
      'webNavigation',
      'storage',
      'tabs',
      'declarativeNetRequest',
      'alarms',
    ],
    host_permissions: ['<all_urls>'],
    web_accessible_resources: [
      {
        resources: [
          'blocked.html',
          'warning.html',
          'webguard.css',
          'spike.css',
          'blocked.js',
          'warning.js',
          'fonts/*',
        ],
        matches: ['<all_urls>'],
      },
    ],
  },
})
