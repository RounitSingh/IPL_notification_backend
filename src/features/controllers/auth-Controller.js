import * as AuthService from '../services/auth-Service.js';
import { loginSchema, registerSchema } from '../models/auth.model.js';
import { validate } from '../../utils/validate.js';

export const register = async (req, res) => {
  res.status(201).json(await AuthService.register(validate(registerSchema, req.body)));
};

export const login = async (req, res) => {
  res.json(await AuthService.login(validate(loginSchema, req.body)));
};

export const me = async (req, res) => {
  res.json({ user: await AuthService.getUser(req.user.id) });
};
