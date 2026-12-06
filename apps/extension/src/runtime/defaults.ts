// El modo de compilación permite que la build distribuible apunte a los
// servicios desplegados sin cambiar el laboratorio local.
export const DEFAULT_SERVICE_URLS = import.meta.env.PROD
  ? {
      apiBaseUrl: 'https://webguard-api-hw8o.onrender.com',
      dashboardUrl: 'https://playonline-security.github.io/webguard/',
    }
  : {
      apiBaseUrl: 'http://localhost:8000',
      dashboardUrl: 'http://localhost:5173',
    }
