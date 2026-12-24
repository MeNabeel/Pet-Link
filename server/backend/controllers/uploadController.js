const {
  generateUploadSignature,
  uploadToCloudinary,
  isCloudinaryConfigured
} = require('../utils/cloudinary');

/**
 * @desc    Generate signed parameters so web/mobile clients can upload directly to Cloudinary
 * @route   GET /api/upload/signature?folder=petlink/pets
 * @access  Public / Authenticated
 */
exports.getUploadSignature = async (req, res) => {
  try {
    const folder = req.query.folder || 'petlink/uploads';
    const sigData = generateUploadSignature(folder);

    if (!sigData.configured) {
      return res.status(200).json({
        success: false,
        configured: false,
        message: 'Cloudinary environment variables are not configured on the backend.'
      });
    }

    return res.status(200).json({
      success: true,
      ...sigData
    });
  } catch (error) {
    console.error('[uploadController] Signature generation error:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to generate Cloudinary upload signature.',
      error: error.message
    });
  }
};

/**
 * @desc    Upload a single Base64 Data URI or image URL via backend to Cloudinary
 * @route   POST /api/upload
 * @access  Public / Authenticated
 */
exports.uploadSingle = async (req, res) => {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        configured: false,
        message: 'Cloudinary is not configured on the server. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
      });
    }

    const { file, image, folder = 'petlink/uploads' } = req.body || {};
    const payload = file || image;

    if (!payload) {
      return res.status(400).json({
        success: false,
        message: 'No file payload provided.'
      });
    }

    const result = await uploadToCloudinary(payload, folder);
    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[uploadController] Single upload error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Cloudinary upload failed.'
    });
  }
};

/**
 * @desc    Upload multiple Base64 Data URIs via backend to Cloudinary
 * @route   POST /api/upload/multiple
 * @access  Public / Authenticated
 */
exports.uploadMultiple = async (req, res) => {
  try {
    if (!isCloudinaryConfigured()) {
      return res.status(503).json({
        success: false,
        configured: false,
        message: 'Cloudinary is not configured on the server.'
      });
    }

    const { files, images, folder = 'petlink/uploads' } = req.body || {};
    const list = Array.isArray(files) ? files : (Array.isArray(images) ? images : []);

    if (list.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No files array provided.'
      });
    }

    const uploaded = await Promise.all(
      list.map((item) => uploadToCloudinary(item, folder))
    );

    return res.status(200).json({
      success: true,
      urls: uploaded.map((u) => u.url),
      files: uploaded
    });
  } catch (error) {
    console.error('[uploadController] Multiple upload error:', error);
    return res.status(500).json({
      success: false,
      message: error.message || 'Cloudinary batch upload failed.'
    });
  }
};
