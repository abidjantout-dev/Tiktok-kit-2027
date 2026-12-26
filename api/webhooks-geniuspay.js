const { handleWebhook } = require('./_shared');
module.exports = (req, res) => handleWebhook(req, res, 'geniuspay', 'GENIUSPAY_WEBHOOK_SECRET');
module.exports.config = { api: { bodyParser: false } };
