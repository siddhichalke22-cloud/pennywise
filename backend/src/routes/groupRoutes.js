const express = require('express');
const { body } = require('express-validator');
const {
  createGroup,
  getUserGroups,
  getGroupById,
  addMember,
  validateJoinCode,
  joinGroupByCode,
} = require('../controllers/groupController');
const { protect } = require('../middleware/authMiddleware');
const validate = require('../middleware/validate');

const router = express.Router();

// Public endpoint to validate join code before unauthenticated user registers/logs in
router.get('/validate-code/:joinCode', validateJoinCode);

// All remaining group routes require JWT authentication
router.use(protect);

router.post(
  '/join',
  [
    body('joinCode')
      .trim()
      .notEmpty()
      .withMessage('Join code is required')
      .isAlphanumeric()
      .withMessage('Join code must contain only letters and numbers')
      .isLength({ min: 6, max: 10 })
      .withMessage('Join code must be between 6 and 10 characters'),
  ],
  validate,
  joinGroupByCode
);

router.route('/')
  .get(getUserGroups)
  .post(
    [
      body('name')
        .trim()
        .notEmpty()
        .withMessage('Group name is required')
        .isLength({ min: 2, max: 60 })
        .withMessage('Group name must be between 2 and 60 characters'),
      body('description')
        .optional()
        .trim()
        .isLength({ max: 250 })
        .withMessage('Description cannot exceed 250 characters'),
    ],
    validate,
    createGroup
  );

router.route('/:id')
  .get(getGroupById);

router.route('/:id/members')
  .post(
    [body('userId').notEmpty().withMessage('User ID is required')],
    validate,
    addMember
  );

module.exports = router;
