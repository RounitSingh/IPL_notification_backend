import * as AdminService from '../services/admin-Service.js';
import { teamCreateSchema, teamUpdateSchema } from '../models/team.model.js';
import {
  matchCreateSchema,
  matchUpdateSchema,
  newsCreateSchema,
  newsUpdateSchema,
  playerCreateSchema,
  playerUpdateSchema,
  videoCreateSchema,
  videoUpdateSchema,
} from '../models/content.model.js';
import { parseId, validate } from '../../utils/validate.js';
import { badRequest } from '../../utils/httpError.js';
import { publicUrl } from '../../storage/uploads.js';
import { changeListQuery } from '../models/common.model.js';

const id = (req) => parseId(req.params.id);
const noContent = (res) => res.status(204).end();

// Teams
export const createTeam = async (req, res) =>
  res.status(201).json({ team: await AdminService.createTeam(validate(teamCreateSchema, req.body)) });
export const updateTeam = async (req, res) =>
  res.json({ team: await AdminService.updateTeam(id(req), validate(teamUpdateSchema, req.body)) });
export const deleteTeam = async (req, res) => {
  await AdminService.deleteTeam(id(req));
  noContent(res);
};

// Players
export const createPlayer = async (req, res) =>
  res.status(201).json({ player: await AdminService.createPlayer(id(req), validate(playerCreateSchema, req.body)) });
export const updatePlayer = async (req, res) =>
  res.json({ player: await AdminService.updatePlayer(id(req), validate(playerUpdateSchema, req.body)) });
export const deletePlayer = async (req, res) => {
  await AdminService.deletePlayer(id(req));
  noContent(res);
};

// News
export const createNews = async (req, res) =>
  res
    .status(201)
    .json({ news: await AdminService.createNews(id(req), req.user.id, validate(newsCreateSchema, req.body)) });
export const updateNews = async (req, res) =>
  res.json({ news: await AdminService.updateNews(id(req), validate(newsUpdateSchema, req.body)) });
export const deleteNews = async (req, res) => {
  await AdminService.deleteNews(id(req));
  noContent(res);
};

// Videos
export const createVideo = async (req, res) =>
  res
    .status(201)
    .json({ video: await AdminService.createVideo(id(req), req.user.id, validate(videoCreateSchema, req.body)) });
export const updateVideo = async (req, res) =>
  res.json({ video: await AdminService.updateVideo(id(req), validate(videoUpdateSchema, req.body)) });
export const deleteVideo = async (req, res) => {
  await AdminService.deleteVideo(id(req));
  noContent(res);
};

// Matches
export const createMatch = async (req, res) =>
  res.status(201).json({ match: await AdminService.createMatch(validate(matchCreateSchema, req.body)) });
export const updateMatch = async (req, res) =>
  res.json({ match: await AdminService.updateMatch(id(req), validate(matchUpdateSchema, req.body)) });
export const deleteMatch = async (req, res) => {
  await AdminService.deleteMatch(id(req));
  noContent(res);
};

// Uploads
export const uploadFile = async (req, res) => {
  if (!req.file) throw badRequest('Attach a file in the "file" field');
  res.status(201).json({ url: publicUrl(req.file.filename), mimetype: req.file.mimetype, size: req.file.size });
};

// Admin reads: drafts included, and the outbox change log
export const listNews = async (req, res) => res.json({ news: await AdminService.listAllNews(id(req)) });
export const listVideos = async (req, res) => res.json({ videos: await AdminService.listAllVideos(id(req)) });
export const listChanges = async (req, res) =>
  res.json({ changes: await AdminService.listChanges(validate(changeListQuery, req.query)) });
