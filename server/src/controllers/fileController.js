import { z } from 'zod';
import { File } from '../models/File.js';
import { Workspace } from '../models/Workspace.js';
import { asyncHandler, ApiError } from '../utils/http.js';

export const createFileSchema = z.object({
  name: z.string().min(1).max(200),
  language: z.string().max(40).default('javascript'),
  content: z.string().default(''),
});

export const updateFileSchema = z.object({
  content: z.string(),
});

async function assertMember(workspaceId, userId, { requireEditor = false } = {}) {
  const ws = await Workspace.findById(workspaceId);
  if (!ws) throw new ApiError(404, 'Workspace not found');
  const role = ws.getMemberRole(userId);
  if (!role) throw new ApiError(403, 'Access denied');
  if (requireEditor && role === 'viewer') {
    throw new ApiError(403, 'Viewers cannot modify files');
  }
  return ws;
}

export const listFiles = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id);
  const files = await File.find({ workspace: req.params.workspaceId })
    .sort({ name: 1 })
    .lean();
  res.json({ files });
});

export const createFile = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id, { requireEditor: true });
  const file = await File.create({
    workspace: req.params.workspaceId,
    name: req.body.name,
    language: req.body.language,
    content: req.body.content,
  });
  res.status(201).json({ file });
});

export const getFile = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id);
  const file = await File.findOne({
    _id: req.params.fileId,
    workspace: req.params.workspaceId,
  });
  if (!file) throw new ApiError(404, 'File not found');
  res.json({ file });
});

export const updateFile = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id, { requireEditor: true });
  const file = await File.findOneAndUpdate(
    { _id: req.params.fileId, workspace: req.params.workspaceId },
    { content: req.body.content },
    { new: true }
  );
  if (!file) throw new ApiError(404, 'File not found');
  res.json({ file });
});
