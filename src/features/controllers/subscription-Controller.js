import * as SubscriptionService from '../services/subscription-Service.js';
import { subscriptionUpdateSchema, subscriptionUpsertSchema } from '../models/subscription.model.js';
import { parseId, validate } from '../../utils/validate.js';

export const list = async (req, res) => res.json(await SubscriptionService.listSubscriptions(req.user.id));

export const upsert = async (req, res) => {
  const subscription = await SubscriptionService.upsertSubscription(
    req.user.id,
    validate(subscriptionUpsertSchema, req.body),
  );
  res.status(201).json({ subscription });
};

export const update = async (req, res) => {
  const subscription = await SubscriptionService.updateSubscription(
    req.user.id,
    parseId(req.params.id),
    validate(subscriptionUpdateSchema, req.body),
  );
  res.json({ subscription });
};

export const remove = async (req, res) => {
  await SubscriptionService.deleteSubscription(req.user.id, parseId(req.params.id));
  res.status(204).end();
};
