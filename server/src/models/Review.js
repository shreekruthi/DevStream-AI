import mongoose from 'mongoose';

/**
 * Persisted record of an AI code review. Created with status "queued"
 * the moment a review is requested, then updated by the background
 * worker to "processing" -> "completed" (or "failed").
 *
 * Storing every review gives us history (the document mentioned
 * "historically generated AI reviews") and lets the frontend show a
 * timeline. It also decouples the request from the result: the API
 * returns a reviewId instantly, and the client waits for a socket event.
 */
const findingSchema = new mongoose.Schema(
  {
    severity: {
      type: String,
      enum: ['info', 'low', 'medium', 'high'],
      default: 'info',
    },
    category: { type: String, default: 'general' }, // e.g. correctness, security, performance, style
    line: { type: Number },
    message: { type: String, required: true },
    suggestion: { type: String },
  },
  { _id: false }
);

const reviewSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    file: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'File',
      required: true,
      index: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['queued', 'processing', 'completed', 'failed'],
      default: 'queued',
      index: true,
    },
    // Snapshot of the code that was reviewed, so history is meaningful
    // even after the file changes.
    codeSnapshot: { type: String, required: true },
    summary: { type: String, default: '' },
    findings: [findingSchema],
    error: { type: String },
    durationMs: { type: Number },
  },
  { timestamps: true }
);

export const Review = mongoose.model('Review', reviewSchema);
