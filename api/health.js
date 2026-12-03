const { MODEL } = require('./_baze.js');
module.exports = (req, res) => res.status(200).json({ ai: Boolean(process.env.BAZE_API_KEY), model: MODEL });
