module.exports = function sanitizeServerErrors(req, res, next) {
  const originalJson = res.json.bind(res);

  res.json = (body) => {
    if (!res.locals.exposeError && res.statusCode >= 500 && body && typeof body === 'object') {
      const sanitizedBody = { ...body };

      if (Object.prototype.hasOwnProperty.call(sanitizedBody, 'error')) {
        sanitizedBody.error = 'Internal server error';
      }

      if (Object.prototype.hasOwnProperty.call(sanitizedBody, 'message')) {
        sanitizedBody.message = 'Internal server error';
      }

      return originalJson(sanitizedBody);
    }

    return originalJson(body);
  };

  next();
};