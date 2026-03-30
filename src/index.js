const { removePdfWatermark } = require('./pdfWatermarkRemover');
const { processPageAndRemoveWatermark } = require('./watermarkProcessor');

module.exports = {
  removePdfWatermark,
  processPageAndRemoveWatermark
};

