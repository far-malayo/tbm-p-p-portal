module.exports = function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = Number.isInteger(err.statusCode)
    ? err.statusCode
    : Number.isInteger(err.status)
      ? err.status
      : 500;
  const shouldExpose = err.expose === true || statusCode < 500;
  const message = shouldExpose && err.message ? err.message : 'Internal server error';

  res.locals.exposeError = shouldExpose;

  if (statusCode >= 500) {
    console.error('Unhandled backend error:', {
      method: req.method,
      path: req.originalUrl,
      statusCode,
      message: err.message,
    });

    if (err.stack) {
      console.error(err.stack);
    }
  }

  res.status(statusCode).json({ error: message });
};