// Middleware to sanitize server errors
module.exports = function sanitizeServerErrors(req, res, next) {
  const originalSend = res.json;

  res.json = function(data) {
    if (data && data.error) {
      // Don't expose internal server errors to the client
      if (data.error.includes('Cannot find module') || 
          data.error.includes('pool.query') ||
          data.error.includes('Connection refused')) {
        data.error = 'An error occurred. Please try again later.';
      }
    }
    return originalSend.call(this, data);
  };

  next();
};
