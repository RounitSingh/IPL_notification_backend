import * as NotificationService from '../services/notification-Service.js';
import { notificationListQuery } from '../models/notification.model.js';
import { parseId, validate } from '../../utils/validate.js';

export const list = async (req, res) =>
  res.json(await NotificationService.listNotifications(req.user.id, validate(notificationListQuery, req.query)));

export const markRead = async (req, res) =>
  res.json(await NotificationService.markRead(req.user.id, parseId(req.params.id)));

export const markAllRead = async (req, res) => res.json(await NotificationService.markAllRead(req.user.id));
