import mongoose from 'mongoose';

/**
 * A File belongs to exactly one Workspace. We store the current content
 * snapshot here. (In Phase 3, live edits flow through Yjs in memory and
 * we periodically persist the snapshot back to this document.)
 *
 * The index on `workspace` is the single most important performance
 * decision in this schema: rendering a workspace's file tree is the most
 * frequent read, and without this index Mongo would do a full collection
 * scan for every workspace load.
 */
const fileSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    language: {
      type: String,
      default: 'javascript',
    },
    content: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

// Enforce unique file names within a workspace, and make the
// "files in this workspace, newest first" query index-covered.
fileSchema.index({ workspace: 1, name: 1 }, { unique: true });

export const File = mongoose.model('File', fileSchema);
