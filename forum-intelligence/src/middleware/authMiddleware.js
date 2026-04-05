import { tokenStore } from '../database.js';

export function requireAuth(req, res, next) {
  const token = tokenStore.get();
  if (!token) {
    return res.status(401).json({
      error: 'Not authenticated',
      loginUrl: '/auth/google'
    });
  }
  req.token = token;
  next();
}

export function optionalAuth(req, res, next) {
  const token = tokenStore.get();
  req.token = token || null;
  req.isAuthenticated = !!token;
  next();
}
