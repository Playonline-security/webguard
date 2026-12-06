export const DEFAULT_SERVICE_URLS = import.meta.env.PROD
  ? {
      apiBaseUrl: 'https://webguard-api-hw8o.onrender.com',
      dashboardUrl: 'https://playonline-security.github.io/webguard/',
    }
  : {
      apiBaseUrl: 'http://localhost:8000',
      dashboardUrl: 'http://localhost:5173',
    }
