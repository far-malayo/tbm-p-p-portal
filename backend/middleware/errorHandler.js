// Global error handler middleware
module.exports = function errorHandler(err, req, res, next) {
  console.error('Error:', err);

  // Default error
  let statusCode = 500;
  let message = 'An internal server error occurred';

  // Specific error handling
  if (err.code === 'PROTOCOL_ERROR') {
    statusCode = 503;
    message = 'Database connection error';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = err.message;
  }

  res.status(statusCode).json({
    error: message,
    ...(process.env.NODE_ENV === 'development' && { details: err.message })
  });
};
