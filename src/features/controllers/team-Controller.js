import * as TeamService from '../services/team-Service.js';
import { pageQuery, seasonQuery } from '../models/common.model.js';
import { parseId, validate } from '../../utils/validate.js';

const newsPage = pageQuery(12, 50);

export const list = async (_req, res) => res.json(await TeamService.listTeams());
export const overview = async (req, res) => res.json(await TeamService.getTeamOverview(parseId(req.params.id)));

export const players = async (req, res) =>
  res.json(await TeamService.listPlayers(parseId(req.params.id), validate(seasonQuery, req.query)));

export const matches = async (req, res) =>
  res.json(await TeamService.listMatches(parseId(req.params.id), validate(seasonQuery, req.query)));

export const news = async (req, res) =>
  res.json(await TeamService.listNews(parseId(req.params.id), validate(newsPage, req.query)));

export const videos = async (req, res) =>
  res.json(await TeamService.listVideos(parseId(req.params.id), validate(newsPage, req.query)));

export const newsStory = async (req, res) =>
  res.json({ news: await TeamService.getNews(parseId(req.params.id), req.user) });
