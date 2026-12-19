import jwt from 'jsonwebtoken';
import config from '../config.js';
import { forbidden, unauthorized } from '../utils/httpError.js';

export const signToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });

/** Verify a JWT and return { id, role }; throws a 401 HttpError. Shared by REST and (later) the socket handshake. */
export const verifyToken = (token) => {
  if (!token) throw unauthorized('Access token is required');
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    return { id: payload.sub, role: payload.role };
  } catch (err) {
    throw unauthorized(err.name === 'TokenExpiredError' ? 'Token has expired' : 'Invalid token');
  }
};

export const requireAuth = (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  req.user = verifyToken(token);
  next();
};

export const requireAdmin = (req, _res, next) => {
  if (req.user?.role !== 'admin') throw forbidden('Admin access required');
  next();
};
