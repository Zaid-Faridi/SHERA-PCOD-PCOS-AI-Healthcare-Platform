const { body, validationResult } = require('express-validator');
const { CATEGORIES, REPORT_REASONS } = require('../models/Community');

/**
 * Middleware that checks validation results and returns HTTP 400 with field-level errors.
 */
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      message: 'Validation failed',
      errors: errors.array().map(err => ({
        field: err.path || err.param,
        message: err.msg
      }))
    });
  }
  next();
};

const validateRegister = [
  body('name')
    .isString().withMessage('Name must be a string')
    .trim()
    .notEmpty().withMessage('Name is required'),
  body('email')
    .isString().withMessage('Email must be a string')
    .trim()
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password')
    .isString().withMessage('Password must be a string')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters long'),
  body('age')
    .optional({ checkFalsy: true })
    .isFloat({ min: 12, max: 80 }).withMessage('Age must be between 12 and 80'),
  body('height')
    .optional({ checkFalsy: true })
    .isFloat({ min: 100, max: 250 }).withMessage('Height must be between 100 and 250 cm'),
  body('weight')
    .optional({ checkFalsy: true })
    .isFloat({ min: 30, max: 200 }).withMessage('Weight must be between 30 and 200 kg'),
  body('diagnosedWithPCOS')
    .optional()
    .isBoolean().withMessage('diagnosedWithPCOS must be a boolean'),
  body('familyHistory')
    .optional()
    .isBoolean().withMessage('familyHistory must be a boolean'),
  handleValidationErrors
];

const validateLogin = [
  body('email')
    .isString().withMessage('Email must be a string')
    .trim()
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password')
    .isString().withMessage('Password must be a string')
    .notEmpty().withMessage('Password is required'),
  handleValidationErrors
];

