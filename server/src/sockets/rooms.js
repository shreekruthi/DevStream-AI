/**
 * Centralised room-name conventions so the naming never drifts between
 * files. A "room" in Socket.io is just a string; keeping the format in one
 * place prevents subtle bugs where an emit targets a slightly different
 * name than the join.
 */
export const roomFor = {
  workspace: (workspaceId) => `workspace:${workspaceId}`,
  // A per-user room lets us push a result to a specific person regardless
  // of which socket/tab they're on — used when a background review finishes.
  user: (userId) => `user:${userId}`,
};
