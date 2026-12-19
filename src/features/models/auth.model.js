import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email('Invalid email'));

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be 2 to 60 characters').max(60, 'Name must be 2 to 60 characters'),
  email,
  password: z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password is too long'),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required'),
});
