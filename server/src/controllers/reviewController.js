import { Review } from '../models/Review.js';
import { File } from '../models/File.js';
import { Workspace } from '../models/Workspace.js';
import { enqueueReview } from '../services/reviewQueue.js';
import { asyncHandler, ApiError } from '../utils/http.js';
import { logger } from '../utils/logger.js';

async function assertMember(workspaceId, userId) {
  const ws = await Workspace.findById(workspaceId).select('members').lean();
  if (!ws) throw new ApiError(404, 'Workspace not found');
  const isMember = ws.members.some((m) => m.user.toString() === userId.toString());
  if (!isMember) throw new ApiError(403, 'Access denied');
}

/**
 * POST /api/workspaces/:workspaceId/files/:fileId/review
 *
 * The heart of the async pipeline. Note what this does NOT do: it does not
 * call the AI. It creates a "queued" Review record, drops a job on the
 * queue, and returns a 202 with the reviewId — all in a few milliseconds.
 * The client then waits for a `review:completed` socket event.
 */
export const requestReview = asyncHandler(async (req, res) => {
  const { workspaceId, fileId } = req.params;
  await assertMember(workspaceId, req.user.id);

  const file = await File.findOne({ _id: fileId, workspace: workspaceId });
  if (!file) throw new ApiError(404, 'File not found');
  if (!file.content?.trim()) throw new ApiError(400, 'File is empty; nothing to review');

  // 1. Persist a queued review immediately so the client has something to track.
  const review = await Review.create({
    workspace: workspaceId,
    file: fileId,
    requestedBy: req.user.id,
    status: 'queued',
    codeSnapshot: file.content,
  });

  // 2. Enqueue the heavy work. Returns instantly.
  await enqueueReview({
    reviewId: review._id.toString(),
    workspaceId,
    fileId,
    userId: req.user.id,
    code: file.content,
    language: file.language,
  });

  logger.info(`Review ${review._id} queued for file ${fileId}`);

  // 3. 202 Accepted = "we took the request, result will follow asynchronously".
  res.status(202).json({ reviewId: review._id, status: 'queued' });
});

// GET a single review (poll fallback if the socket event is missed).
export const getReview = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id);
  const review = await Review.findOne({
    _id: req.params.reviewId,
    workspace: req.params.workspaceId,
  }).lean();
  if (!review) throw new ApiError(404, 'Review not found');
  res.json({ review });
});

// GET review history for a file (the "historically generated AI reviews").
export const listReviews = asyncHandler(async (req, res) => {
  await assertMember(req.params.workspaceId, req.user.id);
  const reviews = await Review.find({
    workspace: req.params.workspaceId,
    file: req.params.fileId,
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  res.json({ reviews });
});
