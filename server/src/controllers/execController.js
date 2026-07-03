import { z } from 'zod';
import { Execution, isSupportedLanguage, LANGUAGES } from '../models/Execution.js';
import { File } from '../models/File.js';
import { Workspace } from '../models/Workspace.js';
import { enqueueExecution } from '../services/execQueue.js';
import { asyncHandler, ApiError } from '../utils/http.js';
import { logger } from '../utils/logger.js';

export const runSchema = z.object({
  // Optional: run ad-hoc code, or omit to run the file's current content.
  code: z.string().max(100_000).optional(),
  language: z.string().optional(),
});

async function assertMember(workspaceId, userId) {
  const ws = await Workspace.findById(workspaceId).select('members').lean();
  if (!ws) throw new ApiError(404, 'Workspace not found');
  const ok = ws.members.some((m) => m.user.toString() === userId.toString());
  if (!ok) throw new ApiError(403, 'Access denied');
}

/**
 * POST /api/workspaces/:workspaceId/files/:fileId/run
 * Enqueues a sandboxed execution. Returns instantly with an executionId;
 * the result arrives via the exec:completed socket event (or REST poll).
 */
export const requestRun = asyncHandler(async (req, res) => {
  const { workspaceId, fileId } = req.params;
  await assertMember(workspaceId, req.user.id);

  const file = await File.findOne({ _id: fileId, workspace: workspaceId });
  if (!file) throw new ApiError(404, 'File not found');

  const code = req.body.code ?? file.content;
  const language = req.body.language ?? file.language;

  if (!code?.trim()) throw new ApiError(400, 'No code to run');
  if (!isSupportedLanguage(language)) {
    throw new ApiError(400, `Unsupported language "${language}". Supported: ${Object.keys(LANGUAGES).join(', ')}`);
  }

  const execution = await Execution.create({
    workspace: workspaceId,
    file: fileId,
    requestedBy: req.user.id,
    language,
    codeSnapshot: code,
    status: 'queued',
  });

  await enqueueExecution({
    executionId: execution._id.toString(),
    workspaceId,
    fileId,
    userId: req.user.id,
    code,
    language,
  });

  logger.info(`Execution ${execution._id} queued (${language})`);
  res.status(202).json({ executionId: execution._id, status: 'queued' });
});

export const getExecution = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id);
  const execution = await Execution.findOne({
    _id: req.params.executionId,
    workspace: req.params.workspaceId,
  }).lean();
  if (!execution) throw new ApiError(404, 'Execution not found');
  res.json({ execution });
});

export const listExecutions = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id);
  const executions = await Execution.find({
    workspace: req.params.workspaceId,
    file: req.params.fileId,
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  res.json({ executions });
});
