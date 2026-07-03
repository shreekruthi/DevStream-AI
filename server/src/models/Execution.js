import mongoose from 'mongoose';

/**
 * Language registry for the execution engine.
 *
 * Design point for interviews: the engine is LANGUAGE-AGNOSTIC. Adding a
 * language is a config entry here, not new engine code. Each entry says
 * which Docker image to use, the file name to write the code to, and the
 * command to run inside the container.
 *
 * We pin small official images and run the code from a mounted file.
 */
export const LANGUAGES = {
  javascript: {
    image: 'node:20-alpine',
    filename: 'main.js',
    // node runs the mounted file
    cmd: ['node', '/sandbox/main.js'],
  },
  python: {
    image: 'python:3.12-alpine',
    filename: 'main.py',
    cmd: ['python', '/sandbox/main.py'],
  },
};

export function isSupportedLanguage(lang) {
  return Object.prototype.hasOwnProperty.call(LANGUAGES, lang);
}

/**
 * Persisted execution record — mirrors the Review model's lifecycle so the
 * frontend can track runs the same way it tracks reviews.
 */
const executionSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    file: { type: mongoose.Schema.Types.ObjectId, ref: 'File', index: true },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    language: { type: String, required: true },
    codeSnapshot: { type: String, required: true },
    status: {
      type: String,
      enum: ['queued', 'running', 'completed', 'failed', 'timeout'],
      default: 'queued',
      index: true,
    },
    stdout: { type: String, default: '' },
    stderr: { type: String, default: '' },
    exitCode: { type: Number },
    durationMs: { type: Number },
    timedOut: { type: Boolean, default: false },
    engine: { type: String, enum: ['docker', 'mock'], default: 'docker' },
    error: { type: String },
  },
  { timestamps: true }
);

export const Execution = mongoose.model('Execution', executionSchema);
