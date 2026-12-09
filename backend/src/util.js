/* Small shared helpers for the API. */

export function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/* Wrap an async express handler so rejections reach the error middleware. */
export const ah = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
