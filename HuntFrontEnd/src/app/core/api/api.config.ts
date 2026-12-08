/** Base path of the ASP.NET Core API. In development `ng serve` would proxy this to HuntBackEnd. */
export const API_BASE = '/api';

/**
 * While HuntBackEnd has no endpoints yet, every /api call is answered in the browser by
 * mockBackendInterceptor. Set to false once the real API is running.
 */
export const USE_MOCK_BACKEND = true;
