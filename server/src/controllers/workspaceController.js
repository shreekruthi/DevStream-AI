import { z } from 'zod';
import { Workspace } from '../models/Workspace.js';
import { User } from '../models/User.js';
import { asyncHandler, ApiError } from '../utils/http.js';

export const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(120),
});

export const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(['editor', 'viewer']).default('editor'),
});

/**
 * Load a workspace and assert the requesting user is a member.
 * Reused across handlers to enforce access control in one place.
 */
async function loadWorkspaceForMember(workspaceId, userId) {
  const ws = await Workspace.findById(workspaceId);
  if (!ws) throw new ApiError(404, 'Workspace not found');
  if (!ws.getMemberRole(userId)) throw new ApiError(403, 'Access denied');
  return ws;
}

export const createWorkspace = asyncHandler(async (req, res) => {
  const ws = await Workspace.create({
    name: req.body.name,
    owner: req.user.id,
    members: [{ user: req.user.id, role: 'owner' }],
  });
  res.status(201).json({ workspace: ws });
});

export const listWorkspaces = asyncHandler(async (req, res) => {
  // Every workspace where the user appears in the members array.
  const workspaces = await Workspace.find({ 'members.user': req.user.id })
    .sort({ updatedAt: -1 })
    .lean();
  res.json({ workspaces });
});

export const getWorkspace = asyncHandler(async (req, res) => {
  const ws = await loadWorkspaceForMember(req.params.id, req.user.id);
  await ws.populate('members.user', 'name email');
  res.json({ workspace: ws });
});

export const addMember = asyncHandler(async (req, res) => {
  const ws = await loadWorkspaceForMember(req.params.id, req.user.id);

  // Only the owner may add members.
  if (ws.getMemberRole(req.user.id) !== 'owner') {
    throw new ApiError(403, 'Only the owner can add members');
  }

  const target = await User.findOne({ email: req.body.email });
  if (!target) throw new ApiError(404, 'No user with that email');

  if (ws.getMemberRole(target._id)) {
    throw new ApiError(409, 'User is already a member');
  }

  ws.members.push({ user: target._id, role: req.body.role });
  await ws.save();
  res.status(201).json({ workspace: ws });
});
