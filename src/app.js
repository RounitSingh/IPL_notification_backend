import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import { UPLOAD_DIR } from './storage/uploads.js';
import config from './config.js';
import authRoutes from './features/routes/auth-Routes.js';
import teamRoutes from './features/routes/team-Routes.js';
import subscriptionRoutes from './features/routes/subscription-Routes.js';
import notificationRoutes from './features/routes/notification-Routes.js';
import adminRoutes from './features/routes/admin-Routes.js';
import healthRoutes from './features/routes/health-Routes.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';

const app = express();

app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '1mb' }));
if (config.env !== 'test') app.use(morgan('dev'));

app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '7d' }));

app.use('/api', healthRoutes);
app.use('/api', authRoutes);
app.use('/api', teamRoutes);
app.use('/api', subscriptionRoutes);
app.use('/api', notificationRoutes);
app.use('/api', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
