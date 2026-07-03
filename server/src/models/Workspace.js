import mongoose from 'mongoose';

/**
 * A Workspace is a collaborative room. It has an owner and a list of
 * members (each with a role). Files belong to a workspace.
 *
 * Design note for interviews: we embed the member list here rather than
 * in a separate join collection because the member set per workspace is
 * small and bounded, and we almost always need it together with the
 * workspace itself (to check access on every socket connection).
 * Embedding avoids an extra query on the hot path.
 */
const memberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: ['owner', 'editor', 'viewer'],
      default: 'editor',
    },
  },
  { _id: false }
);

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true, // "list workspaces I own" is a common query
    },
    members: [memberSchema],
  },
  { timestamps: true }
);

// Compound index: quickly answer "is this user a member of this workspace?"
workspaceSchema.index({ _id: 1, 'members.user': 1 });

/**
 * Access helper used by both REST controllers and the socket layer.
 */
workspaceSchema.methods.getMemberRole = function getMemberRole(userId) {
  const idStr = userId.toString();
  const member = this.members.find((m) => m.user.toString() === idStr);
  return member ? member.role : null;
};

export const Workspace = mongoose.model('Workspace', workspaceSchema);
