import { Router } from 'express';
import {
  createWorkspace,
  listWorkspaces,
  getWorkspace,
  addMember,
  createWorkspaceSchema,
  addMemberSchema,
} from '../controllers/workspaceController.js';
import {
  listFiles,
  createFile,
  getFile,
  updateFile,
  createFileSchema,
  updateFileSchema,
} from '../controllers/fileController.js';
import {
  requestReview,
  getReview,
  listReviews,
} from '../controllers/reviewController.js';
import {
  requestRun,
  getExecution,
  listExecutions,
  runSchema,
} from '../controllers/execController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

const router = Router();

// All workspace routes require auth.
router.use(requireAuth);

router.post('/', validateBody(createWorkspaceSchema), createWorkspace);
router.get('/', listWorkspaces);
router.get('/:id', getWorkspace);
router.post('/:id/members', validateBody(addMemberSchema), addMember);

// Nested file routes: /workspaces/:workspaceId/files
router.get('/:workspaceId/files', listFiles);
router.post('/:workspaceId/files', validateBody(createFileSchema), createFile);
router.get('/:workspaceId/files/:fileId', getFile);
router.put(
  '/:workspaceId/files/:fileId',
  validateBody(updateFileSchema),
  updateFile
);

// Review routes (Phase 2): request an async AI review + read results/history.
router.post('/:workspaceId/files/:fileId/review', requestReview);
router.get('/:workspaceId/files/:fileId/reviews', listReviews);
router.get('/:workspaceId/reviews/:reviewId', getReview);

// Execution routes (Phase 4): sandboxed code run + read results/history.
router.post('/:workspaceId/files/:fileId/run', validateBody(runSchema), requestRun);
router.get('/:workspaceId/files/:fileId/executions', listExecutions);
router.get('/:workspaceId/executions/:executionId', getExecution);

export default router;
