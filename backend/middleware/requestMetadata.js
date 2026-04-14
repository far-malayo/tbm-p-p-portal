/**
 * Middleware to capture request metadata (IP address, user agent)
 * for audit logging purposes
 */
function requestMetadata(req, res, next) {
  // Get client IP address
  req.clientIp = req.ip || 
    req.connection.remoteAddress || 
    req.socket.remoteAddress || 
    req.connection.socket?.remoteAddress ||
    req.headers['x-forwarded-for']?.split(',')[0].trim() ||
    'unknown';

  // Get user agent
  req.userAgent = req.headers['user-agent'] || 'unknown';

  next();
}

module.exports = requestMetadata;
