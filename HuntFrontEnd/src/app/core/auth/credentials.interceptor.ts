import { HttpInterceptorFn } from '@angular/common/http';
import { API_BASE } from '../api/api.config';

/**
 * The auth token is an HttpOnly cookie, so JavaScript cannot read or attach it. Instead every
 * API request is sent withCredentials so the browser includes the cookie itself.
 */
export const credentialsInterceptor: HttpInterceptorFn = (req, next) => {
  if (req.url.startsWith(API_BASE)) {
    return next(req.clone({ withCredentials: true }));
  }
  return next(req);
};
