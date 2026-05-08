// Middleware to capture request metadata
module.exports = function requestMetadata(req, res, next) {
  // Capture client IP
  req.clientIp = req.ip || 
    req.headers['x-forwarded-for']?.split(',')[0] ||
    req.connection.remoteAddress ||
    'unknown';

  // Capture User Agent
  req.userAgent = req.headers['user-agent'] || 'unknown';

  next();
};