const validateProfileUpdate = [
  body('name')
    .optional()
    .isString().withMessage('Name must be a string')
    .trim()
    .notEmpty().withMessage('Name cannot be empty'),
  body('email')
    .optional()
    .isString().withMessage('Email must be a string')
    .trim()
    .isEmail().withMessage('Please provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false }),
  body('password')
    .optional()
    .isString().withMessage('Password must be a string')
    .isLength({ min: 8 }).withMessage('Password must be at least 8 characters long'),
  body('currentPassword')
    .optional()
    .isString().withMessage('currentPassword must be a string'),
  body('age')
    .optional({ checkFalsy: true })
    .isFloat({ min: 12, max: 80 }).withMessage('Age must be between 12 and 80'),
  body('height')
    .optional({ checkFalsy: true })
    .isFloat({ min: 100, max: 250 }).withMessage('Height must be between 100 and 250 cm'),
  body('weight')
    .optional({ checkFalsy: true })
    .isFloat({ min: 30, max: 200 }).withMessage('Weight must be between 30 and 200 kg'),
  body('diagnosedWithPCOS')
    .optional()
    .isBoolean().withMessage('diagnosedWithPCOS must be a boolean'),
  body('familyHistory')
    .optional()
    .isBoolean().withMessage('familyHistory must be a boolean'),
  handleValidationErrors
];

const validateDeleteMe = [
  body('currentPassword')
    .isString().withMessage('currentPassword must be a string')
    .notEmpty().withMessage('currentPassword is required to delete account'),
  handleValidationErrors
];

const validateCycle = [
  body('startDate')
    .notEmpty().withMessage('startDate is required')
    .isISO8601().withMessage('startDate must be a valid ISO8601 date'),
  body('endDate')
    .optional({ checkFalsy: true })
    .isISO8601().withMessage('endDate must be a valid ISO8601 date')
    .custom((endDate, { req }) => {
      if (endDate && req.body.startDate) {
        if (new Date(endDate) < new Date(req.body.startDate)) {
          throw new Error('endDate must be greater than or equal to startDate');
        }
      }
      return true;
    }),
  body('symptoms')
    .optional()
    .isArray().withMessage('symptoms must be an array')
    .custom((symptoms) => {
      if (Array.isArray(symptoms)) {
        if (!symptoms.every(s => typeof s === 'string')) {
          throw new Error('Each symptom must be a string');
        }
      }
      return true;
    }),
  body('mood')
    .optional({ checkFalsy: true })
    .isIn(['excellent', 'good', 'neutral', 'poor', 'very-poor']).withMessage('mood must be one of: excellent, good, neutral, poor, very-poor'),
  body('notes')
    .optional()
    .isString().withMessage('notes must be a string')
    .isLength({ max: 500 }).withMessage('notes must be at most 500 characters'),
  handleValidationErrors
];

const validateSymptoms = [
  body('name')
    .isString().withMessage('Symptom name must be a string')
    .trim()
    .notEmpty().withMessage('Symptom name is required'),
  body('severity')
    .notEmpty().withMessage('severity is required')
    .isInt({ min: 1, max: 10 }).withMessage('severity must be an integer between 1 and 10'),
  handleValidationErrors
];

const validateLifestyle = [
  body('exercise')
    .optional()
    .isBoolean().withMessage('exercise must be a boolean'),
  body('diet')
    .optional({ checkFalsy: true })
    .isIn(['balanced', 'vegetarian', 'vegan', 'keto', 'other']).withMessage('diet must be one of: balanced, vegetarian, vegan, keto, other'),
  body('stress')
    .optional({ checkFalsy: true })
    .isInt({ min: 1, max: 10 }).withMessage('stress must be between 1 and 10'),
  body('sleep')
    .optional({ checkFalsy: true })
    .isFloat({ min: 0, max: 24 }).withMessage('sleep must be between 0 and 24 hours'),
  handleValidationErrors
];

const validateHealthProfile = [
  body('name')
    .isString().withMessage('Name must be a string')
    .trim()
    .isLength({ min: 1, max: 100 }).withMessage('Name must be between 1 and 100 characters'),
  body('age')
    .isFloat({ min: 12, max: 80 }).withMessage('Age must be between 12 and 80')
    .toFloat(),
  body('weight')
    .isFloat({ min: 30, max: 200 }).withMessage('Weight must be between 30 and 200 kg')
    .toFloat(),
  body('height')
    .isFloat({ min: 100, max: 250 }).withMessage('Height must be between 100 and 250 cm')
    .toFloat(),
  body('condition')
    .isIn(['pcos', 'pcod', 'unknown']).withMessage('condition must be one of: pcos, pcod, unknown'),
  body('familyHistory')
    .isBoolean().withMessage('familyHistory must be a boolean'),
  body(['symptoms', 'lifestyleFactors'])
    .isArray({ max: 30 }).withMessage('must be an array of at most 30 items')
    .custom(items => Array.isArray(items) && items.every(i => typeof i === 'string' && i.length <= 60))
    .withMessage('must contain only short strings'),
  handleValidationErrors
];

const validateRiskAssessment = [
  body('symptoms')
    .isArray().withMessage('symptoms must be an array')
    .custom((symptoms) => {
      if (!Array.isArray(symptoms) || !symptoms.every(s => typeof s === 'string')) {
        throw new Error('symptoms must be an array of strings');
      }
      return true;
    }),
  body('age')
    .optional({ checkFalsy: true })
    .isFloat({ min: 0 }).withMessage('age must be a positive number'),
  body('bmi')
    .optional({ checkFalsy: true })
    .isFloat({ min: 0 }).withMessage('bmi must be a positive number'),
  body('familyHistory')
    .optional()
    .isBoolean().withMessage('familyHistory must be a boolean'),
  body('diagnosedWithPCOS')
    .optional()
    .isBoolean().withMessage('diagnosedWithPCOS must be a boolean'),
  handleValidationErrors
];

const validateText = (field, label, max) => body(field)
  .isString().withMessage(`${label} must be text`).bail()
  .trim()
  .notEmpty().withMessage(`${label} is required`)
  .isLength({ max }).withMessage(`${label} must be at most ${max} characters`);

const validateAnonymous = body('isAnonymous')
  .optional()
  .isBoolean({ strict: true }).withMessage('isAnonymous must be true or false');

const validatePost = [
  validateText('title', 'Title', 100),
  validateText('content', 'Post', 5000),
  body('category').isIn(CATEGORIES).withMessage('Please choose a category'),
  body('tags')
    .optional()
    .isArray({ max: 5 }).withMessage('tags must be a list of at most 5')
    .custom(tags => tags.every(tag => typeof tag === 'string' && tag.length <= 30))
    .withMessage('Each tag must be at most 30 characters'),
  validateAnonymous,
  handleValidationErrors
];

const validateComment = [
  validateText('content', 'Comment', 1000),
  validateAnonymous,
  handleValidationErrors
];

const validateReport = [
  body('reason').isIn(REPORT_REASONS).withMessage('Please choose a reason'),
  body('commentId').optional({ nullable: true }).isMongoId().withMessage('commentId is not valid'),
  handleValidationErrors
];

const validateContact = [
  validateText('name', 'Name', 100),
  body('email')
    .isString().withMessage('Email must be text').bail()
    .trim()
    .isLength({ max: 254 }).withMessage('Email is too long')
    .isEmail().withMessage('Please provide a valid email address'),
  validateText('message', 'Message', 2000),
  handleValidationErrors
];

module.exports = {
  handleValidationErrors,
  validateRegister,
  validateLogin,
  validateProfileUpdate,
  validateDeleteMe,
  validateCycle,
  validateSymptoms,
  validateLifestyle,
  validateHealthProfile,
  validateRiskAssessment,
  validatePost,
  validateComment,
  validateReport,
  validateContact
};
